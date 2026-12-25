const Session = require('../models/Session')
const {Mock, CodeRun} = require('../models/Lab')
const pricing = require('./pricing')
const credits = require('./credits')
const coding = require('./coding')
const {problems} = require('./problems')
const mcq = require('./mcq.service')
const voice = require('./interview.service')
const {check, snapshot, configuration} = require('./interviewConfig')
const bank = require('./practiceBank')
const titles = { aptitude:'Aptitude', concepts:'Technical MCQs', coding:'Coding', technical:'Technical interview', hr:'HR interview' }
const minutes = { aptitude:5, concepts:5, coding:20, technical:10, hr:10 }
const topics = { aptitude:'Quantitative aptitude', concepts:'DSA' }
const idFor = data => pricing.digest(data).slice(0,24)

function stagesOf(stages) {
  check(Array.isArray(stages) && stages.length>=2 && stages.length<=5 &&
    stages.every((s,i)=>typeof s==='string' && Object.hasOwn(minutes,s) && stages.indexOf(s)===i),
  400,'Choose two to five distinct rounds.')
  return stages
}
function view(row) {
  const {_id,role,company,difficulty,problem,stages,state,index,version,active,results,createdAt,expiresAt,report}=row
  return {_id,role,company,difficulty,problem,stages,state,index,version,active,results,createdAt,expiresAt,report,
    serverNow:new Date(),usesResume:!!row.context?.resume,usesJD:!!row.context?.jobDescription}
}
async function load(user,id) {
  check(coding.idValid(id),400,'Invalid mock.')
  const row=await Mock.findOne({_id:id,user}).lean()
  check(row,404,'Mock unavailable.')
  return row
}
async function start(account,body) {
  const user=account.id
  const stages=stagesOf(body.stages)
  check(!stages.includes('coding'),409,'Coding is deferred. Choose other rounds.')
  const role=typeof body.role==='string' && body.role.trim()
  check(role && role.length<=120 && coding.key(body.requestKey),400,'Select a role.')
  const problem=problems.find(p=>p.id===body.problem)
  check(!stages.includes('coding') || problem,400,'Choose a coding problem.')
  const config=configuration({...body,role,mode:body.company?'company':'technical',durationMinutes:10,channel:'voice'},voice.levels.fresher)
  const fingerprint=pricing.digest([config,stages,problem?.id])
  const _id=idFor(['full',user,body.requestKey])
  const existing=await Mock.findOne({_id,user}).lean()
  if (existing) {
    check(existing.fingerprint===fingerprint,409,'Configuration changed.')
    return view(existing)
  }
  await coding.quota(user,'mock',6,60)
  const context=await snapshot(account,config)
  const createdAt=new Date(), expiresAt=new Date(+createdAt+3*3600000)
  const metered=pricing.enabled()
  await credits.atomic(async session=>{
    if (metered && !await credits.reserve(user,_id,'full',fingerprint,body.quoteVersion,expiresAt,session)) return
    await Mock.create([{_id,user,stages,role,context,company:config.company,difficulty:config.difficulty,
      problem:problem?.id,createdAt,expiresAt,fingerprint,metered,state:'active',version:0,index:0,results:[]}],{session})
  })
  return view(await load(user,_id))
}
const filter = row=>({_id:row._id,user:row.user,state:'active',version:row.version})
async function begin(row) {
  check(!row.active,409,'A round is already in progress.')
  const stage=row.stages[row.index]
  const id=idFor([row._id,row.index])
  const durationMinutes=minutes[stage]
  const deadline=new Date(Date.now()+durationMinutes*60000)
  const allowance=['hr','technical'].includes(stage) ? voice.PAUSE_MS : 0
  check(+deadline+allowance<+row.expiresAt,409,'Too little time remains. Finish this mock.')
  const shared={_id:id,mockId:row._id,user:row.user,role:row.role,company:row.company,
    type:'interview',difficulty:row.difficulty,durationMinutes,deadlineAt:deadline,overallScore:null}
  let child
  if (topics[stage]) {
    const questions=mcq.questionsFromProvider(bank.sample(topics[stage],row.difficulty,2),2)
    child=mcq.fieldsFor({...shared,count:2,source:'curated',topic:topics[stage],untimed:false},questions)
  } else if (stage!=='coding') {
    const context={...row.context,mode:stage,mockRounds:row.results.map(({stage,score})=>({stage,score}))}
    child={...shared,kind:'voice',count:voice.levels.fresher.count,interviewContext:context,
      interview:{state:'created',version:0,level:'Fresher',startKey:id,attempts:0,turns:[],pauseBudgetMs:voice.PAUSE_MS}}
  }
  await credits.atomic(async session=>{
    const changed=await Mock.updateOne({...filter(row),active:null},{$inc:{version:1},$set:{active:{id,stage,deadline}}},{session})
    check(changed.modifiedCount,409,'Round changed. Refresh saved progress.')
    if (child) await Session.create([child],{session})
  })
  if (child?.kind==='voice') {
    // A failed opening is recoverable via the existing saved-step control.
    try { await voice.control(row.user,id,{version:0},'resume') } catch { /* saved session remains resumable */ }
  }
}
function summarize(stages,results) {
  const scored=results.filter(r=>Number.isFinite(r.score))
  const complete=results.length===stages.length && results.every((r,i)=>r.stage===stages[i]) && results.every(r=>!r.partial && Number.isFinite(r.score))
  return {complete, score:complete?Number((scored.reduce((n,r)=>n+r.score,0)/stages.length).toFixed(1)):null,
    strengths:scored.filter(r=>r.strength || r.score>=7).map(r=>titles[r.stage]+' · '+(r.strength || r.score+'/10')),
    weaknesses:scored.filter(r=>r.weakness || r.score<7).map(r=>titles[r.stage]+' · '+(r.weakness || r.score+'/10')),
    recommendations:[...results.map(r=>titles[r.stage]+' · '+r.tip),...stages.slice(results.length).map(s=>'Complete the '+titles[s]+' round for evidence.')]}
}
async function evidence(row) {
  const {id,stage,deadline}=row.active
  if (stage==='coding') {
    if (row.active.submission) {
      const saved=await coding.read(row.user,row.active.submission)
      if (saved.status==='Running') return {pending:true}
    }
    const run=await CodeRun.findOne({...(row.active.submission && {_id:row.active.submission}),user:row.user,mock:row._id,kind:'submit',problem:row.problem,
      createdAt:{$lte:deadline},status:{$nin:['Running','Judge unavailable']}}).sort({createdAt:1}).lean()
    if (!run) return null
    return {stage,id:run._id,score:Number((10*run.result.passed/run.result.total).toFixed(1)),
      detail:run.status+' · '+run.result.passed+'/'+run.result.total,
      tip:run.status==='Accepted'?'Explain your time and space bounds.':'Trace a minimal counterexample and retest boundary inputs.'}
  }
  const child=await mcq.readOrSubmit(row.user,id)
  if (!child.completedAt) return null
  const partial=child.report?.partial || !Number.isFinite(child.overallScore) ||
    (child.kind==='mcq' && child.questions.some(q=>!q.userAnswer))
  return {stage,id,score:child.overallScore ?? null,partial:!!partial,
    strength:child.report?.strengths?.[0],weakness:child.report?.weaknesses?.[0],
    detail:child.report?.summary || child.topic || child.state,
    tip:child.report?.improvements?.[0] || (child.topic?'Review '+child.topic+' explanations and repeat missed questions.':'Practice one concrete example for '+stage+'.')}
}
async function finish(row,results,session) {
  const report=summarize(row.stages,results)
  const settle=results.length===row.stages.length && results.every(r=>Number.isFinite(r.score))
  const state=report.complete?'completed':'partial'
  const updated=await Mock.updateOne(filter(row),{$inc:{version:1},$set:{results,report:{...report,
    billing:row.metered?(settle?'settled':'released'):'off'},state,active:null,index:results.length}},{session})
  check(updated.modifiedCount,409,'Mock changed. Reload saved progress.')
  if (row.metered) await credits.transition(row.user,row._id,settle?'settled':'released',session)
}
async function advance(row,stop) {
  const observed=row.active && await evidence(row)
  const result=observed?.pending ? null : observed
  if (!observed && row.active?.stage==='coding' && row.active.deadline<=new Date()) stop=true
  check(result || stop,409,'Complete this round first. Reload after grading.')
  const results=result?[...row.results,result]:row.results
  await credits.atomic(async session=>{
    if (stop || results.length===row.stages.length || result?.score==null) {
      if (row.active && !result && row.active.stage!=='coding') {
        const end=await Session.updateOne({_id:row.active.id,user:row.user,mockId:row._id,completedAt:null},
          {$set:{completedAt:new Date(),overallScore:null,...(!topics[row.active.stage] && {'interview.state':'cancelled','interview.report':require('./interviewReport').unscored('Mock stopped.')})}},{session})
        check(end.modifiedCount,409,'Round changed. Refresh before finishing.')
      }
      return finish(row,results,session)
    }
    const changed=await Mock.updateOne(filter(row),{$set:{active:null,results},$inc:{version:1,index:1}},{session})
    check(changed.modifiedCount,409,'Round changed. Reload saved progress.')
  })
}
async function expire(user,id) {
  const row=await load(user,id)
  if (row.state==='active' && row.expiresAt<=new Date()) {
    await advance(row,true)
    return load(user,id)
  }
  return row
}
async function action(user,id,body) {
  const row=await load(user,id)
  if (row.state!=='active') return view(row)
  check(body.version===row.version,409,'Mock changed. Refresh saved progress.')
  if (row.expiresAt<=new Date() || body.action==='finish') await advance(row,true)
  else if (body.action==='begin') await begin(row)
  else if (body.action==='advance') await advance(row,false)
  else check(false,400,'Unknown action.')
  return view(await load(user,id))
}
module.exports={start,action,expire,view,load,summarize,stagesOf}
