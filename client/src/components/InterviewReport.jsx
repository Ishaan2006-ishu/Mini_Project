import { useState } from 'react'
import { sessionAPI } from '../services/api'
import { Link } from 'react-router-dom'
import Navbar from './Navbar'

export function ExportReport({ id }) {
  const [status, setStatus] = useState('')
  const download = async () => {
    setStatus('Preparing...')
    try {
      const { data } = await sessionAPI.exportReport(id)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([data.text], { type: 'text/plain;charset=utf-8' }))
      link.download = 'MockMate-' + id + '.txt'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      setStatus('')
    } catch { setStatus('Export failed. Try again.') }
  }
  return <div className="text-sm">
    <button className="text-indigo-700 underline" disabled={status === 'Preparing...'} onClick={download}>Download report</button>
    <span role="status" className="ml-2">{status}</span>
  </div>
}

function Retry({ session, seq }) {
  const [attempts, setAttempts] = useState(() => session.retries?.filter(r => r.seq === seq) || [])
  const [draft, setDraft] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function save() {
    const requestKey = key || crypto.randomUUID()
    setKey(requestKey)
    setBusy(true)
    setError(false)
    try {
      const { data } = await sessionAPI.retry(session._id, { seq, answer: draft, requestKey })
      setAttempts([...attempts, data.retry])
      setDraft('')
      setKey('')
    } catch { setError(true) } finally { setBusy(false) }
  }
  return <details className="border-t pt-3">
    <summary className="cursor-pointer font-medium text-indigo-700">Retry answer ({attempts.length})</summary>
    <p className="my-2 text-sm text-gray-600">Separate self-review practice. Your original score stays unchanged.</p>
    {attempts.map((r, i) => <p key={i} className="my-2 whitespace-pre-wrap"><strong>Attempt {i + 1}</strong> &middot; {r.answer}</p>)}
    <textarea aria-label={'Retry question ' + seq} className="w-full rounded-lg border p-3" rows={3}
      disabled={busy} maxLength={4000} value={draft} onChange={e => { setDraft(e.target.value); setKey('') }} />
    {error && <p role="alert">Could not save. Try again.</p>}
    <button disabled={busy || !draft.trim()} className="btn-primary" onClick={save}>{busy ? 'Saving...' : 'Save retry'}</button>
  </details>
}

export default function InterviewReport({ session }) {
  const { report, turns, legacy, role, level, count, overallScore } = session
  const answered = turns.filter(turn => turn.answer)
  const scores = [
    ['Overall', overallScore], ['Technical', report?.technicalScore],
    ['Communication', report?.communicationScore], ['Confidence', report?.confidenceScore],
  ].filter(([, value]) => Number.isFinite(value))

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-3xl mx-auto px-4 py-8 space-y-5">
        {session.mockId && <Link className="btn-primary mr-3" to={'/full-mock?id='+session.mockId}>Continue Full Mock</Link>}
        <Link to="/history" className="text-sm text-indigo-700">← History</Link>
        <h1 className="text-2xl font-bold text-gray-900">{role} · Interview feedback</h1>
        {session.completedAt && <ExportReport id={session._id} />}
        {legacy ? (
          <p className="card text-amber-800">Legacy interview. Only previously saved details are available.
            {!session.completedAt && ' This unfinished interview cannot be resumed.'}
          </p>
        ) : (
          <p className="text-sm text-gray-600">{session.mode && session.mode + ' / ' + session.state + ' / '}{level} · {answered.length} of {count} questions answered</p>
        )}
        {report?.partial && (
          <p className="card text-amber-800"><strong>Partial report. </strong>{report.reason}</p>
        )}
        {report && <p className="text-sm text-gray-600">Scores are coaching estimates. Missing evidence is left unscored.</p>}
        {scores.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {scores.map(([name, value]) => (
              <div key={name} className="card text-center">
                <p className="text-sm text-gray-600">{name}</p>
                <p className="font-bold text-2xl text-indigo-700">{value}/10</p>
              </div>
            ))}
          </div>
        )}
        {report && (
          <section className="card space-y-4">
            <h2 className="font-bold text-lg">Interview review</h2>
            <p>{report.summary}</p>
            {report.skills?.some(skill => Number.isFinite(skill.score)) && <div className="border-l-4 border-teal-600 bg-teal-50 p-4 rounded-r-xl">
              <h3 className="font-semibold text-teal-950">Practice next</h3>
              {report.skills.filter(skill => Number.isFinite(skill.score)).sort((a, b) => a.score - b.score).slice(0, 1).map(skill =>
                <Link className="text-teal-800 underline" key={skill.label} to="/interview-setup"
                  state={{ topic: skill.label, mode: session.mode }}>Focus on {skill.label} →</Link>)}
            </div>}
            {report.skills?.map(skill => <div key={skill.label} className="bg-indigo-50 rounded-xl p-4">
              <h2 className="font-semibold">{skill.label} &middot; {Number.isFinite(skill.score) ? skill.score + '/10' : 'Missing evidence'}</h2>
              {Number.isFinite(skill.score) && <meter aria-label={skill.label} min="0" max="10" value={skill.score} className="w-full" />}
              <p>{skill.reasoning}</p>
              {skill.seq && <a className="underline text-indigo-700" href={'#answer-' + skill.seq}>Evidence in answer {skill.seq}</a>}
            </div>)}
            {report.rubricVersion && !report.strengths?.length && <p>No strengths supported by the available evidence.</p>}
            {report.rubricVersion && !report.weaknesses?.length && <p>No weaknesses supported by the available evidence.</p>}
            {[['Strengths', report.strengths], ['Weaknesses', report.weaknesses],
              ['Next steps', report.improvements]].map(([title, items]) => items?.length > 0 && (
              <div key={title}>
                <h2 className="font-semibold">{title}</h2>
                <ul className="list-disc pl-5">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
              </div>
            ))}
          </section>
        )}
        {turns.map(turn => {
          const review = report?.questionScores?.find(item => item.seq === turn.seq)
          return (
            <article id={'answer-' + turn.seq} className="card space-y-2 break-words" key={turn.seq}>
              <h2 className="font-semibold">{turn.seq}. {turn.question}</h2>
              <p className="whitespace-pre-wrap text-gray-700">{turn.skipped ? 'Skipped. No evidence.' : turn.answer || 'No confirmed answer.'}</p>
              {turn.quickFeedback && <p className="text-gray-600">{turn.quickFeedback}</p>}
              {legacy && Number.isFinite(turn.score) && <p>Saved score: {turn.score}/10</p>}
              {review?.evidence && <blockquote className="border-l-4 border-indigo-300 pl-3">Evidence &middot; <q>{review.evidence}</q></blockquote>}
              {review && <p className="text-indigo-800"><strong>{review.score}/10</strong> · {review.feedback}</p>}
              {review?.suggestedAnswer && <p><strong>Suggested answer</strong> · {review.suggestedAnswer}</p>}
              {review && session.state === 'completed' && <Retry session={session} seq={turn.seq} />}
            </article>
          )
        })}
        <Link className="btn-primary inline-block" to="/interview-setup">New interview</Link>
      </main>
    </div>
  )
}
