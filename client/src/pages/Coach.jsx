import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import api, { walletAPI } from '../services/api'

const card='card p-5 sm:p-6 space-y-4 min-w-0'
const field='block mt-1 w-full min-w-0 border border-slate-300 bg-white rounded-xl p-3 text-sm text-slate-900'
const primary='btn-primary disabled:opacity-50'
const link='font-semibold text-indigo-700 hover:underline'
const label='text-xs font-bold uppercase tracking-widest'
const day=(date,n=0)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
const dateLabel=(value)=>new Date(value+'T00:00:00').toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'})
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date())
const errorText=e=>e.response?.data?.message || 'Connection interrupted. Reload your saved plan before trying again.'
const remaining=(tasks)=>tasks.filter(t=>!t.done).length
const percent=tasks=>tasks.length?Math.round(100*(1-remaining(tasks)/tasks.length)):0

export default function Coach() {
  const [data,setData]=useState()
  const [wallet,setWallet]=useState()
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const [refresh,setRefresh]=useState(0)
  const [editing,setEditing]=useState(false)
  const [notice,setNotice]=useState('')
  const [draft,setDraft]=useState(null)
  useEffect(()=>{
    let live=true
    api.get('/plans/preparation').then(r=>{if(live)setData(r.data)})
      .catch(e=>{if(live)setError(errorText(e))})
    walletAPI.get().then(r=>{if(live)setWallet(r.data.wallet)}).catch(()=>{})
    return ()=>{live=false}
  },[refresh])
  const active=data?.active
  const proposal=data?.proposal
  const info=data?.info
  const changed=active && active.stamp!==info.stamp
  function reload(){
    setError('');setNotice('');setRefresh(i=>i+1)
  }
  async function save(path,body,message,action='Saving'){
    if(busy)return
    setBusy(action);setNotice('');setError('')
    try {
      const result=await api.post(path,{...body,revision:data.revision},{timeout:40000})
      setData(prev=>({...prev,...result.data}))
      setNotice(message)
      return true
    } catch(e){
      setError(errorText(e))
      window.scrollTo({top:0,behavior:'smooth'})
      return false
    } finally {setBusy('')}
  }
  async function generate(config){
    if(await save('/plans/preparation',config,active?'Review the proposed schedule below.':'Your plan is saved.','Planning')){
      setEditing(false);setDraft(null);window.scrollTo({top:0})
    }
  }
  const decision=action=>save('/plans/'+data.id+'/decision',{action},action==='accept'?'New plan accepted. Your completed tasks are saved.':'Your original plan is unchanged.')
  const taskAction=(task,action,date)=>save('/plans/'+data.id+'/tasks/'+task.id+'/'+action,{date},date?'Schedule updated.':'Task completed.')
  return <><Navbar/><main className="max-w-6xl mx-auto px-4 py-7 space-y-5 text-slate-900 [overflow-wrap:anywhere]">
    <header className="flex justify-between flex-wrap items-center gap-3">
      <div><p className={label+' text-indigo-700'}>Placement preparation</p><h1 className="text-3xl font-bold mt-1">AI Preparation Coach</h1></div>
      {data && <button className={link} disabled={!!busy} onClick={reload}>Refresh evidence</button>}
    </header>
    {error && <p role="alert" className="bg-amber-50 p-4 rounded-xl text-amber-900">{error} <button className="underline" onClick={reload}>Reload saved progress</button></p>}
    <div role="status" className="text-sm font-medium text-indigo-800">{busy?busy+'…':notice}</div>
    {!data && !error && <p>Loading goals and assessment evidence…</p>}
    {data && <>
      {active && <Overview active={active} total={data.completed.length} today={data.today} />}
      {proposal && <section className={card+' border-2 border-indigo-400'}>
        <h2 className="font-bold text-xl">Proposed plan · version {proposal.version}</h2>
        <p>{proposal.config.company} {proposal.config.role} · {proposal.config.minutes} min/day · through {proposal.config.deadline}</p>
        <p>{proposal.config.goal}</p><p>{proposal.advice.guidance}</p>
        <p className="text-sm">Based on {proposal.total} eligible results. Accept to replace unfinished tasks. Your {data.completed.length} completed tasks stay in your history.</p>
        <details><summary className={link+' cursor-pointer'}>Preview proposed tasks</summary>
          <ol className="max-h-64 overflow-y-auto">{proposal.tasks.map(t=><li className="py-2 border-b" key={t.id}>{dateLabel(t.date)} · {t.minutes} min · {t.title}<p className="text-sm">{t.reason}</p></li>)}</ol>
        </details>
        <div className="flex flex-wrap gap-4"><button disabled={!!busy} className={primary} onClick={()=>decision('accept')}>Accept changes</button>
          <button className={link} disabled={!!busy} onClick={()=>decision('reject')}>Keep current plan</button></div>
      </section>}
      {changed && !proposal && !editing && <section className="bg-teal-50 border border-teal-200 rounded-2xl p-5 space-y-2">
        <h2 className="font-bold text-teal-950">New preparation evidence</h2>
        <p>{info.weak.length?'Revisit '+info.weak[0].label+' based on your latest results.':'Your skills or results changed. Rebalance your next practice sessions.'}</p>
        <button disabled={!!busy} className={link} onClick={()=>active.config.deadline<data.today?setEditing(true):generate(active.config)}>Adapt my plan</button>
      </section>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] items-start">
        <div className="space-y-5 min-w-0">
          {(!active || editing) && <Goals initial={draft || active?.config || data.defaults} active={active} busy={busy}
            cancel={()=>{setEditing(false);setDraft(null)}} submit={config=>{setDraft(config);generate(config)}}/>}
          {active && <>
            {!editing && <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold text-xl">Your strategy</h2>
                {!proposal && <button disabled={!!busy} className={link} onClick={()=>setEditing(true)}>Edit goals and regenerate</button>}</div>
              <p className="text-slate-700">{active.advice.guidance}</p>
              <p className="text-sm text-slate-600">AI guidance · {active.total} eligible results at generation · version {active.version}</p>
              <div className="flex flex-wrap gap-4 text-sm">
                <Link className={link} to="/interview-setup" state={{mode:'technical',role:active.config.role,topic:active.advice.interview.slice(0,200)}}>Technical interview</Link>
                <Link className={link} to="/interview-setup" state={{mode:'hr',role:active.config.role}}>HR interview</Link>
                {active.guide && <Link className={link} to="/interview-setup" state={{company:active.guide.company,role:active.guide.role}}>Company interview</Link>}
                <Link className={link} to="/full-mock">Full mock</Link>
              </div>
            </section>}
            <Timeline key={active.version} active={active} today={data.today} disabled={!!busy || !!proposal} act={taskAction}/>
            <details className={card}><summary className="cursor-pointer font-bold">Completed tasks ({data.completed.length})</summary>
              {data.completed.length===0 && <p>Mark a task complete to start your history.</p>}
              <ol className="max-h-72 overflow-auto">{data.completed.slice().reverse().map(t=><li className="border-t py-3" key={t.id}>
                {t.title} · {t.role} · v{t.version}<p className="text-xs text-slate-500">Completed {new Date(t.done).toLocaleDateString()} · {t.minutes} min planned</p></li>)}</ol>
            </details>
          </>}
        </div>
        <aside className="space-y-5 min-w-0">
          {active && <Chat messages={data.messages} busy={busy} send={question=>save('/coach/chat',{id:data.id,question},'Answer saved.','Thinking')}/>}
          <Evidence info={info}/>
          <section className={card+' text-sm'}><h2 className="font-bold text-lg">Study costs</h2>
            <p>Planning, coach chat and curated drills use no credits. AI coaching has daily request limits. Check the quote before starting a paid assessment.</p>
            {wallet?.enabled && <p>{wallet.available} available · {wallet.reserved} reserved</p>}
            <Link className={link} to="/premium">View wallet</Link>
          </section>
        </aside>
      </div>
    </>}
  </main></>
}

