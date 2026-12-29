const {randomUUID}=require('node:crypto')
const PrepPlan=require('../models/PrepPlan')
const {check}=require('./interviewConfig')
const {digest}=require('./pricing')
const {redact}=require('./resume/content')
const plan=require('./coachPlan')
const ai=require('./coachAI')

const idFor=user=>digest(['coach',user]).slice(0,24)
const scope=user=>({_id:idFor(user),user})
const changed='Your plan changed. Reload it before trying again.'
async function load(user) {
  return await PrepPlan.findOne(scope(user)).lean() ||
    {...scope(user),revision:0,active:null,proposal:null,completed:[],messages:[]}
}
function view(row) {
  const {_id,revision,active,proposal,completed,messages}=row
  return {id:_id,revision,active,proposal,completed,messages,mentor:row.mentor || {},today:plan.today(active?.config.zone)}
}
async function dashboard(account) {
  const [row,info]=await Promise.all([load(account.id),plan.evidence(account)])
  return {...view(row),info,defaults:{role:account.targetRole || account.companyGoals?.[0]?.title || '',
    company:account.targetCompany || '',goal:account.preparationGoals || '',deadline:account.targetDate || ''}}
}
function revision(row,body) {
  check(body.revision===row.revision,409,changed)
}
async function update(row,fields,filter={},upsert=false) {
  const next=await PrepPlan.findOneAndUpdate({...scope(row.user),revision:row.revision,...filter},
    {$set:fields,$inc:{revision:1}},{returnDocument:'after',upsert}).lean()
  check(next,409,changed)
  return view(next)
}
async function generate(account,body) {
  const config=plan.validate(body)
  const row=await load(account.id)
  revision(row,body)
  const key=randomUUID()
  const now=new Date()
  // Do not hold a database transaction while waiting for OpenRouter.
  const claim=await PrepPlan.findOneAndUpdate({...scope(account.id),revision:row.revision,
    $or:[{generating:null},{'generating.until':{$lt:now}}]},
    {$set:{generating:{key,until:new Date(+now+55000)}}},
    {upsert:row.revision===0,returnDocument:'after'}).lean()
  check(claim,409,'Generation already in progress. Reload shortly.')
  try {
    const [info,guide]=await Promise.all([plan.evidence(account),plan.guideFor(config)])
    const advice=await ai.advise(account.id,plan.prompt(config,info,guide))
    const version=(row.active?.version||0)+1
    const next=plan.schedule(config,info,guide,advice,row.completed,version)
    const fields=row.active?{proposal:next}:{active:next}
    const saved=await update(row,{...fields,generating:null},{'generating.key':key})
    return {...saved,info}
  } catch(error) {
    await PrepPlan.updateOne({...scope(account.id),'generating.key':key},{$unset:{generating:1}})
    throw error
  }
}
async function owned(user,id,body) {
  check(id===idFor(user),404,'Plan unavailable.')
  const row=await load(user)
  check(row.active,404,'Plan unavailable.')
  revision(row,body)
  return row
}
function reschedule(row,task,date) {
  const {active,completed}=row
  check(typeof date==='string' && date!==task.date && date>=plan.today(active.config.zone) &&
    date<=active.config.deadline && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
    plan.dayAfter(date,0)===date,400,'Choose a different remaining study day.')
  const pending=active.tasks.filter(t=>!t.done && t.date===date)
  const used=[...pending,...completed.filter(t=>t.date===date)].reduce((sum,t)=>sum+t.minutes,0)
  if (used+task.minutes>active.config.minutes) {
    const swap=pending.find(t=>t.minutes===task.minutes)
    check(swap && task.date>=plan.today(active.config.zone),409,'That day is full. Choose another day or regenerate your plan.')
    swap.date=task.date
  }
  task.date=date
  active.tasks.sort((a,b)=>a.date.localeCompare(b.date))
}
async function act(user,id,body,taskId) {
  const row=await owned(user,id,body)
  if(!taskId) {
    check(row.proposal && ['accept','reject'].includes(body.action),409,'No matching plan proposal.')
    if(body.action==='accept'){
      check(row.proposal.config.deadline>=plan.today(row.proposal.config.zone),409,'This proposal has expired. Regenerate it.')
      return update(row,{active:row.proposal,proposal:null})
    }
    return update(row,{proposal:null})
  }
  check(!row.proposal,409,'Accept or reject the proposed changes before editing tasks.')
  const task=row.active.tasks.find(t=>t.id===taskId)
  check(task,404,'Task unavailable.')
  check(!task.done,409,'This task is already complete.')
  if(body.action==='reschedule')reschedule(row,task,body.date)
  else {
    check(body.action==='complete',400,'Unknown task action.')
    task.done=new Date()
    row.completed.push({...task,role:row.active.config.role})
  }
  return update(row,{active:row.active,completed:row.completed})
}
function mentorText(value,max) {
  check(typeof value==='string' && value.length<=max && !value.includes('\0'),400,'Check the length and format of your mentor inputs.')
  return redact(value.trim()).replace(/https?:\/\/\S+/gi,'[link]')
}
async function chat(account,body) {
  check(body.id===idFor(account.id),404,'Conversation unavailable.')
  const row=await load(account.id)
  revision(row,body)
  check(!row.generating?.until || new Date(row.generating.until)<=new Date(),409,'Plan generation in progress. Refresh shortly.')
  if(body.action==='clear')return update(row,{messages:[],mentor:{}})
  check(body.action===undefined,400,'Unknown chat action.')
  const question=mentorText(body.question,12000)
  check(question,400,'Enter a question.')
  const input=body.mentor===undefined ? row.mentor || {} : body.mentor
  check(input && typeof input==='object' && !Array.isArray(input),400,'Invalid mentor context.')
  const mentor={jd:mentorText(input.jd ?? '',6000),syllabus:mentorText(input.syllabus ?? '',2500),
    preferences:mentorText(input.preferences ?? '',600)}
  const info=await plan.evidence(account,true)
  const config=row.active?.config || {role:account.targetRole || account.companyGoals?.[0]?.title || '',
    company:account.targetCompany || '',goal:account.preparationGoals || '',deadline:account.targetDate}
  const context=plan.prompt(config,info,row.active?.guide)
  const evidence={...context,mentor,background:info.background,total:info.total,
    recent:info.recent.map(i=>({skill:redact(i.label),role:redact(i.role || ''),mode:i.mode,
      difficulty:i.difficulty,count:i.count,average:i.average,latest:i.latest.score,change:i.change,at:i.latest.at})),
    completedTasks:row.completed.slice(-4).map(t=>redact(t.title).slice(0,160)),
    prior:recentConversation(row.messages)}
  delete evidence.practice
  const {answer}=await ai.advise(account.id,evidence,question)
  const messages=[...row.messages,{question,answer,createdAt:new Date()}].slice(-12)
  const saved=await update(row,{messages,mentor},{$or:[{generating:null},{'generating.until':{$lt:new Date()}}]},row.revision===0)
  const publicInfo={...info}
  delete publicInfo.background
  return {...saved,info:publicInfo}
}
function recentConversation(messages) {
  // Keep a pasted brief intact for follow-ups without multiplying the input budget per turn.
  let remaining=12000
  return messages.slice(-4).reverse().map(m=>{
    const question=m.question.slice(0,remaining)
    remaining-=question.length
    return {question,answer:m.answer.slice(0,1000)}
  }).reverse()
}
module.exports={dashboard,generate,act,chat,reschedule,idFor}
