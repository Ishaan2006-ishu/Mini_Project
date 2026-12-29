import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/useAuth'
import api from '../services/api'

const limit = 12000
const suggestions = [
  ['Explain a topic', 'Explain deadlock with a simple example. Then check my understanding.'],
  ['Quiz me', 'Quiz me on something I need to practise. Ask one question at a time.'],
  ['Review my progress', 'What have I improved at, and what should I focus on next?'],
]

async function readAttachment(file) {
  if (/\.(txt|md)$/i.test(file.name)) {
    if (file.size > 120000) throw Error('Paste a shorter excerpt instead.')
    return file.text()
  }
  if (!/\.(pdf|docx)$/i.test(file.name)) throw Error('Choose a PDF, DOCX, TXT or Markdown file.')
  if (file.size > 10 * 1024 * 1024) throw Error('Choose a document up to 10 MB.')
  const { data } = await api.post('/coach/chat', file, { timeout: 60000, headers: {
    'Content-Type': /\.pdf$/i.test(file.name) ? 'application/pdf' :
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'X-Resume-Name': encodeURIComponent(file.name),
  } })
  return data.text
}

export default function Mentor({ data, busy, send }) {
  const { user } = useAuth()
  const { messages, info } = data
  const [question, setQuestion] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const input = useRef(null)
  const picker = useRef(null)
  const latest = useRef(null)
  const pending = busy === 'Thinking'
  const locked = !!busy || reading
  const name = user?.name?.trim().split(/\s+/)[0]
  const started = messages.length > 0 || pending

  useEffect(() => {
    if (latest.current) latest.current.parentElement.scrollTop = latest.current.offsetTop
  }, [messages, pending])

  async function attach(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || locked) return
    setReading(true)
    setError('')
    try {
      const text = (await readAttachment(file)).trim()
      if (!text || text.includes('\0')) throw Error('No readable text. Paste an excerpt instead.')
      const combined = [question, text].filter(Boolean).join('\n\n')
      if (combined.length > limit) throw Error('This exceeds 12,000 characters. Paste a shorter excerpt instead.')
      setQuestion(combined)
    } catch (e) {
      setError(e.response?.data?.message || e.message || 'Could not read this file. Paste the text instead.')
    } finally {
      setReading(false)
      input.current?.focus()
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (locked || !question.trim() || question.length > limit) return
    setError('')
    setConfirm(false)
    if (await send({ question })) setQuestion('')
    input.current?.focus()
  }

  async function clear() {
    if (await send({ action: 'clear' })) {
      setQuestion('')
      setConfirm(false)
      setError('')
    }
  }

  return <section aria-label="Personal mentor" className="mx-auto max-w-3xl flex flex-col min-h-[65dvh]">
    {confirm && <div className="bg-gray-100 p-4 rounded-xl mb-3 text-sm">
      Delete this conversation and its saved context? Your study plan and results will stay.
      <div className="flex gap-4 mt-2">
        <button disabled={locked} onClick={clear} className="text-red-600 font-bold">Delete chat</button>
        <button disabled={locked} onClick={() => setConfirm(false)}>Cancel</button>
      </div>
    </div>}
    {!started ? <div className="text-center mt-auto pb-7 pt-8 sm:pt-16">
      <img src="/mockmate-mark.svg" width="52" height="52" alt="" className="mx-auto mb-5"/>
      <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
        {name ? 'Hi, ' + name + '.' : 'Hi there.'} What shall we learn?
      </h2>
      <p className="mt-3 text-sm sm:text-base text-gray-500">Ask a question, pick up a lesson or talk through your next step.</p>
    </div> : <>
      <div className="flex justify-between items-center mb-2 pb-3 border-b border-gray-200">
        <h2 className="text-sm font-semibold">Personal mentor</h2>
        <button disabled={locked} className="text-xs text-gray-500 hover:underline" onClick={() => setConfirm(!confirm)}>Clear chat</button>
      </div>
      <div role="log" aria-label="Conversation" className="relative h-[48dvh] overflow-y-auto py-3 pr-2 space-y-7">
        {[...messages, ...(pending ? [{ question }] : [])].map((turn, index) =>
          <article key={turn.createdAt || index} ref={index === messages.length - (pending ? 0 : 1) ? latest : null}>
            <div className="ml-auto w-fit max-w-[90%] bg-gray-100 rounded-2xl rounded-br-sm px-4 py-3 whitespace-pre-wrap text-sm">
              {turn.question.length > 650 ? <details><summary className="cursor-pointer">{turn.question.slice(0,120)}…</summary>{turn.question}</details> : turn.question}
            </div>
            <div className="mt-5 flex gap-3">
              <img src="/mockmate-mark.svg" width="24" height="24" className="self-start shrink-0" alt="Mentor"/>
              <p className="whitespace-pre-wrap text-[15px] leading-7 min-w-0">{turn.answer || 'Thinking…'}</p>
            </div>
          </article>)}
      </div>
    </>}
    <form onSubmit={submit} className="card mt-3 !p-3 sm:!p-4 focus-within:ring-1 focus-within:ring-[var(--mm-copper)]">
      <textarea ref={input} value={pending ? '' : question} readOnly={locked}
        onChange={e => { setQuestion(e.target.value); setError('') }}
        rows={question.length > 350 && !pending ? 6 : 2} aria-label="Ask your mentor"
        placeholder="Ask your mentor anything…"
        className="block w-full bg-transparent resize-y focus:outline-none p-1 max-h-[28dvh] text-base"
        onKeyDown={e => {
          if (e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            e.currentTarget.form.requestSubmit()
          }
        }}/>
      <div className="flex items-center gap-2 mt-2">
        <input ref={picker} type="file" hidden accept=".txt,.md,.pdf,.docx" onChange={attach}/>
        <button type="button" aria-label="Attach document" title="Insert text from PDF, DOCX, TXT or Markdown" disabled={locked}
          onClick={() => picker.current.click()} className="rounded-full hover:bg-gray-100 p-2 text-gray-500">
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M21 11 11 21a6 6 0 0 1-8-9L13 2a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l9-9"/>
          </svg>
        </button>
        <span className="text-xs text-gray-500">{reading ? 'Reading document…' : question.length > 350 && !pending ? question.length+' / 12000' : 'Personal mentor'}</span>
        <button aria-label="Send" className="btn-primary !rounded-full !p-0 !w-10 h-10 ml-auto shrink-0" disabled={locked || !question.trim() || question.length > limit}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>
        </button>
      </div>
    </form>
    {(error || question.length > limit) && <p role="alert" className="mt-2 text-sm text-red-600">{error || 'Shorten your message to 12,000 characters.'}</p>}
    {!started && <div className="flex flex-wrap justify-center gap-2 mt-5">
      {suggestions.map(([title, text]) => <button key={title} disabled={locked || !!question.trim()}
        className="rounded-full border border-gray-200 hover:bg-gray-100 px-4 py-2 text-sm text-gray-600 disabled:opacity-50"
        onClick={() => { setQuestion(text); input.current.focus() }}>{title}</button>)}
    </div>}
    <details className="text-xs leading-5 text-gray-500 mt-5 mb-auto text-center">
      <summary className="cursor-pointer">How your mentor uses your data</summary>
      <p className="mt-2">Replies use your profile{info.resumeRevision ? ', selected resume highlights' : ''}{info.total ? ' and scored results' : ''}. The last 12 exchanges are saved and excerpts from up to four inform replies. PDF and DOCX files are scanned on the server. Review the text before sending. No credits used. Daily limits apply.</p>
    </details>
  </section>
}
