const {test} = require('node:test')
const assert = require('node:assert/strict')
assert.equal(process.permission?.has('net'),false,'Use npm test')
const judge=require('../services/judge')
const coding=require('../services/coding')
const full=require('../services/fullMock')
const {CodeRun,Mock,Limit}=require('../models/Lab')
const {problems,publicProblem}=require('../services/problems')
const base={language:'python',source:'synthetic',kind:'submit',problem:'net-change',requestKey:'fixture-123'}
const encode=v=>Buffer.from(v).toString('base64')
test('catalogue and custom runs exclude private checks',()=>{
  for(const p of problems) {
    assert.ok(!Object.hasOwn(publicProblem(p),'hidden'))
    assert.ok(p.hidden.length>=2)
  }
  assert.deepEqual(coding.plan({...base,kind:'run',input:'hello'}).tests,[{input:'hello'}])
  assert.equal(coding.plan({...base,input:'ignore'}).tests.length,4)
  for(const value of [{language:'__proto__'},{language:'shell'},{source:'x'.repeat(16001)},{problem:'bad'},{kind:'run',input:'z'.repeat(4097)}])
    assert.throws(()=>coding.plan({...base,...value}))
})
test('judge verdicts distinguish failures and withhold all private streams',()=>{
  for(const [id,status] of [[4,'Wrong Answer'],[5,'Time Limit Exceeded'],[6,'Compilation Error'],[7,'Runtime Error'],[8,'Output Limit Exceeded']])
    assert.deepEqual(judge.verdict({status:{id},stderr:encode('sensitive'),stdout:encode('sensitive'),memory:777,time:5},{hidden:true}),{status})
  assert.equal(judge.verdict({status:{id:3},stdout:encode('4\n')},{output:'7'}).status,'Wrong Answer')
  assert.equal(judge.verdict({status:{id:3},stdout:encode('7\n')},{output:'7'}).status,'Accepted')
  assert.throws(()=>judge.verdict({status:{id:13}},{}))
})
test('provider double checks limits, matches out-of-order tokens and redacts hidden outputs',async()=>{
  const jobs=[{token:'fixture-1'},{token:'fixture-2'}]
  const result=await judge.evaluate('fixture','cpp',[{input:'1',output:'1'},{input:'secret',output:'2',hidden:true}],async(path,body)=>{
    if(body){
      for(const job of body.submissions) {
        assert.equal(job.enable_network,false)
        assert.equal(job.language_id,54)
        assert.equal(job.cpu_time_limit,2)
        assert.equal(job.memory_limit,256000)
        assert.equal(job.max_file_size,64)
      }
      return jobs
    }
    return {submissions:[{...jobs[1],status:{id:3},stdout:encode('secret')},{...jobs[0],status:{id:3},stdout:encode('1')}]}
  })
  assert.equal(result.passed,1)
  assert.equal(result.hiddenPassed,0)
  assert.equal(result.visible.length,1)
  assert.doesNotMatch(JSON.stringify(result),/secret|fixture/)
})
test('run ownership and throttling fail closed',async t=>{
  t.mock.method(CodeRun,'findOne',filter=>({lean:async()=>{assert.equal(filter.user,'owner');return null}}))
  await assert.rejects(coding.read('owner','a'.repeat(24)),/unavailable/)
  t.mock.method(Limit,'findOneAndUpdate',async()=>({used:7}))
  await assert.rejects(coding.quota('owner','minute',6,1),/quota/)
})
test('mock selection and incomplete evidence cannot create a combined score',()=>{
  for(const s of [[],['hr'],['hr','hr'],['coding','bad']])assert.throws(()=>full.stagesOf(s))
  const stages=full.stagesOf(['technical','coding'])
  const a={stage:'technical',score:8,tip:'Explain'},b={stage:'coding',score:4,tip:'Test'}
  assert.equal(full.summarize(stages,[a]).score,null)
  assert.equal(full.summarize(stages,[a,{...b,partial:true}]).score,null)
  assert.equal(full.summarize(stages,[a,b]).score,6)
  assert.equal(full.summarize(stages,[a,b]).weaknesses.length,1)
})
test('stale, premature and foreign mock actions cannot progress',async t=>{
  t.mock.method(Mock,'findOne',q=>({lean:async()=>q.user==='owner'?{state:'active',version:3,expiresAt:new Date(Date.now()+10000)}:null}))
  const id='b'.repeat(24)
  await assert.rejects(full.action('owner',id,{version:2,action:'begin'}),/changed/)
  await assert.rejects(full.action('other',id,{version:3,action:'begin'}),/unavailable/)
  await assert.rejects(full.action('owner',id,{version:3,action:'advance'}),/Complete/)
})

