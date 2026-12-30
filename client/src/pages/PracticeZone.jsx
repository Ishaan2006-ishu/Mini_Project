import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import PracticeActions from '../components/PracticeActions'
import PracticeLibrary from '../components/PracticeLibrary'
import useQuote from '../components/useQuote'
import { companyAPI, sessionAPI } from '../services/api'

const field = 'block mt-1 bg-white border border-gray-300 rounded-xl p-3 w-full text-gray-900'

export default function PracticeZone() {
  const preset = useLocation().state
  const [tab, setTab] = useState(preset?.company ? 'Custom test' : 'Question library')
  return <div className="min-h-screen bg-gray-50">
    <Navbar />
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <header className="flex flex-wrap justify-between items-center gap-2">
        <h1 className="text-2xl font-bold">Practice Zone</h1>
        <div className="flex flex-wrap gap-4 text-indigo-700 underline text-sm">
          <Link to="/practice-select">Role-based tests</Link>
          <Link to="/role-select">Interview MCQs</Link>
        </div>
      </header>
      <div className="flex flex-wrap gap-x-5 gap-y-2 border-b border-gray-200">
        {['Question library', 'Custom test', 'Bookmarks', 'Incorrect answers'].map(label =>
          <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}
            className={'pb-3 text-sm font-semibold border-b-2 ' + (tab === label ? 'text-indigo-700 border-current' : 'text-gray-500 border-transparent')}>
            {label}
          </button>)}
      </div>
      {['Question library','Custom test'].includes(tab)
        ? <Setup preset={preset} library={tab === 'Question library'} customize={() => setTab('Custom test')} />
        : <div className="max-w-3xl mx-auto space-y-4"><Revision key={tab} saved={tab === 'Bookmarks'} /></div>}
    </main>
  </div>
}

