import {useEffect, useState} from 'react'
import {Link, useSearchParams, useNavigate} from 'react-router-dom'
import Navbar from '../components/Navbar'
import useQuote from '../components/useQuote'
import {labAPI, companyAPI, resumeAPI} from '../services/api'

const stages = {
  aptitude: 'Aptitude MCQs', concepts:'Technical MCQs', coding:'Coding assessment',
  technical:'Technical interview', hr:'HR interview',
}
const time = {aptitude:5, concepts:5, coding:20, technical:10, hr:10}
const field='w-full mt-1 p-3 rounded-xl border bg-white text-sm'
const errorMessage=e=>e.response?.data?.message || 'Request interrupted. Reload saved progress before retrying.'
function path(row,stage,id) {
  if (stage==='coding') {
    const saved=row.active.submission || row.active.lastRun
    return '/coding?'+(saved?'run='+saved:'problem='+row.problem)+'&mock='+row._id
  }
  return (['technical','hr'].includes(stage)?'/live-interview/':'/session/')+id
}

export default function FullMock() {
  const [params]=useSearchParams()
  const id=params.get('id')
  return <><Navbar/><main className="max-w-4xl mx-auto px-4 py-8 space-y-5">
    <h1 className="text-3xl font-bold">Full Mock Interview</h1>
    {id?<Progress key={id} id={id}/>:<Setup/>}
  </main></>
}
function Setup() {
  const quote=useQuote('full')
  const navigate=useNavigate()
  const [page,setPage]=useState(0)
  const [history,setHistory]=useState()
  const [options,setOptions]=useState()
  const [company,setCompany]=useState('')
  const [role,setRole]=useState('Software Engineer')
  const [problem,setProblem]=useState('net-change')
  const [difficulty,setDifficulty]=useState('easy')
  const [include,setInclude]=useState(false)
  const [jd,setJD]=useState('')
  const [selected,setSelected]=useState(Object.keys(stages))
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    let live=true
    Promise.all([labAPI.read('problems'),companyAPI.getCompanies(),resumeAPI.list()]).then(async ([catalogue,companies,library])=>{
      const resume=library.data.selected && (await resumeAPI.get(library.data.selected)).data.resume
      if(live)setOptions({problems:catalogue.problems,companies:companies.data.companies,resume})
    }).catch(e=>{if(live)setError(errorMessage(e))})
    return ()=>{live=false}
  },[])
  useEffect(()=>{
    let live=true
    labAPI.read('mocks?page='+page).then(data=>{if(live)setHistory(data)}).catch(e=>{if(live)setError(errorMessage(e))})
    return ()=>{live=false}
  },[page])
  function move(stage,step) {
    const order=[...selected]
    const index=order.indexOf(stage)
    order.splice(index,1)
    order.splice(index+step,0,stage)
    setSelected(order)
  }
  async function start() {
    setBusy(true);setError('')
    const config={company,role,difficulty,problem,stages:selected,jobDescription:jd,
      ...(include && {resumeId:options.resume.id,resumeRevision:options.resume.revision})}
    try {
      const row=await labAPI.send('mocks',{...config,...quote.request(config)})
      navigate('/full-mock?id='+row._id)
    }catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  }
  return <>
    <p className="text-slate-600">Choose two or more rounds. Each timer starts when you begin that round. The mock closes after three hours.</p>
    {history?.rows.length>0 && <section className="card p-5 space-y-3"><h2 className="font-bold">Saved mocks</h2>
      {history.rows.map(r=><Link className="block border-t pt-3 text-indigo-700" key={r._id} to={'/full-mock?id='+r._id}>
        {r.role} · {r.company} {r.state} · {r.index}/{r.stages.length} · {new Date(r.createdAt).toLocaleString()}</Link>)}
      {page>0 && <button onClick={()=>setPage(page-1)}>Previous</button>}
      {history.more && <button className="ml-4" onClick={()=>setPage(page+1)}>Next</button>}
    </section>}
    {options?<section className="card p-5 space-y-4">
      <h2 className="text-xl font-bold">Design your mock</h2>
      <div className="grid sm:grid-cols-2 gap-4">
        <label>Company<select className={field} value={company} onChange={e=>{
          setCompany(e.target.value);setRole(options.companies.find(c=>c.name===e.target.value)?.roles.find(r=>r.status!=='unpublished')?.title || 'Software Engineer')
        }}><option value="">General</option>{options.companies.filter(c=>c.roles.some(r=>r.status!=='unpublished')).map(c=><option key={c.name}>{c.name}</option>)}</select></label>
        <label>Role{company?<select className={field} value={role} onChange={e=>setRole(e.target.value)}>
          {options.companies.find(c=>c.name===company).roles.filter(r=>r.status!=='unpublished').map(r=><option key={r.title}>{r.title}</option>)}
        </select>:<input className={field} value={role} maxLength={120} onChange={e=>setRole(e.target.value)}/>}</label>
      </div>
      <label className="block">Job description (optional)<textarea className={field} value={jd} maxLength={4000} onChange={e=>setJD(e.target.value)}/></label>
      {options.resume?.quality.readable?<label className="block"><input type="checkbox" checked={include} onChange={e=>setInclude(e.target.checked)}/> Include {options.resume.name}</label>:
        <Link className="text-indigo-700" to="/resumes">Select a resume in Resume Studio</Link>}
      <label className="block">MCQ and interview difficulty<select className={field} value={difficulty} onChange={e=>setDifficulty(e.target.value)}>
        {['easy','medium','hard'].map(d=><option key={d}>{d}</option>)}</select></label>
      <fieldset><legend className="font-semibold">Round order</legend>
        {[...selected,...Object.keys(stages).filter(s=>!selected.includes(s))].map((s,index)=>(
          <div key={s} className="flex items-center py-2 border-b gap-2">
            <label className="flex gap-2 flex-1 items-center">
              <input type="checkbox" checked={selected.includes(s)} onChange={e=>setSelected(e.target.checked?[...selected,s]:selected.filter(k=>k!==s))}/>
              {stages[s]}
            </label>
            <span className="text-slate-600 text-sm">{time[s]} min</span>
            {selected.includes(s) && <div className="flex">
              <button className="px-3 py-2 disabled:opacity-30" aria-label={'Move '+stages[s]+' earlier'} disabled={!index} onClick={()=>move(s,-1)}>↑</button>
              <button className="px-3 py-2 disabled:opacity-30" aria-label={'Move '+stages[s]+' later'} disabled={index===selected.length-1} onClick={()=>move(s,1)}>↓</button>
            </div>}
          </div>))}
      </fieldset>
      {selected.includes('coding') && <label className="block">Coding problem<select value={problem} className={field} onChange={e=>setProblem(e.target.value)}>
        {options.problems.map(p=><option key={p.id} value={p.id}>{p.title} · {p.difficulty}</option>)}</select></label>}
      <p className="text-sm text-slate-600">Coding uses a remote judge. Interview answers, selected resume and job context may go to the AI provider. Use synthetic data. Browser voice is optional.</p>
      <p>{quote.message} · One reservation for the entire mock. Each selected round needs a score for settlement. <button className="underline" onClick={quote.refresh}>Refresh cost</button></p>
      <button className="btn-primary w-full disabled:opacity-50" onClick={start} disabled={!role.trim()||busy||!quote.ready||selected.length<2}>{busy?'Saving…':'Create mock'}</button>
    </section>:!error && <p>Loading options…</p>}
    {error && <p role="alert">{error} <button onClick={()=>location.reload()}>Reload</button></p>}
  </>
}
function Progress({id}) {
  const [row,setRow]=useState()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const navigate=useNavigate()
  useEffect(()=>{
    let live=true
    labAPI.read('mocks/'+id).then(data=>{if(live)setRow(data)}).catch(e=>{if(live)setError(errorMessage(e))})
    return ()=>{live=false}
  },[id])
  async function act(action) {
    if (action==='finish' && !confirm('Close this mock and end any unfinished round?')) return
    setBusy(true);setError('')
    try {
      const next=await labAPI.send('mocks/'+id,{version:row.version,action})
      setRow(next)
      if(action==='begin' && next.active)navigate(path(next,next.active.stage,next.active.id))
    }catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  }
  const report=row?.report
  return <>
    <Link className="text-indigo-700" to="/full-mock">← Saved mocks</Link>
    {error && <p role="alert" className="bg-amber-50 p-4">{error} <button className="underline" onClick={()=>location.reload()}>Reload saved progress</button></p>}
    {!row && !error && <p>Loading saved progress…</p>}
    {row && <>
      <header className="bg-slate-950 text-white rounded-2xl p-6 space-y-2">
        <h2 className="text-xl font-bold">{row.company} {row.role}</h2>
        <p>{row.difficulty} · {row.usesResume?'Resume included · ':''}{row.usesJD?'Job brief included · ':''}{row.state}</p>
        <progress className="w-full accent-teal-400" max={row.stages.length} value={row.index} aria-label="Rounds recorded"/>
        <p>{row.index} / {row.stages.length} recorded {report?'':'· Closes '+new Date(row.expiresAt).toLocaleString()}</p>
      </header>
      <section className="card p-5 space-y-4">{row.stages.map((s,i)=>{
        const result=row.results[i]
        return <div key={s} className="border-b pb-4">
          <h3 className="font-semibold">{i+1}. {stages[s]} · {time[s]} min</h3>
          {row.active?.stage===s && <p className="mt-2 text-sm text-slate-600">{s==='coding'?'Submit code before the deadline. Your first graded submission counts. ':''}After finishing, record the round here to continue.</p>}
          {result?<><p>{result.score??'Unscored'}{result.score!=null?'/10':''} {result.partial?'· Partial':''} · {result.detail}</p>
            <Link className="underline text-indigo-700" to={s==='coding'?'/coding?run='+result.id:'/feedback/'+result.id}>Review evidence</Link></>:
            report?<p>Missing evidence</p>:i===row.index?<div className="flex flex-wrap gap-3 mt-3">
              {row.active?<><Link className="btn-secondary" to={path(row,s,row.active.id)}>Open round</Link>
                <button disabled={busy} className="btn-primary" onClick={()=>act('advance')}>Record completed round</button></>:
                <button disabled={busy} className="btn-primary" onClick={()=>act('begin')}>Begin round</button>}
            </div>:<p className="text-slate-500">Upcoming</p>}
        </div>
      })}</section>
      {report?<section className="card p-6 space-y-4"><h2 className="text-xl font-bold">{report.complete?'Final report · '+report.score+'/10':'Partial report · no combined score'}</h2>
        <p>Reservation · {report.billing}. Complete scores weight each round equally.</p>
        {['strengths','weaknesses','recommendations'].map(k=><div key={k}><h3 className="capitalize font-bold">{k}</h3>
          {report[k].length?report[k].map((v,i)=><p key={i}>{v}</p>):<p>No supporting evidence</p>}</div>)}</section>:
        <button disabled={busy} onClick={()=>act('finish')} className="text-rose-700 underline">End mock early</button>}
    </>}
  </>
}
