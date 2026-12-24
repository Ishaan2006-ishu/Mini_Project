import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionAPI } from '../services/api'

export default function PracticeActions({ sessionId, question, onRemove }) {
  const navigate = useNavigate()
  const [saved, setSaved] = useState(Boolean(question?.bookmarked))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)
  async function run(retry) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (retry) {
        request.current ||= crypto.randomUUID()
        const { data } = await sessionAPI.startSession({
          source: 'retry', retryOf: sessionId, questionId: question?.questionId, requestKey: request.current,
        })
        navigate('/session/' + data.session.id)
      } else {
        const { data } = await sessionAPI.bookmark(sessionId, question.questionId, !saved)
        setSaved(data.bookmarked)
        if (!data.bookmarked) onRemove?.()
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed. Please try again.')
    } finally { setBusy(false) }
  }
  return <div className="flex flex-wrap items-center gap-3 text-sm py-2">
    {question && <button className="underline text-indigo-700" disabled={busy} aria-pressed={saved}
      onClick={() => run(false)}>{saved ? 'Remove bookmark' : 'Bookmark'}</button>}
    <button disabled={busy} className="font-semibold text-teal-800 underline" onClick={() => run(true)}>
      {question ? 'Retry question' : 'Reattempt this set'}
    </button>
    {busy && <span role="status">Working...</span>}
    {error && <span role="alert" className="text-red-700">{error}</span>}
  </div>
}