function Setup({ preset, library, customize }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [companies, setCompanies] = useState([])
  const [catalogueError, setCatalogueError] = useState(false)
  const [target, setTarget] = useState(preset)
  const [topic, setTopic] = useState(preset?.topic || '')
  const [difficulty, setDifficulty] = useState(['medium','hard'].includes(preset?.difficulty) ? preset.difficulty : 'easy')
  const [source, setSource] = useState('curated')
  const [count, setCount] = useState(5)
  const [minutes, setMinutes] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const quote = useQuote('mcq')
  useEffect(() => {
    let live = true
    companyAPI.getCompanies().then(({ data }) => {
      if (live) { setCompanies(data.companies); setCatalogueError(false) }
    }).catch(() => { if (live) setCatalogueError(true) })
    sessionAPI.topics().then(res => {
      if (live) setData(res.data)
    }).catch(() => { if (live) setError('Could not load topics.') })
    return () => { live = false }
  }, [refresh])
  if (!data) return error ? <p role="alert">{error} <button className="underline"
    onClick={() => { setError(''); setRefresh(refresh + 1) }}>Retry</button></p> : <p role="status">Loading topics...</p>
  if (!data.topics.length) return <p>No topics available yet.</p>
  const roles = company => company?.roles.filter(r => r.guide && r.status !== 'unpublished') || []
  const options = roles(companies.find(c => c.name === target?.company))
  const guide = !library && options.find(r => r.title === target?.role)?.guide
  const available = guide ? data.topics.filter(t => guide.topics.includes(t.topic)) : data.topics
  function choose(company, role) {
    setTarget(company && role ? { company, role: role.title } : null)
    setTopic(role?.guide.topics[0] || '')
    setError('')
  }
  const missingGuide = target?.company && (!guide || !available.length)
  const selected = available.find(item => item.topic === topic) || available[0] || data.topics[0]
  const prompts = selected.prompts[difficulty]
  const curated = source === 'curated'
  const counts = curated ? prompts.map((_, i) => i + 1) : [2, 5, 10, 15, 20, 25, 30]
  function changeTopic(value) {
    setTopic(value)
    setError('')
  }
  const size = curated ? Math.min(count, prompts.length) : count
  async function start(selection) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const config = selection ? { type: 'practice', source: 'curated', topic: selected.topic,
        difficulty, selection, count: selection.length, role: selected.category, untimed: true } :
        { type: 'practice', source, topic: selected.topic, difficulty, count: size,
        company: target?.company || null, role: target?.role || selected.category,
        untimed: minutes === 0, durationMinutes: minutes || undefined }
      const { data } = await sessionAPI.startSession({ ...config, ...quote.request(config) })
      navigate('/session/' + data.session.id)
    } catch (err) {
      if (err.response?.data?.generationFailed === true) quote.refresh(true)
      setError(err.response?.data?.message || 'Could not start this assessment. Try again.')
    } finally { setBusy(false) }
  }
  if (library) return <PracticeLibrary data={data} selected={selected}
    difficulty={difficulty} busy={busy} error={error} start={start}
    changeTopic={value => { setTarget(null); changeTopic(value) }}
    changeLevel={value => { setError(''); setDifficulty(value) }}
    customize={() => {
      setTarget(null); setSource('curated'); setCount(5); setMinutes(0)
      changeTopic(selected.topic); customize()
    }}/>
  return <div className="max-w-3xl mx-auto space-y-5">
    <section className="rounded-2xl bg-indigo-700 text-white flex items-center justify-between flex-wrap gap-4 p-5">
      <div><p className="text-sm text-indigo-100">Daily task / UTC {data.done && '/ Completed'}</p>
        <h2 className="text-lg font-semibold">{data.daily}</h2>
        <p className="text-sm">Complete a curated set on this topic.</p>
      </div>
      <button className="bg-white text-indigo-800 px-4 py-2 rounded-xl font-semibold" onClick={() => {
        setTarget(null); changeTopic(data.daily); setSource('curated'); setCount(5)
      }}>Choose daily task</button>
    </section>
    <section className="card space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 text-sm font-medium">
        <label>Company focus
          <select className={field} disabled={busy} value={target?.company || ''} onChange={e => {
            const company = companies.find(c => c.name === e.target.value)
            choose(company?.name, roles(company)[0])
          }}>
            <option value="">General practice</option>
            {companies.filter(c => roles(c).length).map(c => <option key={c.name}>{c.name}</option>)}
          </select>
        </label>
        {target?.company && <label>Practice role
          <select className={field} disabled={busy} value={target.role} onChange={e => choose(target.company, options.find(r => r.title === e.target.value))}>
            {options.map(r => <option key={r.title}>{r.title}</option>)}
          </select>
        </label>}
      </div>
      {catalogueError && <p role="alert">Company list unavailable. <button onClick={() => setRefresh(refresh + 1)}>Retry</button></p>}
      <p className="text-sm text-gray-600">{curated ? 'Free general questions from the MockMate bank' :
        target?.company ? 'AI-generated company-style practice · simulated questions' : 'AI-generated general practice'}</p>
      {target?.company && <p className="text-indigo-800">{target.company} / {target.role} / Simulated practice
        <button className="ml-3 underline" onClick={() => setTarget(null)}>Clear target</button>
      </p>}
      <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-4 text-sm font-medium">
        <label className="sm:col-span-2">Topic
          <select className={field} value={selected.topic} onChange={e => changeTopic(e.target.value)}>
            {[...new Set(available.map(t => t.category))].map(category =>
              <optgroup key={category} label={category}>
                {available.filter(t => t.category === category).map(t => <option key={t.topic}>{t.topic}</option>)}
              </optgroup>)}
          </select>
        </label>
        <label>Question source
          <select className={field} value={source} onChange={e => {
            setSource(e.target.value); setCount(5)
          }}>
            <option value="curated">Free question library</option>
            <option value="ai">AI-generated</option>
          </select>
        </label>
        <label>Difficulty
          <select className={field} value={difficulty} onChange={e => setDifficulty(e.target.value)}>
            {['easy', 'medium', 'hard'].map(d => <option key={d}>{d}</option>)}
          </select>
        </label>
        <label>Questions
          <select className={field} value={size} onChange={e => setCount(Number(e.target.value))}>
            {counts.map(n => <option key={n}>{n}</option>)}
          </select>
        </label>
        <label>Time limit
          <select className={field} value={minutes} onChange={e => setMinutes(Number(e.target.value))}>
            <option value="0">Untimed</option>
            {[5, 10, 15, 20].map(n => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </label>
      </fieldset>
      {missingGuide && <p role="status">Waiting for a published topic. Clear the target to practise general questions.</p>}
      {curated ? <details className="rounded-xl bg-teal-50 p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-teal-900">Free preview / {prompts.length} questions available</summary>
        <ol className="list-decimal pl-6 mt-3 space-y-2">{prompts.map(p => <li key={p}>{p}</li>)}</ol>
      </details> : <p className="text-sm">{quote.message} <button className="underline" onClick={quote.refresh}>Refresh cost</button>
        {!minutes && <span className="block">Any reserved credits remain on hold until you submit.</span>}
      </p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button className="btn-primary w-full" disabled={busy || missingGuide || (!curated && !quote.ready) || !counts.includes(size)} onClick={() => start()}>
        {busy ? 'Preparing assessment...' : curated ? 'Start free practice' : 'Start AI practice'}
      </button>
    </section>
  </div>
}

function Revision({ saved }) {
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [data, setData] = useState(null)
  useEffect(() => {
    let live = true
    sessionAPI.revision(saved, page).then(res => { if (live) setData(res.data) })
      .catch(() => { if (live) setData(false) })
    return () => { live = false }
  }, [saved, page, refresh])
  if (data === null) return <p role="status">Loading revision...</p>
  if (!data) return <p role="alert">Could not open revision. <button className="underline"
    onClick={() => { setData(null); setRefresh(refresh + 1) }}>Retry</button></p>
  return <>
    {!data.questions.length && <p>No {saved ? 'bookmarks' : 'incorrect answers'} here yet. Review a completed test to get started.</p>}
    {data.questions.map(q => <article className="card space-y-3 break-words" key={q.sessionId + q.questionId}>
      <Link className="text-indigo-700 underline" to={'/feedback/' + q.sessionId}>{q.topic} / Original report</Link>
      <h2 className="font-semibold">{q.questionText}</h2>
      {q.options.map(option => <p key={option}>{option}</p>)}
      <details><summary className="cursor-pointer">Review answer and explanation</summary>
        <p className="my-2">Your choice {q.userAnswer || 'Skipped'} / Correct choice {q.correctAnswer}</p>
        <p>{q.explanation}</p>
      </details>
      <PracticeActions sessionId={q.sessionId} question={q} onRemove={() => { if (saved) setRefresh(n => n + 1) }} />
    </article>)}
    <nav className="flex items-center justify-between">
      <button className="btn-primary" disabled={page === 1} onClick={() => { setData(null); setPage(page - 1) }}>Previous</button>
      Page {page}
      <button className="btn-primary" disabled={!data.hasMore} onClick={() => { setData(null); setPage(page + 1) }}>Next</button>
    </nav>
  </>
}
