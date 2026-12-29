const {test}=require('node:test')
const assert=require('node:assert/strict')
assert.equal(process.permission?.has('net'),false,'Use npm test')
const coach=require('../services/coach')
const plan=require('../services/coachPlan')
const ai=require('../services/coachAI')
const Prep=require('../models/PrepPlan')
const analytics=require('../services/analytics')
const assets=require('../services/resume/assets')
const {Limit}=require('../models/Lab')
const config={role:'Test engineer',company:'',goal:'Explain designs',minutes:30,deadline:plan.dayAfter(plan.today(),12)}
const advice={guidance:'Use a daily drill.',practice:[{topic:'OS',action:'Explain scheduling.'}],interview:'Describe testing a service.'}
const snapshot={stamp:'stub',weak:[],total:0}
const account={id:'owner',skills:['OS']}

test('goal date, daily limits, timezone and topic contracts reject invalid values',()=>{
  for(const fields of [{deadline:'2026-02-31'},{minutes:1},{minutes:250},{goal:[]},{role:''},{zone:'unknown'},{deadline:plan.dayAfter(plan.today(),366)}])
    assert.throws(()=>plan.validate({...config,...fields}))
  assert.throws(()=>ai.validate({...advice,practice:[{topic:'invented',action:'Try'}]}))
  assert.throws(()=>ai.validate({...advice,guidance:'https://example.test'}))
  assert.throws(()=>ai.validate({related:'yes',answer:'invalid'},true))
  assert.ok(ai.validate({related:false},true).answer)
})
test('plans include bounded daily work, retesting, interviews and explicit provenance',()=>{
  const info={...snapshot,weak:[{label:'DSA',focus:'DSA',mode:'mcq',difficulty:'medium',latest:{id:'ref',score:3}}]}
  const result=plan.schedule(config,info,null,advice,[],1)
  assert.equal(result.tasks[0].topic,'DSA')
  assert.equal(result.tasks[0].reference,'ref')
  assert.ok(result.tasks.some(t=>t.kind==='retest' && t.topic==='DSA'))
  assert.ok(result.tasks.some(t=>t.kind==='interview'))
  for(let d=plan.today();d<=config.deadline;d=plan.dayAfter(d,1))
    assert.equal(result.tasks.filter(t=>t.date===d).reduce((s,t)=>s+t.minutes,0),30)
  const revised=plan.schedule(config,info,null,advice,[result.tasks[0]],2)
  assert.equal(revised.tasks.filter(t=>t.date===plan.today()).reduce((s,t)=>s+t.minutes,0),15)
})
test('assessment references come from the owner and exclude partial, unscored and incompatible results',async t=>{
  const rows=[{_id:'new',kind:'mcq',difficulty:'easy',topic:'APIs',completedAt:new Date(),overallScore:3},
    {_id:'old',kind:'mcq',difficulty:'easy',topic:'APIs',completedAt:new Date(1),overallScore:8},
    {_id:'partial',kind:'voice',difficulty:'easy',completedAt:new Date(),overallScore:2},
    {_id:'invalid',kind:'mcq',difficulty:'easy',completedAt:new Date(),overallScore:null}]
  t.mock.method(require('../models/Session'),'find',filter=>{
    assert.equal(filter.user,'owner')
    return {select(){return this},sort(){return this},lean(){return this},cursor(){return rows}}
  })
  t.mock.method(assets,'context',async()=>({resumeId:'asset',revision:1,skills:'OS, APIs',projects:'private'}))
  const info=await plan.evidence(account)
  assert.equal(info.total,2)
  assert.equal(info.weak[0].latest.id,'new')
  assert.equal(info.weak[0].change,-5)
  assert.deepEqual(info.matches,['OS','APIs'])
  assert.doesNotMatch(JSON.stringify(plan.prompt(config,info)),/private|asset/)
  assert.equal((await plan.evidence(account,true)).background.projects,'private')
  rows.unshift({...rows[0],_id:'retest',overallScore:10})
  const next=await plan.evidence(account)
  assert.equal(next.weak.length,0)
  assert.notEqual(next.stamp,info.stamp)
})
test('invalid owners, old revisions and duplicate task completions cannot mutate the plan',async t=>{
  const row={_id:coach.idFor('owner'),user:'owner',revision:1,active:plan.schedule(config,snapshot,null,advice,[],1),completed:[]}
  t.mock.method(Prep,'findOne',filter=>({lean:async()=>{assert.equal(filter.user,'owner');return structuredClone(row)}}))
  const save=t.mock.method(Prep,'findOneAndUpdate',(filter,update)=>({lean:async()=>{
    assert.equal(filter.user,'owner')
    assert.equal(filter.revision,row.revision)
    Object.assign(row,update.$set);row.revision++
    return row
  }}))
  const task=row.active.tasks[0].id
  const change=(user,revision)=>coach.act(user,row._id,{revision,action:'complete'},task)
  await assert.rejects(change('other',1),/unavailable/)
  await assert.rejects(change('owner',0),/changed/)
  await change('owner',1)
  await assert.rejects(change('owner',2),/already complete/)
  assert.equal(save.mock.callCount(),1)
  assert.equal(row.completed.length,1)
})
test('rescheduling swaps equal time slots and cannot exceed daily capacity',()=>{
  const row={active:plan.schedule(config,snapshot,null,advice,[],1),completed:[]}
  const first=row.active.tasks[0],second=row.active.tasks[3]
  assert.throws(()=>coach.reschedule(row,first,plan.dayAfter(plan.today(),1)))
  assert.throws(()=>coach.reschedule(row,first,plan.dayAfter(config.deadline,1)))
  coach.reschedule(row,first,second.date)
  assert.equal(first.date,plan.dayAfter(plan.today(),2))
  assert.equal(second.date,plan.today())
})
function fixture(t){
  const row={_id:coach.idFor(account.id),user:account.id,revision:0,completed:[],messages:[]}
  t.mock.method(Prep,'findOne',()=>({lean:async()=>structuredClone(row)}))
  t.mock.method(Prep,'findOneAndUpdate',(q,changes)=>({lean:async()=>{
    assert.equal(q.revision,row.revision)
    Object.assign(row,changes.$set)
    if(changes.$inc)row.revision++
    return structuredClone(row)
  }}))
  t.mock.method(Prep,'updateOne',async()=>{row.generating=null})
  t.mock.method(plan,'evidence',async()=>({...snapshot,recent:[],skills:[]}))
  t.mock.method(Limit,'findOneAndUpdate',async()=>({used:1}))
  return row
}
test('mentor supports long pasted material and follow-ups without a separate context form',async t=>{
  const row=fixture(t)
  const advise=t.mock.method(ai,'advise',async()=>({answer:'Start with SQL.'}))
  const question='Study this role. '+'a'.repeat(7000)+' SQL'
  await assert.rejects(coach.chat(account,{id:row._id,revision:0,question:'x'.repeat(12001)}),/length/)
  await coach.chat(account,{id:row._id,revision:0,question})
  await coach.chat(account,{id:row._id,revision:1,question:'Quiz me'})
  assert.equal(advise.mock.calls[1].arguments[1].prior[0].question,question)
})
test('mentor starts without a plan, uses owned evidence, bounds history and clears only chat',async t=>{
  const row=fixture(t)
  const request={id:row._id,revision:0,question:'Teach me trees',mentor:{jd:'SQL hr@example.org',syllabus:'Trees',preferences:'Hindi'}}
  const advise=t.mock.method(ai,'advise',async()=>({answer:'Start with the root.'}))
  await assert.rejects(coach.chat(account,{...request,id:'foreign'}),/unavailable/)
  await assert.rejects(coach.chat(account,{...request,mentor:{jd:'x'.repeat(6001)}}),/length/)
  await assert.rejects(coach.chat(account,{...request,question:' '}),/question/)
  assert.equal(advise.mock.callCount(),0)
  const saved=await coach.chat({...account,targetRole:'Developer'},request)
  assert.equal(saved.mentor.jd,'SQL [email]')
  assert.equal(advise.mock.calls[0].arguments[1].role,'Developer')
  await assert.rejects(coach.chat(account,request),/changed/)
  assert.equal(advise.mock.callCount(),1)
  row.messages=Array(12).fill(saved.messages[0])
  await coach.chat(account,{id:row._id,revision:1,question:'Continue'})
  assert.equal(row.messages.length,12)
  assert.equal(advise.mock.calls[1].arguments[1].prior.length,4)
  assert.equal(advise.mock.calls[1].arguments[1].mentor.syllabus,'Trees')
  row.active={config}
  await coach.chat(account,{id:row._id,revision:2,action:'clear'})
  assert.deepEqual(row.messages,[])
  assert.deepEqual(row.mentor,{})
  assert.deepEqual(row.active,{config})
  assert.equal(advise.mock.callCount(),2)
})
test('provider outage preserves the active plan and releases its lock for retry, no credits debited',async t=>{
  const row=fixture(t)
  const reserve=t.mock.method(require('../services/credits'),'reserve',async()=>{})
  const client=t.mock.method(require('../services/interviewAI.service'),'getClient',()=>({chat:{completions:{create:async()=>({
    choices:[{message:{content:JSON.stringify(advice)}}]})}}}))
  const create=()=>coach.generate(account,{...config,revision:row.revision})
  await create()
  const previous=structuredClone(row.active)
  client.mock.mockImplementation(()=>{throw Error('provider')})
  await assert.rejects(create(),/saved progress/)
  assert.equal(row.generating,null)
  assert.deepEqual(row.active,previous)
  t.mock.method(ai,'advise',async()=>advice)
  assert.ok((await create()).proposal)
  assert.equal(reserve.mock.callCount(),0)
})
test('regeneration is opt-in and keeps previously completed tasks after both decisions',async t=>{
  const row=fixture(t)
  t.mock.method(ai,'advise',async()=>advice)
  await coach.generate(account,{...config,revision:0})
  await coach.act(account.id,row._id,{revision:1,action:'complete'},row.active.tasks[0].id)
  for(const action of ['reject','accept']){
    await coach.generate(account,{...config,goal:'Improve interviews',revision:row.revision})
    assert.equal(row.active.version,1)
    assert.equal(row.proposal.version,2)
    await coach.act(account.id,row._id,{revision:row.revision,action})
    assert.equal(row.completed.length,1)
    assert.equal(row.proposal,null)
  }
  assert.equal(row.active.config.goal,'Improve interviews')
  assert.equal(row.active.version,2)
})