test('language selection cannot override server limits or switch to local code',async()=>{
  for (const [language,id] of Object.entries({python:92,java:91,javascript:93,cpp:54})) {
    const requests=[]
    await assert.rejects(judge.evaluate('opaque text',language,[{input:''}],async (path,body)=>{
      requests.push(body.submissions[0])
      return []
    }),/rejected/)
    assert.equal(requests[0].language_id,id)
    assert.equal(requests[0].enable_network,false)
  }
})
test('mock report charges exactly once on completion and never accepts a client result',async t=>{
  const credits=require('../services/credits')
  const mock={_id:'a'.repeat(24),user:'owner',state:'active',version:4,index:1,stages:['hr','coding'],
    active:{stage:'coding',deadline:new Date(Date.now()+10000)},problem:'net-change',
    results:[{stage:'hr',score:6,tip:'Discuss teamwork'}],metered:true,expiresAt:new Date(Date.now()+10000)}
  t.mock.method(Mock,'findOne',()=>({lean:async()=>({...mock})}))
  t.mock.method(Mock,'updateOne',async(filter,change)=>{
    assert.equal(filter.version,4)
    Object.assign(mock,change.$set)
    return {modifiedCount:1}
  })
  t.mock.method(CodeRun,'findOne',filter=>({sort:()=>({lean:async()=>{
    assert.equal(filter.user,'owner')
    assert.equal(filter.mock,mock._id)
    assert.equal(filter.kind,'submit')
    return {_id:'run',status:'Wrong Answer',result:{passed:2,total:4}}
  }})}))
  t.mock.method(credits,'atomic',async work=>work({}))
  const debit=t.mock.method(credits,'transition',async()=>{})
  const action={action:'advance',version:4,score:10}
  const saved=await full.action('owner',mock._id,action)
  assert.equal(saved.report.score,5.5)
  await full.action('owner',mock._id,action)
  assert.equal(debit.mock.callCount(),1)
  assert.equal(debit.mock.calls[0].arguments[2],'settled')
})

test('ambiguous provider tokens cannot mix visible and hidden output',async()=>{
  await assert.rejects(judge.evaluate('opaque text','java',[{input:'1'},{input:'2',hidden:true}],
    async()=>[{token:'duplicated'},{token:'duplicated'}]),/rejected/)
  assert.equal(judge.verdict({status:{id:11},stderr:encode('MemoryError')},{}).status,'Memory Limit Exceeded')
  assert.deepEqual(judge.verdict({status:{id:3},time:'0.022',memory:1304,stdout:encode('ok')},{output:'ok'}),
    {status:'Accepted',seconds:0.022,memoryKB:1304,output:'ok',diagnostic:''})
})

test('concurrent mock submissions claim one slot and allow a retry after an outage',async t=>{
  const mock='a'.repeat(24)
  const attempts=new Map()
  const active={}
  t.mock.method(Mock,'findOne',()=>({lean:async()=>({active:{...active}})}))
  t.mock.method(Mock,'updateOne',async (filter,update)=>{
    assert.equal(filter.user,'owner')
    assert.equal(filter['active.stage'],'coding')
    assert.ok(filter['active.deadline'].$gt instanceof Date)
    if((active.submission??null)!==filter['active.submission'])return {modifiedCount:0}
    active.submission=update.$set['active.submission']
    return {modifiedCount:1}
  })
  t.mock.method(CodeRun.db,'transaction',async work=>work({}))
  t.mock.method(CodeRun,'findOne',({_id})=>({lean:async()=>attempts.get(_id)}))
  t.mock.method(CodeRun,'create',async rows=>{attempts.set(rows[0]._id,rows[0]);return rows})
  t.mock.method(CodeRun,'updateOne',async ({_id},update)=>Object.assign(attempts.get(_id),update.$set))
  t.mock.method(Limit,'findOneAndUpdate',async()=>({used:1}))
  const execute=t.mock.method(judge,'evaluate',async()=>{throw Error('offline')})
  const start=requestKey=>coding.start('owner',{...base,requestKey,mock})
  const results=await Promise.allSettled([start('attempt-one'),start('attempt-two')])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(execute.mock.callCount(),1)
  assert.equal(attempts.get(active.submission).status,'Judge unavailable')
  execute.mock.mockImplementation(async()=>({status:'Accepted',total:4,passed:4}))
  const saved=await start('attempt-three')
  assert.equal(saved.status,'Accepted')
  assert.equal((await start('attempt-three'))._id,saved._id)
  await assert.rejects(start('attempt-four'),/already recorded/)
  assert.equal(execute.mock.callCount(),2)
})

test('expired coding round without a verdict releases the hold and never invents a score',async t=>{
  const credits=require('../services/credits')
  const mock={_id:'c'.repeat(24),user:'owner',state:'active',version:2,index:0,stages:['coding','technical'],
    active:{stage:'coding',deadline:new Date(0)},problem:'net-change',results:[],metered:true,expiresAt:new Date(Date.now()+5000)}
  t.mock.method(Mock,'findOne',()=>({lean:async()=>({...mock})}))
  t.mock.method(Mock,'updateOne',async(q,change)=>{Object.assign(mock,change.$set);return {modifiedCount:1}})
  t.mock.method(CodeRun,'findOne',()=>({sort:()=>({lean:async()=>null})}))
  t.mock.method(credits,'atomic',async work=>work({}))
  const debit=t.mock.method(credits,'transition',async()=>{})
  const saved=await full.action('owner',mock._id,{action:'advance',version:2})
  assert.equal(saved.report.score,null)
  assert.equal(saved.state,'partial')
  assert.equal(debit.mock.calls[0].arguments[2],'released')
})

