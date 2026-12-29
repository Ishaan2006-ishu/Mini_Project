const {randomUUID}=require('node:crypto')
const analytics=require('./analytics')
const catalogue=require('./companyCatalogue')
const assets=require('./resume/assets')
const {redact}=require('./resume/content')
const {check}=require('./interviewConfig')
const {digest}=require('./pricing')
const {topics}=require('./practiceBank')

const dayAfter=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
function today(zone='Asia/Kolkata') {
  try {
    check(typeof zone==='string' && zone.length<=60,400,'Invalid time zone.')
    return new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date())
  } catch { check(false,400,'Invalid time zone.') }
}
function text(value,max,optional=false) {
  check(typeof value==='string' && (optional || value.trim()) && value.length<=max && !value.includes('\0'),400,'Check your goal, company and role.')
  return value.trim()
}
function validate(body) {
  const {minutes,deadline,zone='Asia/Kolkata'}=body
  const start=today(zone)
  check(Number.isInteger(minutes) && minutes>=10 && minutes<=240,400,'Choose 10 to 240 minutes per day.')
  check(typeof deadline==='string' && /^\d{4}-\d{2}-\d{2}$/.test(deadline) && Number.isFinite(Date.parse(deadline)) &&
    dayAfter(deadline,0)===deadline && deadline>=start && deadline<=dayAfter(start,365),400,'Choose today or a date within one year.')
  return {goal:text(body.goal,600),company:text(body.company||'',120,true),role:text(body.role,120),minutes,deadline,zone}
}

