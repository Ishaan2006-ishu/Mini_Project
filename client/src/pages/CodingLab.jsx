import { lazy, Suspense, useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import Navbar from '../components/Navbar'
import { labAPI } from '../services/api'

const languages = { python: 'Python', java: 'Java', cpp: 'C++', javascript: 'JavaScript' }
function editor(name, load) {
  return lazy(async()=>{
    const [{default: CodeMirror}, module] = await Promise.all([import('@uiw/react-codemirror'), load()])
    const extensions = [module[name]()]
    return { default: function Editor(props) { return <CodeMirror extensions={extensions} {...props}/> } }
  })
}
const editors = {
  python: editor('python',()=>import('@codemirror/lang-python')),
  java: editor('java',()=>import('@codemirror/lang-java')),
  cpp: editor('cpp',()=>import('@codemirror/lang-cpp')),
  javascript: editor('javascript',()=>import('@codemirror/lang-javascript')),
}
const field = 'border border-slate-300 rounded-lg bg-white px-3 py-2 text-sm min-w-0'
const message = e => e.response?.data?.message || 'Connection interrupted. Check saved attempts before retrying.'

export default function CodingLab() {
  const [params] = useSearchParams()
  return <><Navbar /><main className="max-w-7xl mx-auto px-4 py-7"><Workspace key={params.toString()} params={params} /></main></>
}
function Workspace({params}) {
  const navigate = useNavigate()
  const [catalogue,setCatalogue] = useState()
  const [history,setHistory] = useState()
  const [query,setQuery] = useState('')
  const [topic,setTopic] = useState('')
  const [difficulty,setDifficulty] = useState('')
  const [language,setLanguage] = useState('python')
  const [drafts,setDrafts] = useState({})
  const [custom,setCustom] = useState(false)
  const [input,setInput] = useState('')
  const [attempt,setAttempt] = useState()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [approach,setApproach] = useState('')
  const [mock,setMock] = useState()
  const [clock,setClock] = useState(0)
  const pending = useRef()
  const page = Number(params.get('page') || 0)
  const saved = params.get('run')
  const mockId = params.get('mock')
  const { user } = useAuth()
  const draftKey=mockId && user?.id ? ['coding',user.id,mockId,saved || 'new'].join('/') : null
  const selected = attempt?.problem || params.get('problem')
  const problem = catalogue?.problems.find(p=>p.id===selected)
  const Editor = editors[language]
  const source = drafts[language] ?? catalogue?.starters[language] ?? ''
  useEffect(()=>{
    let live=true
    Promise.all([labAPI.read('problems'), saved ? labAPI.read('runs/'+saved) : labAPI.read('runs?page='+page),
      mockId ? labAPI.read('mocks/'+mockId) : null]).then(([data,row,parent])=>{
      if (!live) return
      setCatalogue(data)
      if (parent) {
        setMock(parent)
        setClock(Date.parse(parent.serverNow))
      }
      if (saved) {
        setAttempt(row); setDrafts({[row.language]:row.source}); setLanguage(row.language)
        if (typeof row.input==='string') { setInput(row.input); setCustom(true) }
      } else setHistory(row)
      if (draftKey && parent.active?.stage==='coding') {
        try {
          const draft=JSON.parse(sessionStorage.getItem(draftKey))
          if (draft && draft.expires>Date.parse(parent.serverNow) && Object.hasOwn(editors,draft.language)) {
            setLanguage(draft.language)
            setDrafts(draft.drafts)
            setCustom(draft.custom)
            setInput(draft.input)
          }
        } catch { /* Tab storage is optional. Saved attempts remain available. */ }
      }
    }).catch(e=>{if(live)setError(message(e))})
    return ()=>{live=false}
  },[mockId,page,saved,draftKey])
  useEffect(()=>{
    if (!draftKey || !mock || mock.active?.stage!=='coding') return
    const expires=Date.parse(mock.active.deadline)
    try {
      sessionStorage.setItem(draftKey,JSON.stringify({language,drafts,custom,input,expires}))
    } catch { /* Private browsing can disable storage. */ }
  },[draftKey,mock,language,drafts,custom,input])
  useEffect(()=>{
    if (!mock) return
    const started=performance.now()
    const timer=setInterval(()=>setClock(Date.parse(mock.serverNow)+performance.now()-started),1000)
    return ()=>clearInterval(timer)
  },[mock])
  useEffect(()=>{
    if (attempt?.status!=='Running') return
    let live=true
    const timer=setTimeout(()=>labAPI.read('runs/'+attempt._id).then(data=>{if(live)setAttempt(data)})
      .catch(e=>{if(live)setError(message(e))}),1200)
    return ()=>{live=false;clearTimeout(timer)}
  },[attempt])
  async function run(kind) {
    setBusy(true);setError('')
    try {
      const body={problem:problem.id,language,source,kind,mock:mockId || undefined,input:custom && kind==='run'?input:undefined}
      const signature=JSON.stringify(body)
      if (pending.current?.signature!==signature) pending.current={signature,requestKey:crypto.randomUUID()}
      const data=await labAPI.send('runs',{...body,requestKey:pending.current.requestKey})
      pending.current=null
      if (draftKey) { try { sessionStorage.removeItem(draftKey) } catch { /* Storage unavailable */ } }
      navigate('/coding?run='+data._id+(mockId?'&mock='+mockId:''))
    } catch(e){setError(message(e))} finally{setBusy(false)}
  }
  async function review() {
    setBusy(true); setError('')
    try {
      const coaching=await labAPI.send('runs/'+attempt._id+'/review',{approach})
      setAttempt({...attempt,coaching})
    } catch(e){setError(message(e))} finally{setBusy(false)}
  }
  const warning=error && <p className="my-4 rounded-xl bg-amber-50 p-4 text-amber-900" role="alert">{error} <button className="underline" onClick={()=>location.reload()}>Reload</button></p>
  if (!catalogue) return warning || <p role="status">Loading workspace…</p>
  if (!problem && (saved || selected)) return <Link to="/coding">Problem unavailable. Return to Coding Lab</Link>
  if (!problem) {
    const rows=catalogue.problems.filter(p=>(!topic || p.topic===topic) && (!difficulty || p.difficulty===difficulty) &&
      (p.title+' '+p.topic).toLowerCase().includes(query.trim().toLowerCase()))
    const solved=history.stats.filter(s=>s.accepted).length
    const total=history.stats.reduce((n,s)=>n+s.attempts,0)
    const accepted=history.stats.reduce((n,s)=>n+s.accepted,0)
    return <div className="space-y-6">
      <header className="rounded-3xl bg-slate-950 text-white p-7">
        <h1 className="font-bold text-3xl">Coding Lab</h1>
        <p className="text-slate-300 mt-2">Solve a problem, test an idea and review your submissions.</p>
        <div className="flex gap-6 flex-wrap mt-6 text-teal-200 font-semibold">
          <span>{solved} / {catalogue.problems.length} solved</span><span>{total} graded submissions</span>
          <span>{total?Math.round(100*accepted/total)+'% accepted':'No acceptance rate yet'}</span>
        </div>
      </header>
      <div className="grid sm:grid-cols-3 gap-3">
        <input aria-label="Search problems" placeholder="Search problems" className={field} value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Topic" className={field} value={topic} onChange={e=>setTopic(e.target.value)}><option value="">All topics</option>
          {[...new Set(catalogue.problems.map(p=>p.topic))].map(t=><option key={t}>{t}</option>)}</select>
        <select aria-label="Difficulty" className={field} value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option value="">All difficulties</option>
          {['easy','medium','hard'].map(d=><option key={d}>{d}</option>)}</select>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5"><h2 className="font-bold text-lg">Problems</h2>
          {!rows.length && <p>No matching problems. Try another topic.</p>}
          {rows.map(p=>{
            const stat=history.stats.find(s=>s._id===p.id)
            return <Link key={p.id} className="block border-b py-4 hover:text-indigo-700" to={'/coding?problem='+p.id}>
              <strong>{p.title}</strong><p className="text-sm text-slate-600">{p.topic} · {p.difficulty} · {stat?stat.accepted+' of '+stat.attempts+' accepted':'Unattempted'}</p></Link>
          })}
        </section>
        <section className="card p-5"><h2 className="font-bold text-lg">Run and submission history</h2>
          {!history.runs.length && <p className="mt-4 text-slate-600">Your saved code and results will appear here.</p>}
          {history.runs.map(r=><Link key={r._id} className="block border-b py-3" to={'/coding?run='+r._id+(r.mock?'&mock='+r.mock:'')}>
            <strong>{r.problem} · {r.kind==='run' && r.status==='Accepted'?'Executed':r.status}</strong><p className="text-xs text-slate-600">{r.kind} · {languages[r.language]} · {new Date(r.createdAt).toLocaleString()}</p></Link>)}
          <div className="flex gap-4 text-indigo-700 mt-4">{page>0 && <Link to={'/coding?page='+(page-1)}>Previous</Link>}
            {history.more && <Link to={'/coding?page='+(page+1)}>Next</Link>}</div>
        </section>
      </div>
    </div>
  }
  const locked=busy || attempt?.status==='Running'
  const remaining=mock?.active?.stage==='coding'?Math.max(0,Math.ceil((Date.parse(mock.active.deadline)-clock)/1000)):0
  const result=attempt?.result
  const coaching=attempt?.coaching
  const recorded=mock?.active?.submission && attempt?.kind==='submit' && result?.total
  const customRun=attempt?.kind==='run' && typeof attempt.input==='string'
  return <div className="space-y-4">
    <div className="flex justify-between flex-wrap gap-3 text-indigo-700">
      <Link to="/coding">← Problems and history</Link>
      {(mockId || attempt?.mock) && <Link to={'/full-mock?id='+(mockId||attempt.mock)}>Return to Full Mock →</Link>}
    </div>
    {mock && <p className="bg-indigo-50 p-3 rounded-xl">{mock.company} {mock.role} · {remaining}s remaining · First graded submission counts. Run code to experiment. Drafts can recover in this tab.</p>}
    <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-5">
      <section className="card p-5 space-y-4">
        <p className="capitalize text-indigo-700 font-medium">{problem.topic} · {problem.difficulty}</p>
        <h1 className="text-2xl font-bold">{problem.title}</h1><p>{problem.description}</p>
        <h2 className="font-semibold">Constraints</h2><p>{problem.constraints}</p>
        {problem.examples.map(t=><div key={t.input} className="rounded-xl bg-slate-100 p-4"><b>Input</b><pre>{t.input}</pre><b>Output</b><pre>{t.output}</pre></div>)}
        <p className="text-sm text-slate-600">Read standard input and print only the result. Remote Judge0 execution · 2 CPU seconds · 250 MiB · 64 KiB file limit. Use synthetic code without credentials. Submissions include private tests.</p>
      </section>
      <section className="min-w-0 space-y-3">
        <div className="flex justify-between gap-2">
          <select className={field} aria-label="Language" value={language} disabled={locked} onChange={e=>setLanguage(e.target.value)}>
            {Object.entries(languages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
          <button className="text-indigo-700 text-sm" disabled={locked} onClick={()=>{if(confirm('Replace this draft with starter code?'))setDrafts({...drafts,[language]:catalogue.starters[language]})}}>Reset starter</button>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-700">
          <Suspense fallback={<p role="status" className="p-5">Loading editor…</p>}>
            <Editor theme="dark" height="330px" value={source} editable={!locked}
              onChange={value=>setDrafts(old=>({...old,[language]:value}))}/>
          </Suspense>
        </div>
        <label className="block"><input type="checkbox" checked={custom} onChange={e=>setCustom(e.target.checked)}/> Custom input for Run Code</label>
        {custom && <textarea className={field+' w-full font-mono'} aria-label="Custom input" rows={3} value={input} onChange={e=>setInput(e.target.value)}/>}
        <div className="flex gap-3">
          {['run','submit'].map(k=><button key={k} disabled={locked || !source.trim() || (mock && !remaining) || !!(recorded && k==='submit')} className={(k==='run'?'btn-secondary':'btn-primary')+' disabled:opacity-50'}
            onClick={()=>run(k)}>{k==='run'?'Run Code':'Submit Code'}</button>)}
        </div>
      </section>
    </div>
    {warning}
    {recorded>0 && <Link className="btn-primary inline-flex" to={'/full-mock?id='+mockId}>Continue Full Mock</Link>}
    {mock && !remaining && !recorded && <p role="status">Time has expired. Return to Full Mock to record any pending result or finish with a partial report.</p>}
    {attempt && <section className="card p-5 space-y-3" aria-live="polite">
      <h2 className="text-xl font-bold">Saved {attempt.kind} · {customRun && attempt.status==='Accepted'?'Executed (ungraded)':attempt.status}</h2>
      {attempt.status==='Judge unavailable' && <p>Execution service unavailable. No grade recorded. Check the judge connection and retry.</p>}
      {attempt.source!==source && <p>Results belong to your earlier code.</p>}
      {result?.visible?.map((r,i)=><div key={i}><p>{customRun && r.status==='Accepted'?'Executed':r.status} · {r.seconds??'—'} s · {r.memoryKB??'—'} KB</p>
        <pre className="bg-slate-100 p-3 max-h-56 whitespace-pre-wrap break-all overflow-auto">{[r.output,r.diagnostic].filter(Boolean).join('\n') || '(no output)'}</pre></div>)}
      {!!result?.hiddenTotal && <p>Hidden checks passed · {result.hiddenPassed}/{result.hiddenTotal}</p>}
      {coaching ? <div className="space-y-2"><h3 className="font-bold">AI coaching</h3>{Object.entries(coaching).map(([k,v])=><p key={k}><b className="capitalize">{k}</b> · {v}</p>)}</div> :
        attempt.kind==='submit' && result?.total>0 && <div className="space-y-2">
          <label>How does your approach work? Discuss time and space complexity.
            <textarea maxLength={1500} className={field+' w-full'} value={approach} onChange={e=>setApproach(e.target.value)}/></label>
          <button className="btn-secondary" disabled={busy || !approach.trim()} onClick={review}>Send saved code and explanation for AI review</button>
        </div>}
    </section>}
  </div>
}