test('AI coaching sees public evidence only and cannot change the grade',async t=>{
  const saved={kind:'submit',problem:'net-change',status:'Wrong Answer',result:{total:4},language:'python',source:'synthetic'}
  t.mock.method(CodeRun,'findOne',()=>({lean:async()=>saved}))
  t.mock.method(CodeRun,'updateOne',async(q,change)=>{
    if(change.$set?.coaching) saved.coaching=change.$set.coaching
    return {modifiedCount:1}
  })
  t.mock.method(Limit,'findOneAndUpdate',async()=>({used:1}))
  const create=async ({messages})=>{
    assert.ok(!Object.hasOwn(JSON.parse(messages[1].content).question,'hidden'))
    return {choices:[{message:{content:JSON.stringify({explanation:'Read all values.',complexity:'O(n)',improvement:'Check boundaries.',score:10})}}]}
  }
  const ai=t.mock.method(require('../services/interviewAI.service'),'getClient',()=>({chat:{completions:{create}}}))
  const review=await coding.review('owner','d'.repeat(24),'Single pass')
  assert.equal(review.score,undefined)
  assert.equal(saved.status,'Wrong Answer')
  assert.deepEqual(await coding.review('owner','d'.repeat(24),'Single pass'),review)
  assert.equal(ai.mock.callCount(),1)
})

test('five rounds retain context, follow server order and settle the parent only',async t=>{
  const credits=require('../services/credits')
  const voice=require('../services/interview.service')
  const mcq=require('../services/mcq.service')
  const Session=require('../models/Session')
  const stages=['aptitude','concepts','coding','technical','hr']
  const mock={_id:'a'.repeat(24),user:'owner',state:'active',version:0,index:0,stages,role:'Engineer',
    context:{company:'Example',jobDescription:'Testing',resume:{revision:3}},company:'Example',difficulty:'hard',
    problem:'net-change',results:[],metered:true,expiresAt:new Date(Date.now()+10800000)}
  const children=[]
  t.mock.method(Mock,'findOne',()=>({lean:async()=>structuredClone(mock)}))
  t.mock.method(Mock,'updateOne',async(q,change)=>{
    assert.equal(q.version,mock.version)
    Object.assign(mock,change.$set)
    for (const [key,n] of Object.entries(change.$inc))mock[key]+=n
    return {modifiedCount:1}
  })
  t.mock.method(Session,'create',async rows=>children.push(rows[0]))
  t.mock.method(voice,'control',async()=>{})
  t.mock.method(mcq,'readOrSubmit',async(user,id)=>{
    const row=children.find(r=>r._id===id)
    assert.equal(row.mockId,mock._id)
    assert.equal(row.company,'Example')
    assert.equal(row.creditReservationId,undefined)
    if (row.kind==='voice') {
      assert.equal(row.interviewContext.jobDescription,'Testing')
      assert.equal(row.interviewContext.resume.revision,3)
      assert.equal(row.interviewContext.mode,stages[mock.index])
      assert.equal(row.interviewContext.mockRounds.length,mock.index)
    } else assert.equal(row.questions.length,2)
    return {kind:row.kind,questions:[{userAnswer:'A'}],completedAt:new Date(),overallScore:7}
  })
  t.mock.method(CodeRun,'findOne',()=>({sort:()=>({lean:async()=>({_id:'run',status:'Accepted',result:{passed:4,total:4}})})}))
  t.mock.method(credits,'atomic',async work=>work({}))
  const transition=t.mock.method(credits,'transition',async()=>{})
  const act=action=>full.action('owner',mock._id,{version:mock.version,action})
  for(const stage of stages){
    const current=await act('begin')
    assert.equal(current.active.stage,stage)
    assert.ok(current.active.deadline>new Date())
    assert.equal(current.context,undefined)
    await assert.rejects(act('begin'),/already in progress/)
    await act('advance')
  }
  assert.equal(mock.state,'completed')
  assert.equal(mock.report.score,7.6)
  assert.equal(transition.mock.callCount(),1)
  assert.equal(children.length,4)
})

test('deferred coding cannot reserve a new mock and noncoding reports score selected stages only',async()=>{
  await assert.rejects(full.start({id:'student'},{stages:['coding','hr']}),/deferred/)
  const report=full.summarize(['aptitude','hr'],[{stage:'aptitude',score:8,tip:'Review'},{stage:'hr',score:7,tip:'Explain'}])
  assert.equal(report.score,7.5)
  assert.equal(report.complete,true)
  assert.doesNotMatch(JSON.stringify(report),/coding/i)
})
