import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { interviewAPI, sessionAPI } from '../services/api'
import InterviewAnswer from '../components/InterviewAnswer'

export default function LiveInterview() {
  const { id } = useParams()
  return <Round key={id} id={id} />
}

function Round({ id }) {
  const navigate = useNavigate()
  const [session, setSession] = useState(null)
  const [now, setNow] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(false)
  const mounted = useRef(false)

  const accept = useCallback(({ data }) => {
    const saved = data.session
    if (saved.kind !== 'voice') throw Error('Unexpected session')
    if (saved.completedAt || saved.legacy) {
      navigate('/feedback/' + id, { replace: true })
      return
    }
    setSession({ ...saved, received: performance.now() })
    setNow(Date.parse(saved.serverNow))
  }, [id, navigate])

  useEffect(() => {
    let active = true
    mounted.current = true
    sessionAPI.getSession(id)
      .then(result => { if (active) accept(result) })
      .catch(() => { if (active) setError('Could not open this interview.') })
    return () => {
      active = false
      mounted.current = false
    }
  }, [accept, id])

  useEffect(() => {
    if (!session) return
    const clock = setInterval(() => {
      setNow(Date.parse(session.serverNow) + performance.now() - session.received)
    }, 1000)
    return () => clearInterval(clock)
  }, [session])

  async function run(operation) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError('')
    try {
      const result = await operation()
      if (mounted.current) accept(result)
    } catch (err) {
      if (mounted.current) setError(err.response?.data?.message || 'Request interrupted. Reload saved progress before retrying.')
    } finally {
      running.current = false
      if (mounted.current) setBusy(false)
    }
  }

  const last = session?.turns.at(-1)
  const confirmed = session?.turns.filter(turn => turn.answer) || []
  const state = session?.state
  const waiting = now < Date.parse(session?.busyUntil)
  const seconds = Math.max(0, Math.ceil((Date.parse(session?.deadlineAt) - now) / 1000))
  const active = state === 'active' && seconds > 0
  const canFinish = state === 'ready' || state === 'finalizing' ||
    (state === 'active' && (!seconds || confirmed.length > 0))
  const send = body => run(() => interviewAPI.respond(id, body))

  return (
    <main className="bg-gray-950 min-h-screen text-white px-4 py-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <Link className="text-indigo-300" to="/history">Back to history</Link>
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        {(error || waiting) && <button disabled={busy} className="btn-primary"
          onClick={() => run(() => sessionAPI.getSession(id))}>Reload saved progress</button>}
        {(!session && !error || busy || waiting) && <p role="status">Processing interview...</p>}
        {session && <>
          <h1 className="text-2xl font-bold">{session.role} · {session.level}</h1>
          <p>{confirmed.length} of {session.count} answers saved · {seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Time expired'}</p>
          {confirmed.length > 0 && <details>
            <summary className="cursor-pointer text-indigo-300">Saved transcript</summary>
            {confirmed.map(turn => <div className="py-3 break-words" key={turn.seq}>
              <strong>{turn.seq}. {turn.question}</strong>
              <p>{turn.answer}</p>
              <p className="text-indigo-200">{turn.quickFeedback}</p>
            </div>)}
          </details>}
          {active && last && <section className="rounded-2xl bg-gray-800 p-6 space-y-5">
            {confirmed.at(-1)?.quickFeedback && <p className="text-indigo-200">{confirmed.at(-1).quickFeedback}</p>}
            <h2 className="text-xl font-semibold break-words">{last.seq}. {last.question}</h2>
            <InterviewAnswer key={last.seq} turn={last} disabled={busy || Boolean(error)} onSend={send} />
          </section>}
          {state === 'failed' && <p>Opening question unavailable. <Link className="underline" to="/interview-setup">Start again</Link></p>}
          {!waiting && state === 'generating' && <button disabled={busy} className="btn-primary"
            onClick={() => run(() => interviewAPI.start({ role: session.role, level: session.level, requestKey: session.startKey }))}>Retry opening question</button>}
          {!waiting && state === 'evaluating' && <button disabled={busy} className="btn-primary"
            onClick={() => send({ seq: last.seq, answer: last.answer, answerMode: last.answerMode, requestKey: session.pendingKey })}>Retry saved answer</button>}
          {state === 'ready' && confirmed.length < session.count && <p>Only saved answers will be included in the partial report.</p>}
          {canFinish && !waiting && <button className="btn-primary" disabled={busy || Boolean(error)}
            onClick={() => run(() => interviewAPI.finish(id, { version: session.version }))}>
            {active ? 'End interview early and generate report' : state === 'finalizing' ? 'Retry report' : 'Finish and view report'}
          </button>}
        </>}
      </div>
    </main>
  )
}