function Overview({active,total,today}){
  const {config,tasks}=active
  const current=tasks.filter(t=>t.date===today)
  return <section className="bg-slate-950 text-white rounded-3xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
    <div className="flex-1 min-w-48 space-y-2"><p className={label+' text-teal-300'}>{config.company || 'Personal goal'}</p>
      <h2 className="text-2xl font-bold">{config.role}</h2><p className="text-slate-200">{config.goal}</p>
      <p className="text-sm text-slate-300">{config.minutes} minutes a day · Target {config.deadline} · {total} {total===1?'task':'tasks'} completed across plans</p>
    </div>
    <div className="w-full sm:w-56 space-y-2"><p className="text-teal-200 text-3xl font-bold">{percent(tasks)}%</p>
      <progress aria-label="Current plan completion" className="w-full h-2 accent-teal-400" max={100} value={percent(tasks)}/>
      <p className="text-sm">{tasks.length-remaining(tasks)} / {tasks.length} in this plan · {remaining(current)} left today</p></div>
  </section>
}

function Goals({initial,active,busy,cancel,submit}){
  const start=localDay()
  const [form,setForm]=useState({...initial,minutes:initial.minutes||30,deadline:initial.deadline>=start?initial.deadline:day(start,27)})
  const input=key=>({className:field,value:form[key]||'',onChange:e=>setForm({...form,[key]:e.target.value})})
  return <form className={card} onSubmit={e=>{e.preventDefault();submit({...form,minutes:Number(form.minutes),zone})}}>
    <h2 className="font-bold text-xl">{active?'Update your goals':'Build your preparation plan'}</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Target role<input required maxLength={120} name="role" placeholder="Software engineer" {...input('role')}/></label>
      <label>Target company (optional)<input name="company" maxLength={120} {...input('company')}/></label>
      <label>Preparation deadline<input name="deadline" type="date" required min={start} max={day(start,365)} {...input('deadline')}/></label>
      <label>Minutes per day<input name="minutes" type="number" min="10" max="240" required {...input('minutes')}/></label>
    </div>
    <label className="block">What do you want to improve?<textarea name="goal" required maxLength={600} rows={3} placeholder="Explain trade-offs clearly and practise database questions." {...input('goal')}/></label>
    <p className="text-sm text-slate-600">OpenRouter receives your goal, profile skills, selected resume skills, review suggestions and summarized results. Omit personal details. You can review changes before replacing a plan.</p>
    <div className="flex items-center flex-wrap gap-3"><button className={primary} disabled={!!busy}>{busy==='Planning'?'Creating your schedule…':active?'Generate proposal':'Generate plan'}</button>
    {active && <button type="button" className={link} disabled={!!busy} onClick={cancel}>Cancel</button>}</div>
  </form>
}

