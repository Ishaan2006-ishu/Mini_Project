import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

const starters = [
  ['Prepare for a job', 'Match my resume and results to this JD. What should I practise first?', 'M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M12 11v3'],
  ['Teach me a topic', 'Teach me deadlock with a simple example, then check my understanding.', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14'],
  ['Review my progress', 'Where have I improved? Use my results to suggest one thing to work on.', 'M4 19V9 M12 19V4 M20 19v-7'],
  ['Quiz me', 'Quiz me on my syllabus or a weak area. Ask one question at a time.', 'M5 4h14v17H5z M9 9h6 M9 13h6 M9 17h3'],
]
const fields = [
  ['jd', 'Job description', 'Paste the role and requirements…', 6000],
  ['syllabus', 'Syllabus', 'Subjects, units and exam dates…', 2500],
  ['preferences', 'Goals & learning style', 'My goal is… Explain in Hinglish with examples.', 600],
]

export default function Mentor({ data, busy, send }) {
  const { messages, info, active, defaults } = data
  const [question, setQuestion] = useState('')
  const [draft, setDraft] = useState(null)
  const [confirm, setConfirm] = useState(false)
  const context = draft ?? data.mentor ?? {}
  const goal = active?.config || defaults
  const input = useRef(null)
  const job = useRef(null)
  const latest = useRef(null)
  useEffect(() => {
    if (latest.current) latest.current.parentElement.scrollTop = latest.current.offsetTop
  }, [messages])

  async function submit(event) {
    event.preventDefault()
    if (busy || !question.trim()) return
    if (await send({ question, mentor: context })) {
      setQuestion('')
      setDraft(null)
      setConfirm(false)
    }
  }

  async function clear() {
    if (await send({ action: 'clear' })) {
      setQuestion('')
      setDraft(null)
      setConfirm(false)
    }
  }

  return <div className="grid lg:grid-cols-[minmax(0,1fr)_19rem] items-start gap-5">
    <section className="card min-w-0 flex flex-col lg:min-h-[36rem] !shadow-none">
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-200">
        <div className="flex gap-3 items-center">
          <img src="/mockmate-mark.svg" width="32" height="32" alt=""/>
          <div><h2 className="font-bold">Personal mentor</h2>
            <p className="text-xs text-gray-500">No credits used · Daily limits apply</p>
          </div>
        </div>
        {!!messages.length && <button className="text-xs font-semibold text-gray-500 hover:underline"
          disabled={!!busy} onClick={() => setConfirm(!confirm)}>Clear chat</button>}
      </div>
      {confirm && <div className="bg-gray-100 p-4 rounded-xl mt-3 text-sm">
        Delete this conversation and its saved context? Your study plan and results will stay.
        <div className="flex gap-4 mt-2">
          <button disabled={!!busy} onClick={clear} className="text-red-600 font-bold">Delete chat</button>
          <button disabled={!!busy} onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      </div>}
      {!messages.length ? <div className="flex-1 flex flex-col justify-center py-8 sm:px-4">
        <h3 className="text-2xl sm:text-3xl font-bold">What would you like to learn?</h3>
        <p className="text-sm text-gray-500 mt-2 mb-6">Bring a question, work through a lesson or get ready for a specific role.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {starters.map(([title, text, path]) => <button key={title} disabled={!!busy}
            className="text-left border border-gray-200 hover:bg-gray-100 rounded-xl p-4 transition-colors"
            onClick={() => {
              setQuestion(text)
              if (text === starters[0][1] && !context.jd) job.current.focus()
              else input.current.focus()
            }}>
            <span className="flex items-center gap-2 font-semibold text-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" className="text-indigo-600 shrink-0"><path d={path}/></svg>
              {title}
            </span>
            <span className="block mt-2 text-xs leading-5 text-gray-500">{text}</span>
          </button>)}
        </div>
      </div> : <div role="log" aria-label="Conversation" className="relative flex-1 lg:basis-80 overflow-y-auto max-h-[55vh] py-4 pr-2 space-y-6">
        {messages.map((turn, index) => <article key={turn.createdAt || index} ref={index===messages.length-1 ? latest : null}>
          <p className="ml-auto w-fit max-w-[90%] bg-gray-100 rounded-2xl rounded-br-sm px-4 py-3 whitespace-pre-wrap text-sm">{turn.question}</p>
          <h3 className="text-xs font-bold text-indigo-700 mt-5 mb-2">Mentor</h3>
          <p className="whitespace-pre-wrap text-sm leading-7">{turn.answer}</p>
        </article>)}
      </div>}
      <form onSubmit={submit} className="rounded-2xl border border-gray-200 p-3 bg-gray-50 focus-within:ring-1 focus-within:ring-[var(--mm-copper)]">
        <textarea ref={input} value={question} disabled={!!busy} onChange={e => setQuestion(e.target.value)}
          rows={3} maxLength={2000} aria-label="Ask your mentor" placeholder="Ask a question in your own words…"
          className="w-full bg-transparent text-sm resize-y focus:outline-none p-1"
          onKeyDown={e => {
            if (e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.form.requestSubmit()
            }
          }}/>
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => job.current.focus()} className="text-xs font-semibold text-indigo-700 p-1">
            {context.jd?.trim() ? 'Review JD' : '+ Add JD'}
          </button>
          <button className="btn-primary w-auto !py-2" disabled={!!busy || !question.trim()}>
            {busy ? 'Thinking…' : 'Send'} <span aria-hidden="true">↑</span>
          </button>
        </div>
      </form>
      <p className="mt-3 text-xs leading-5 text-gray-500">The last 12 exchanges are saved. Your mentor uses the latest four, your context, selected resume highlights and scored results. Avoid sensitive details.</p>
    </section>

    <aside className="card space-y-4 min-w-0 !shadow-none">
      <div><h2 className="font-bold">Your context</h2>
        <p className="mt-1 text-xs leading-5 text-gray-500">Optional. Changes are saved with your next message.</p></div>
      {fields.map(([key, title, placeholder, limit]) => <label key={key} className="block text-sm font-medium">
        {title}
        <textarea ref={key==='jd' ? job : null} disabled={!!busy} className="input-field mt-1 font-normal resize-y !text-xs !leading-5"
          rows={key==='jd' ? 4 : 2} maxLength={limit} placeholder={placeholder} value={context[key] || ''}
          onChange={e => setDraft({ ...context, [key]: e.target.value })}/>
      </label>)}
      <div className="border-t border-gray-200 pt-4 space-y-2 text-sm">
        <h3 className="font-bold">From your profile</h3>
        {goal?.role && <p>{[goal.role,goal.company].filter(Boolean).join(' · ')}</p>}
        <Link className="block text-indigo-700 hover:underline" to="/resumes">{info.resumeRevision ? 'Selected resume · v'+info.resumeRevision : 'Select a resume →'}</Link>
        <Link className="block text-indigo-700 hover:underline" to={info.total ? '/dashboard' : '/practice-zone'}>
          {info.total ? info.total+' scored assessments →' : 'Take a first assessment →'}
        </Link>
      </div>
    </aside>
  </div>
}
