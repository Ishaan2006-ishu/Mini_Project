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
  const [muted, setMuted] = useState(false)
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

  // Poll only the existing owner read. A GET never starts another AI call.
  useEffect(() => {
    if (!session?.contractVersion || busy || error) return
    const polling = session.jobState === 'running' && Date.parse(session.busyUntil) > Date.parse(session.serverNow)
    const paused = session.state === 'paused'
    if (!polling && !paused) return
    let live = true
    const delay = paused ? Math.max(100, Date.parse(session.pauseUntil) - Date.parse(session.serverNow)) : 1500
    const timer = setTimeout(() => {
      sessionAPI.getSession(id)
        .then(result => { if (live && !running.current) accept(result) })
        .catch(() => { if (live) setError('Connection interrupted. Reload saved progress.') })
    }, delay)
    return () => { live = false; clearTimeout(timer) }
  }, [session, busy, error, accept, id])

  const run = useCallback(async operation => {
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
  }, [accept])

  useEffect(() => {
    const offline = () => setError('You are offline. Confirmed progress is saved. The server clock continues.')
    const online = () => {
      if (running.current) return
      run(() => sessionAPI.getSession(id))
    }
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [id, run])

  const last = session?.turns.at(-1)
  const savedTurns = session?.turns.filter(turn => turn.answer || turn.skipped) || []
  const confirmed = session?.turns.filter(turn => turn.answer) || []
  const state = session?.state
  const studio = Boolean(session?.contractVersion)
  const paused = state === 'paused'
  const waiting = now < Date.parse(session?.busyUntil) || now < Date.parse(session?.nextRunAt)
  const control = action => run(() => interviewAPI.control(id, action, session.version))
  const seconds = paused ? Math.ceil(session.remainingMs / 1000) : Math.max(0, Math.ceil((Date.parse(session?.deadlineAt) - now) / 1000))
  const active = state === 'active' && seconds > 0
  const canFinish = state === 'ready' || (!studio && state === 'finalizing') ||
    (state === 'active' && (!seconds || confirmed.length > 0))
  const send = body => run(() => interviewAPI.respond(id, body))

  return (
    <main className="bg-gray-950 min-h-screen text-white px-4 py-8">
      <div className="max-w-3xl mx-auto space-y-5">
        {session?.mockId ? <Link className="text-indigo-300" to={'/full-mock?id='+session.mockId}>Return to Full Mock</Link> :
          <Link className="text-indigo-300" to="/history">Back to history</Link>}
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        {(error || waiting) && <button disabled={busy} className="btn-primary"
          onClick={() => run(() => sessionAPI.getSession(id))}>Reload saved progress</button>}
        {(!session && !error || busy || waiting) && <p role="status">
          {state === 'finalizing' ? 'Preparing your report…' : state === 'evaluating' ? 'Reviewing your answer and preparing the next turn…' : active && busy ? 'Saving progress…' : 'Processing interview...'}
        </p>}
        {studio && session.jobState === 'retry' && !busy && !error && <p role="alert" className="rounded-xl bg-amber-950 p-4 text-amber-100">
          The interviewer could not complete this step. Your confirmed answers are safe. Retry the saved step when available.
        </p>}
        {session && <>
          {studio && <p className="text-indigo-300 capitalize">{session.mode} / {session.difficulty} / {session.durationMinutes} minutes {session.company && ' / ' + session.company}</p>}
          <h1 className="text-2xl font-bold">{session.role} · {session.level}</h1>
          <p>{confirmed.length} of {session.count} answers saved {savedTurns.length > confirmed.length && " / " + (savedTurns.length - confirmed.length) + " skipped"} · {seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Time expired'}</p>
          {session.mode === 'company' && <p className="text-sm text-teal-200">
            {session.practiceTemplate ? 'AI company simulation · ' + session.practiceTemplate.round : 'General AI practice'}
            {session.practiceTemplate?.source && <a className="ml-2 underline" target="_blank" rel="noreferrer"
              href={session.practiceTemplate.source}>Employer context · {session.practiceTemplate.status}</a>}
          </p>}
          <progress className="block w-full accent-teal-400" aria-label="Interview progress" value={savedTurns.length} max={session.count} />
          {studio && <div className="flex items-center flex-wrap gap-4">
            {active && session.pauseBudgetMs > 0 && <button className="text-indigo-200 underline" disabled={busy}
              onClick={() => control('pause')}>Pause interview</button>}
            {paused && <>
              <p role="status">Paused. Resume within {Math.max(0, Math.ceil((Date.parse(session.pauseUntil) - now) / 1000))} seconds.</p>
              <button className="btn-primary" disabled={busy} onClick={() => control('resume')}>Resume interview</button>
            </>}
            {!waiting && ['created', 'generating', 'evaluating', 'finalizing'].includes(state) &&
              <button className="btn-primary" disabled={busy} onClick={() => control('resume')}>Retry saved step</button>}
            {['created', 'generating', 'evaluating', 'ready', 'active', 'paused'].includes(state) &&
              <button className="text-rose-300 underline" disabled={busy}
                onClick={() => { if (window.confirm('Cancel this interview without a score?')) control('cancel') }}>Cancel interview</button>}
          </div>}
          {savedTurns.length > 0 && <details>
            <summary className="cursor-pointer text-indigo-300">Saved transcript</summary>
            {savedTurns.map(turn => <div className="py-3 break-words" key={turn.seq}>
              <strong>{turn.seq}. {turn.question}</strong>
              <p>{turn.skipped ? 'Skipped' : turn.answer}</p>
              <p className="text-indigo-200">{turn.quickFeedback}</p>
            </div>)}
          </details>}
          {(active || paused) && last && <section hidden={paused} className="rounded-3xl border border-slate-700 bg-slate-900 shadow-xl p-5 md:p-8 space-y-5">
            {confirmed.at(-1)?.quickFeedback && <p className="text-indigo-200">{confirmed.at(-1).quickFeedback}</p>}
            <h2 className="text-xl font-semibold break-words">{last.seq}. {last.question}</h2>
            <InterviewAnswer key={last.seq} turn={last} channel={session.channel}
              automatic={studio && session.channel === 'voice'} muted={muted} onMute={setMuted}
              disabled={paused || busy || Boolean(error)} onSend={send} canSkip={studio} />
          </section>}
          {state === 'failed' && <p>Opening question unavailable. <Link className="underline" to="/interview-setup">Start again</Link></p>}
          {!studio && !waiting && state === 'generating' && <button disabled={busy} className="btn-primary"
            onClick={() => run(() => interviewAPI.start({ role: session.role, level: session.level, requestKey: session.startKey }))}>Retry opening question</button>}
          {!studio && !waiting && state === 'evaluating' && <button disabled={busy} className="btn-primary"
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