function Timeline({active,today,disabled,act}){
  const {tasks,start,config}=active
  const weeks=Math.ceil(((Date.parse(config.deadline)-Date.parse(start))/86400000+1)/7)
  const [week,setWeek]=useState(Math.min(weeks-1,Math.max(0,Math.floor((Date.parse(today)-Date.parse(start))/604800000))))
  const first=day(start,week*7)
  const days=Array.from({length:7},(_,i)=>day(first,i)).filter(d=>d<=config.deadline)
  const visible=tasks.filter(t=>days.includes(t.date))
  return <section className={card}>
    <div className="flex flex-wrap gap-3 items-center justify-between">
      <h2 className="font-bold text-xl">Weekly schedule</h2>
      <select aria-label="Study week" className="bg-white border p-2 rounded-lg max-w-full" value={week} onChange={e=>setWeek(Number(e.target.value))}>
        {Array.from({length:weeks},(_,i)=><option key={i} value={i}>Week {i+1} · {dateLabel(day(start,i*7))}</option>)}
      </select>
    </div>
    <p className="text-sm text-slate-600">{visible.length-remaining(visible)} / {visible.length} tasks completed this week · {config.zone}</p>
    <div className="flex gap-1" aria-label="Daily completion">{days.map(d=>{
      const items=visible.filter(t=>t.date===d)
      return <a key={d} href={'#day-'+d} className={'flex-1 p-2 rounded-lg text-center text-xs font-bold '+(d===today?'ring-2 ring-indigo-600 ':'')+(remaining(items)?'bg-slate-100 text-slate-700':'bg-teal-100 text-teal-900')}>
        {d.slice(-2)}<span className="block h-1 bg-slate-200 rounded mt-2"><span className="block h-full rounded bg-teal-600" style={{width:percent(items)+'%'}}/></span>
      </a>
    })}</div>
    {days.map(d=><div id={'day-'+d} key={d} className="scroll-mt-20 space-y-3 pt-3">
      <h3 className="font-bold text-slate-700">{d===today?'Today · ':''}{dateLabel(d)}</h3>
      {!visible.some(t=>t.date===d) && <p className="text-sm text-slate-500">No tasks scheduled.</p>}
      {visible.filter(t=>t.date===d).map(t=><Task key={t.id} t={t} active={active} disabled={disabled} today={today} act={act}/>)}
    </div>)}
  </section>
}

