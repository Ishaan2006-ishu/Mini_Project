import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMcqAttempt } from './useMcqAttempt'
import Loader from '../components/Loader'
import Navbar from '../components/Navbar'
import toast from 'react-hot-toast'


const Session = () => {
  const { id } = useParams()
  return <SessionView key={id} id={id} />
}

const SessionView = ({ id }) => {
  const { session, answers, timeLeft, submitting, saving, error, reload, choose, submit } = useMcqAttempt(id)

  // ── existing state ──────────────────────────────────────────────────────────
  const [current, setCurrent]                       = useState(0)
  const [showConfirm, setShowConfirm] = useState(false)

  const qs              = useMemo(() => session?.questions || [], [session])
  const q               = qs[current]
  const progressPercent = qs.length ? (current / qs.length) * 100 : 0

  const getQuestionId   = (question) => question?.questionId || question?._id
  const getQuestionText = (question) => question?.questionText || question?.question || ''
  const getOptions      = (question) => Array.isArray(question?.options) ? question.options : []

  // ── FIX 5: timer format helpers ─────────────────────────────────────────────
  const formatTime = (secs) => {
    if (secs === null) return '--:--'
    const m = Math.floor(secs / 60).toString().padStart(2, '0')
    const s = (secs % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }
  const isWarning = timeLeft !== null && timeLeft <= 120  // red when < 2 min


  if (!session && !error) return <Loader text="Loading saved test..." />
  const retry = error && (
    <div role="alert" className="card mb-4 text-sm text-red-700">
      <p>{error}</p>
      <button className="btn-secondary mt-2" onClick={reload}>Reload saved test</button>
      <Link className="ml-4 text-indigo-600" to="/practice-zone">New test</Link>
    </div>
  )
  if (!session || timeLeft === 0) {
    return retry || <Loader text="Time is up. Loading your result..." />
  }

  const answeredCount = qs.filter((question) => {
    const questionId = getQuestionId(question)
    return questionId && answers[questionId]
  }).length


  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-6xl mx-auto px-4 py-8">
        {session?.mockId && <Link className="block mb-3 text-indigo-700" to={'/full-mock?id='+session.mockId}>Return to Full Mock</Link>}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_240px] lg:gap-6">
          <div>

            {retry}
            {/* ── Header ────────────────────────────────────────────────────── */}
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  {session?.company ? `${session.company} · ` : ''}{session?.role} {session.topic} {session.untimed && ' / Untimed'}
                </p>
                {session.source && <p className="text-xs text-slate-600">
                  {session.source === 'curated' ? 'General curated practice' : session.source === 'retry' ? 'Independent retry' :
                    session.company ? 'AI company simulation' : 'AI-generated practice'}
                </p>}
                <h1 className="text-base font-bold text-gray-900">
                  Question {current + 1} of {qs.length}
                </h1>

                {/* FIX 5: live countdown replaces static duration text */}
                {timeLeft !== null && (
                  <div className={`inline-flex items-center gap-1.5 mt-1 px-3 py-1 rounded-full
                    text-xs font-mono font-bold
                    ${isWarning
                      ? 'bg-red-100 text-red-600 animate-pulse'
                      : 'bg-green-100 text-green-700'
                    }`}
                  >
                    ⏱ {formatTime(timeLeft)}
                  </div>
                )}

                <p className="text-xs text-gray-500 mt-1">
                  Answered: {answeredCount}/{qs.length} {saving && ' · Saving…'}
                </p>
              </div>

              <div className="flex flex-col items-end gap-2">
                <span className={`badge capitalize ${
                  session?.difficulty === 'easy'   ? 'bg-green-100 text-green-700'  :
                  session?.difficulty === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                                                     'bg-red-100 text-red-700'
                }`}>
                  {session?.difficulty}
                </span>
                {document.fullscreenEnabled && <button className="text-xs underline" onClick={() => {
                  const action = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
                  action.catch(() => toast.error('Fullscreen unavailable. You can keep practising.'))
                }}>Toggle fullscreen</button>}
              </div>
            </div>


            {/* ── Progress bar ──────────────────────────────────────────────── */}
            <div className="h-1.5 bg-gray-200 rounded-full mb-6 overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>


            {/* ── Empty state ────────────────────────────────────────────────── */}
            {qs.length === 0 && (
              <div className="card mb-4">
                <p className="text-sm text-gray-600">
                  Questions are not available for this session yet. Please start a new practice test.
                </p>
              </div>
            )}


            {/* ── Question card ──────────────────────────────────────────────── */}
            {qs.length > 0 && (
              <div className="card mb-4">
                <div className="flex gap-3 mb-5">
                  <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5">
                    {current + 1}
                  </div>
                  <p className="min-w-0 break-words text-gray-900 font-semibold leading-relaxed">
                    {getQuestionText(q)}
                  </p>
                </div>

                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Choose One Option
                </label>

                <div className="space-y-2.5">
                  {getOptions(q).map((option, optionIdx) => {
                    const qid        = getQuestionId(q)
                    const letter = 'ABCD'[optionIdx]
                    const isSelected = answers[qid] === letter
                    return (
                      <button
                        key={`${option}-${optionIdx}`}
                        type="button"
                        disabled={submitting}
                        onClick={() => choose(qid, letter)}
                        aria-pressed={isSelected}
                        className={`w-full break-words text-left px-3.5 py-3 rounded-xl border text-sm transition-all ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                            : 'border-gray-300 bg-white text-gray-800 hover:border-indigo-300'
                        }`}
                      >
                        {option}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}


            {/* ── Navigation ────────────────────────────────────────────────── */}
            {qs.length > 0 && (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                  disabled={current === 0}
                  className="btn-secondary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ← Previous
                </button>

                {current < qs.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrent(c => c + 1)}
                    className="btn-primary flex-1"
                  >
                    Next →
                  </button>
                ) : (
                  // FIX 6: open confirm dialog instead of direct submit
                  <button
                    type="button"
                    onClick={() => setShowConfirm(true)}
                    disabled={submitting}
                    className="btn-primary flex-1"
                  >
                    {submitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Evaluating...
                      </>
                    ) : (
                      '✓ Submit & Get Feedback'
                    )}
                  </button>
                )}
              </div>
            )}

          </div>


          {/* ── Question palette sidebar ───────────────────────────────────── */}
          {qs.length > 0 && (
            <aside className="mt-6 lg:mt-0">
              <div className="card lg:sticky lg:top-20">
                <h2 className="text-sm font-semibold text-gray-900 mb-3">Question Navigator</h2>
                <div className="grid grid-cols-5 gap-2">
                  {qs.map((question, index) => {
                    const qid       = getQuestionId(question)
                    const attempted = Boolean(answers[qid])
                    const active    = index === current

                    let paletteClass = 'bg-white text-gray-700 border-gray-300'
                    if (attempted) paletteClass = 'bg-green-100 text-green-700 border-green-300'
                    if (active)    paletteClass = 'bg-indigo-600 text-white border-indigo-600'

                    return (
                      <button
                        key={qid || index}
                        type="button"
                        onClick={() => setCurrent(index)}
                        className={`h-9 rounded-lg border text-xs font-semibold transition-all ${paletteClass}`}
                      >
                        {index + 1}
                      </button>
                    )
                  })}
                </div>

                <div className="mt-4 text-xs text-gray-500 space-y-1">
                  <p><span className="inline-block w-2.5 h-2.5 rounded-full bg-green-500 mr-2" />Attempted</p>
                  <p><span className="inline-block w-2.5 h-2.5 rounded-full bg-white border border-gray-300 mr-2" />Not attempted</p>
                  <p><span className="inline-block w-2.5 h-2.5 rounded-full bg-indigo-600 mr-2" />Current question</p>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>


      {/* ── FIX 6: Submit confirmation modal ─────────────────────────────────── */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-2">Submit Test?</h3>
            <p className="text-sm text-slate-600 mb-1">
              You have answered <strong>{answeredCount}</strong> of <strong>{qs.length}</strong> questions.
            </p>
            {answeredCount < qs.length && (
              <p className="text-sm text-red-500 font-medium mt-1">
                ⚠ {qs.length - answeredCount} question
                {qs.length - answeredCount > 1 ? 's' : ''} still unanswered.
              </p>
            )}
            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="flex-1 border border-gray-200 rounded-xl py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setShowConfirm(false); submit() }}
                className="flex-1 bg-indigo-600 text-white rounded-xl py-2.5 text-sm font-semibold hover:bg-indigo-700 transition"
              >
                Yes, Submit
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Session