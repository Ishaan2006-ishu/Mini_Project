import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionAPI } from '../services/api'

const payload = choices => Object.entries(choices).map(([questionId, userAnswer]) => ({
  questionId, userAnswer,
}))

export function useMcqAttempt(id) {
  const navigate = useNavigate()
  const [session, setSession] = useState(null)
  const [answers, setAnswers] = useState({})
  const [timeLeft, setTimeLeft] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const revision = useRef(0)
  const pending = useRef(Promise.resolve())
  const busy = useRef(false)
  const mounted = useRef(false)
  const syncing = useRef(false)
  const deadline = useRef(null)

  const showReport = useCallback(() => {
    if (mounted.current) navigate('/feedback/' + id, { replace: true })
  }, [id, navigate])

  // Navigation state and the local wall clock cannot establish a deadline.
  // Re-read the owner's saved choices after refresh, reconnect or a lost response.
  const reload = useCallback(async () => {
    if (syncing.current || busy.current) return
    syncing.current = true
    try {
      await pending.current
      if (!mounted.current) return
      const { data } = await sessionAPI.getSession(id)
      if (!mounted.current) return
      const attempt = data.session
      if (attempt.completedAt) return showReport()
      const remaining = attempt.untimed ? Infinity : Date.parse(attempt.deadlineAt) - Date.parse(attempt.serverNow)
      if ((!attempt.untimed && !Number.isFinite(remaining)) || attempt.kind !== 'mcq') throw new Error()
      revision.current = attempt.answerRevision
      deadline.current = performance.now() + remaining
      setTimeLeft(attempt.untimed ? null : Math.max(0, Math.ceil(remaining / 1000)))
      setAnswers(Object.fromEntries(attempt.answers.map(a => [a.questionId, a.userAnswer])))
      setSession(attempt)
      setError('')
    } catch (err) {
      if (mounted.current) setError(err.response?.data?.message || 'Could not load the saved test. Please retry.')
    } finally {
      syncing.current = false
    }
  }, [id, showReport])

  useEffect(() => {
    mounted.current = true
    reload()
    const resume = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', reload)
    const tick = () => {
      if (!Number.isFinite(deadline.current)) return
      const seconds = Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000))
      setTimeLeft(seconds)
      if (!seconds && !busy.current && !syncing.current) {
        deadline.current = null
        // Only the server decides when to finalize, including tabs waking from sleep.
        reload()
      }
    }
    const timer = setInterval(tick, 250)
    return () => {
      mounted.current = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', reload)
    }
  }, [reload])

  const choose = (questionId, letter) => {
    if (busy.current || syncing.current || timeLeft === 0) return
    const next = { ...answers, [questionId]: letter }
    setAnswers(next)
    setSaving(true)
    setError('')
    // Serialize full snapshots so an earlier, slower save cannot replace newer choices.
    const task = pending.current.then(async () => {
      if (!mounted.current || deadline.current === null) return
      const { data } = await sessionAPI.saveAnswers(id, payload(next), revision.current)
      revision.current = data.answerRevision
    }).catch(err => {
      if (mounted.current && task === pending.current) {
        setError(err.response?.data?.message || 'Save unconfirmed. Retry your choice or reload saved answers.')
      }
    }).finally(() => {
      if (mounted.current && task === pending.current) setSaving(false)
    })
    pending.current = task
  }

  const submit = useCallback(async () => {
    if (busy.current || syncing.current || !session) return
    busy.current = true
    setSubmitting(true)
    setError('')
    try {
      await pending.current
      if (!mounted.current) return
      await sessionAPI.submitSession(id, payload(answers), revision.current)
      showReport()
    } catch (err) {
      if (mounted.current) setError(err.response?.data?.message || 'Submission unconfirmed. Retry or reload the saved test.')
    } finally {
      busy.current = false
      if (mounted.current) setSubmitting(false)
    }
  }, [answers, id, session, showReport])

  return { session, answers, timeLeft, submitting, saving, error, reload, choose, submit }
}