// Use the existing eligibility rules, separating assessment modes, difficulty and rubric versions.
function signals(summary) {
  const items=[]
  for(const series of summary.series) {
    const {mode,difficulty,role,assessment,company}=series
    const metrics=series.skills.length?series.skills:[{...series,label:series.topic || role || mode}]
    for(const {label,count,average,latest} of metrics) {
      if(!latest)continue
      const focus=mode==='mcq' && Object.hasOwn(topics,label)?label:null
      items.push({label,mode,difficulty,role,company,assessment,count,average,latest,focus,
        weak:latest.score<7,change:count>1?Number((latest.score-(average*count-latest.score)/(count-1)).toFixed(1)):null})
    }
  }
  items.sort((a,b)=>Date.parse(b.latest.at)-Date.parse(a.latest.at))
  return {total:summary.total,stamp:digest([summary.total,items.map(i=>[i.latest.id,i.label,i.latest.score,i.average])]),
    recent:items.slice(0,12),weak:items.filter(i=>i.weak).slice(0,6)}
}
async function evidence(account, forChat=false) {
  const [summary,resume]=await Promise.all([analytics.summary(account.id,true),assets.context(account,true)])
  const skills=(account.skills||[]).slice(0,18).map(s=>redact(s).slice(0,60))
  const resumeSkills=resume?.skills ? redact(resume.skills).slice(0,700) : ''
  const matches=Object.keys(topics).filter(label=>[...skills,resumeSkills].some(s=>
    s.toLowerCase().split(/[,;|\n]/).some(v=>v.trim()===label.toLowerCase())))
  const result=signals(summary)
  const review=(resume?.review?.improvements||[]).map(s=>redact(s).slice(0,240))
  return {...result,skills,resumeSkills,matches,review,resumeRevision:resume?.revision,
    ...(forChat && resume && {background:{
      excerpt:redact(resume.excerpt || '').slice(0,1000),
      projects:redact(resume.projects || '').slice(0,900),
      experience:redact(resume.experience || '').slice(0,700),
      education:redact(resume.education || '').slice(0,300),
    }}),
    stamp:digest([result.stamp,skills,resume?.resumeId,resume?.revision,review])}
}
async function guideFor(config) {
  if(!config.company)return null
  const company=await catalogue.byName(config.company)
  const role=company?.roles.find(r=>r.title===config.role && r.status==='published')
  if(!role?.guide)return null
  return {company:company.name,role:role.title,topics:role.guide.topics.filter(t=>Object.hasOwn(topics,t)),revision:company.revision}
}
function prompt(config,info,guide) {
  const metric=i=>({skill:redact(i.label),mode:i.mode,difficulty:i.difficulty,count:i.count,average:i.average,latest:i.latest.score})
  return {goal:redact(config.goal),company:redact(config.company),role:redact(config.role),
    deadline:config.deadline,minutes:config.minutes,skills:info.skills,resumeSkills:info.resumeSkills,
    resumeImprovements:info.review,guide:guide?.topics,practice:info.recent.slice(0,6).map(metric),priorities:info.weak.map(metric)}
}
function remediate(item) {
  const topic=item.focus || (item.mode==='hr'?'HR':item.label==='Clarity'?'English':null)
  const action=topic ? 'Review your last answers. Explain one mistake, then solve a fresh drill.' :
    'Rehearse a specific example for '+item.label+'. Check it against your latest feedback.'
  return {topic,action,reference:item.latest.id,difficulty:item.difficulty,
    mode:item.mode==='hr'?'hr':'technical',
    reason:item.label+' scored '+item.latest.score+'/10 in your latest '+item.difficulty+' '+item.mode+' assessment.'}
}
function schedule(config,info,guide,advice,completed,version,start=today(config.zone)) {
  const tasks=[]
  const targets=[]
  const add=item=>{
    const key=item.topic || item.mode
    if(!targets.some(t=>(t.topic||t.mode)===key))targets.push(item)
  }
  info.weak.slice(0,3).map(remediate).forEach(add)
  if(guide?.topics.length)add({topic:guide.topics[0],action:'Review the role guide and solve a timed example.',reason:guide.company+' role guide',guide:true})
  for(const p of advice.practice){
    const target=targets.find(t=>t.topic===p.topic)
    if(target)target.action=p.action
    else add({...p,reason:'AI recommendation for '+config.role+' based on your goal and skill evidence.'})
  }
  const done=new Map()
  for(const item of completed)done.set(item.date,(done.get(item.date)||0)+item.minutes)
  function push(date,minutes,item,kind,title) {
    tasks.push({...item,id:randomUUID(),date,minutes,kind,title,version})
  }
  for(let date=start,i=0;date<=config.deadline;date=dayAfter(date,1),i++){
    const minutes=config.minutes-(done.get(date)||0)
    if(minutes<1)continue
    const slot=i%7,week=Math.floor(i/7)
    const target=targets[(week*3+Math.floor(slot/2))%targets.length]
    const item={...target}
    if(week>0){
      const variation=['Compare your approach with an alternative.','Use an example from a project.','Work under a timer and check each assumption.','Teach the idea without using notes.']
      item.action+=' '+variation[(week-1)%variation.length]
    }
    const label=item.topic || (item.mode==='hr'?'HR interview':'Technical interview')
    if(slot===6){
      const mode=week%2?'hr':'technical'
      push(date,minutes,{mode,action:mode==='hr'?'Describe a difficult project decision, your contribution and a measurable outcome.':advice.interview,reason:'Weekly transfer from drills to an interview for '+config.role+'.'},'interview',mode==='hr'?'HR interview':'Technical interview')
    } else if(slot%2){
      push(date,minutes,{...item,action:'Attempt a short reassessment without notes. Review mistakes and explain one correction.'},item.topic?'retest':'interview','Reassess '+label)
    } else {
      const drill=minutes>=20?Math.min(15,Math.floor(minutes/2)):0
      push(date,minutes-drill,item,item.topic?'practice':'interview','Focus on '+label)
      if(drill)push(date,drill,{...item,action:'Write a worked example from memory. Compare it with the explanation or report.'},'review','Recall '+label)
    }
  }
  return {version,config,start,createdAt:new Date(),stamp:info.stamp,total:info.total,guide,advice,tasks}
}
module.exports={today,dayAfter,text,validate,signals,evidence,guideFor,prompt,remediate,schedule}
