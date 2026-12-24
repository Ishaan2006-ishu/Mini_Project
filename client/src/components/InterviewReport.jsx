import { Link } from 'react-router-dom'
import Navbar from './Navbar'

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
        <Link to="/history" className="text-sm text-indigo-700">← History</Link>
        <h1 className="text-2xl font-bold text-gray-900">{role} · Interview feedback</h1>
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
            <p>{report.summary}</p>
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
            <article className="card space-y-2 break-words" key={turn.seq}>
              <h2 className="font-semibold">{turn.seq}. {turn.question}</h2>
              <p className="whitespace-pre-wrap text-gray-700">{turn.answer || 'No confirmed answer.'}</p>
              {turn.quickFeedback && <p className="text-gray-600">{turn.quickFeedback}</p>}
              {legacy && Number.isFinite(turn.score) && <p>Saved score: {turn.score}/10</p>}
              {review && <p className="text-indigo-800"><strong>{review.score}/10</strong> · {review.feedback}</p>}
              {review?.suggestedAnswer && <p><strong>Suggested answer</strong> · {review.suggestedAnswer}</p>}
            </article>
          )
        })}
        <Link className="btn-primary inline-block" to="/interview-setup">New interview</Link>
      </main>
    </div>
  )
}