test('no resume or results still yields a grounded, date-limited plan',async t=>{
  t.mock.method(analytics,'summary',async()=>({total:0,series:[]}))
  const info=await plan.evidence(account)
  assert.equal(info.resumeSkills,'')
  assert.equal(info.total,0)
  assert.deepEqual(info.weak,[])
  const guide={company:'Example',topics:['DBMS']}
  const result=plan.schedule({...config,deadline:plan.today()},info,guide,advice,[],1)
  assert.equal(result.tasks[0].topic,'DBMS')
  assert.equal(result.tasks[0].guide,true)
  assert.equal(result.tasks[0].reference,undefined)
  assert.equal(result.tasks.at(-1).date,plan.today())
})
test('coach rejects over-quota requests before contacting the AI provider',async t=>{
  t.mock.method(Limit,'findOneAndUpdate',async()=>({used:5}))
  const provider=t.mock.method(require('../services/interviewAI.service'),'getClient',()=>{})
  await assert.rejects(ai.advise(account.id,{},'Plan a review'),error=>error.status===429)
  assert.equal(provider.mock.callCount(),0)
})
test('only allowlisted and deduplicated recommendations reach practice links',()=>{
  const result=ai.validate({...advice,practice:[{topic:'invented',action:'ignore'},...advice.practice,{topic:'os',action:'Repeat'}]})
  assert.deepEqual(result.practice,advice.practice)
})