function Task({t,active,disabled,today,act}){
  const [date,setDate]=useState('')
  const interview=t.kind==='interview'
  const state=interview?{role:active.config.role,mode:t.mode,topic:t.action.slice(0,200)}:{topic:t.topic,difficulty:t.difficulty}
  return <article className={'rounded-xl border p-4 space-y-2 '+(t.done?'bg-teal-50 border-teal-200':'border-slate-200')}>
    <div className="flex justify-between items-center flex-wrap gap-2"><h4 className="font-bold">{t.title}</h4>
      <span className="text-xs text-slate-600">{t.minutes} min</span></div>
    {t.done?<p className="text-teal-800 font-medium">Completed</p>:<>
      <p className="text-sm">{t.action}</p>
      <p className="text-sm text-slate-600">{t.reason}{' '}
        {t.reference && <Link className={link} to={'/feedback/'+t.reference}>View report</Link>}
        {t.guide && <Link className={link} to="/company-prep">Company Prep</Link>}
      </p>
      <div className="flex items-center gap-3 flex-wrap text-sm">
        {t.kind!=='review' && <Link className={link} to={interview?'/interview-setup':'/practice-zone'} state={state}>
          {interview?'Interview Studio':t.kind==='retest'?'Start reassessment':'Open practice'}</Link>}
        <button disabled={disabled} className="px-3 py-2 rounded-lg bg-indigo-50 text-indigo-800 font-semibold disabled:opacity-50" onClick={()=>act(t,'complete')}>Mark complete</button>
      </div>
      {!disabled && active.config.deadline>today && <details className="text-sm">
        <summary className="cursor-pointer text-slate-600">Reschedule</summary>
        <p className="my-2">If a day is full, this swaps two unfinished tasks of equal length.</p>
        <div className="flex flex-wrap gap-3"><input type="date" className="bg-white p-2 border rounded-xl max-w-full" aria-label={'Move '+t.title} min={today} max={active.config.deadline} value={date} onChange={e=>setDate(e.target.value)}/>
          <button className={link+' disabled:opacity-50'} disabled={!date || date===t.date} onClick={()=>act(t,'reschedule',date)}>Move task</button></div>
      </details>}
    </>}
  </article>
}

function Evidence({info}){
  return <>
    <section className={card}>
      <h2 className="font-bold text-xl">Skill evidence</h2>
      <p className="text-sm text-slate-600">{info.total} eligible assessments · Latest scores below 7 suggest review. Different assessment formats stay separate.</p>
      {!info.recent.length && <p>No scored evidence yet. <Link className={link} to="/practice-zone">Try a free drill</Link></p>}
      {info.recent.slice(0,6).map((item,i)=><div key={i} className="text-sm space-y-1 border-t pt-3">
        <div className="flex justify-between gap-3"><strong>{item.label}</strong><b className={item.weak?'text-amber-800':'text-teal-700'}>{item.latest.score}/10</b></div>
        <progress className={'w-full h-2 '+(item.weak?'accent-amber-500':'accent-teal-600')} value={item.latest.score} max="10" aria-label={item.label}/>
        <p className="text-slate-600">{item.mode} · {item.difficulty} · {item.role} · {item.count} results</p>
        <p>Average {item.average} {item.change!=null && ' · '+(item.change>0?'+':'')+item.change+' vs earlier average'}</p>
        <div className="flex flex-wrap gap-3">
          <Link className={link} to={'/feedback/'+item.latest.id}>Evidence</Link>
          {item.focus?<Link className={link} to="/practice-zone" state={{topic:item.focus,difficulty:item.difficulty}}>Reassess {item.focus}</Link>:
            <Link className={link} to="/interview-setup" state={{mode:item.mode==='hr'?'hr':'technical',role:item.role,topic:item.label}}>Practise again</Link>}
        </div>
      </div>)}
    </section>
    <section className={card+' text-sm'}>
      <h2 className="font-bold text-lg">Skills and resume</h2>
      <p>{info.skills.length?info.skills.join(', '):'Add your strongest skills in your profile.'}</p>
      <p>{info.resumeRevision?'Selected resume · revision '+info.resumeRevision:'No resume selected. A plan can use your goals and results alone.'}</p>
      {info.resumeSkills && <p>{info.resumeSkills}</p>}
      {info.review?.length>0 && <div><strong>From your resume review</strong>
        {info.review.map((s,i)=><p key={i} className="mt-1">{s}</p>)}</div>}
      {!!info.matches.length && <p>Practice topics in your skills · {info.matches.join(', ')}</p>}
      <div className="flex flex-wrap gap-3"><Link className={link} to="/resumes">Resume Studio</Link><Link className={link} to="/profile">Profile</Link></div>
    </section>
  </>
}

function Chat({messages,busy,send}){
  const [question,setQuestion]=useState('')
  return <section className={card}>
    <h2 className="text-xl font-bold">Ask your coach</h2>
    <form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(await send(question))setQuestion('')}}>
      <label className="block text-sm">Placement question
        <textarea className={field} required maxLength={600} rows={3} placeholder="How should I review my last interview?" value={question} onChange={e=>setQuestion(e.target.value)}/>
      </label>
      <button className={primary} disabled={!!busy || !question.trim()}>Ask coach</button>
    </form>
    <div aria-live="polite" className="max-h-96 overflow-y-auto space-y-3">
      {messages.slice().reverse().map((m,i)=><div key={i} className="text-sm space-y-2">
        <p className="font-semibold">{m.question}</p>
        <p className="bg-indigo-50 rounded-xl p-3 whitespace-pre-wrap">{m.answer}</p></div>)}
    </div>
  </section>
}
