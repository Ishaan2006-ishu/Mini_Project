import useQuote from '../components/useQuote'
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionAPI } from '../services/api'
import Navbar from '../components/Navbar'
import toast from 'react-hot-toast'

const DIFF_STYLES = {
  easy: 'border-green-400 bg-green-50 text-green-700',
  medium: 'border-yellow-400 bg-yellow-50 text-yellow-700',
  hard: 'border-red-400 bg-red-50 text-red-700',
}

const PracticeSelect = () => {
  const navigate = useNavigate()
  const [roles, setRoles]     = useState([])
  const [diffs, setDiffs]     = useState([])
  const [counts, setCounts]   = useState([])
  const [role, setRole]       = useState('')
  const [diff, setDiff]       = useState('medium')
  const [count, setCount]     = useState(25)
  const [loading, setLoading] = useState(false)
  const [starting, setStart]  = useState(false)

  const getRoleLabel = (roleOption) =>
    typeof roleOption === 'string' ? roleOption : (roleOption?.name || '')

  useEffect(() => {
    setLoading(true)
    Promise.all([sessionAPI.getRoles(), sessionAPI.getConfig()])
      .then(([rolesRes, configRes]) => {
        const nextRoles = rolesRes.data.roles || []
        const config = configRes.data?.config || {}
        const nextDiffs = Array.isArray(config.difficulties) ? config.difficulties : []
        const nextCounts = Array.isArray(config.questionCounts) ? config.questionCounts : []

        setRoles(nextRoles)
        setDiffs(nextDiffs)
        setCounts(nextCounts)

        if (config.defaultDifficulty) setDiff(config.defaultDifficulty)
        if (config.defaultQuestionCount) setCount(Number(config.defaultQuestionCount))
      })
      .catch(() => toast.error('Failed to load practice config'))
      .finally(() => setLoading(false))
  }, [])

  const quote = useQuote('mcq')
  const handleStart = async () => {
    if (!role) { toast.error('Please select a job role'); return }
    setStart(true)
    try {
      const res = await sessionAPI.startSession({
        ...quote.request([role, diff, count]),
        role,
        difficulty: diff,
        count: count,
        type: 'practice'
      })
      toast.success('Practice questions ready!')
      navigate(`/session/${res.data.session.id}`, {
        state: {
          session: res.data.session,
          selectedCount: count,
        },
      })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start')
    } finally { setStart(false) }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-2xl mx-auto px-4 py-8">
        <button className="text-indigo-700 mb-3" onClick={() => navigate('/practice-zone')}>Practice Zone / Topics and revision</button>
        <div className="mb-6">
          <h1 className="text-xl font-bold text-gray-900">Configure your practice test</h1>
          <p className="text-sm text-gray-500 mt-1">Pick a role and difficulty — AI generates fresh MCQs instantly.</p>
        </div>

        <div className="card mb-4 border-teal-100">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">1. Select Job Role</h2>
          {loading
            ? <div className="grid grid-cols-2 gap-2">{[...Array(8)].map((_, i) => <div key={i} className="h-10 bg-gray-100 rounded-lg animate-pulse" />)}</div>
            : <div className="grid grid-cols-2 gap-2">
                {roles.map((r, idx) => {
                  const label = getRoleLabel(r)
                  const key = typeof r === 'string' ? r : (r?.slug || `${label}-${idx}`)
                  return (
                  <button key={key} onClick={() => setRole(label)}
                    className={`px-3 py-2.5 rounded-lg text-sm font-medium border-2 text-left capitalize transition-all ${
                      role === label ? 'border-teal-500 bg-teal-600 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300'
                    }`}>{label}
                  </button>
                )})}
              </div>
          }
        </div>

        <div className="card mb-4 border-teal-100">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">2. Difficulty Level</h2>
          <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
            {diffs.map((d) => (
              <button key={d.value} onClick={() => setDiff(d.value)}
                className={`p-3.5 rounded-xl border-2 text-left transition-all ${diff === d.value ? (DIFF_STYLES[d.value] || 'border-teal-400 bg-teal-50 text-teal-700') : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'}`}>
                <span className="flex flex-wrap items-center justify-between gap-1 sm:block">
                  <span className="block font-semibold text-sm">{d.label}</span>
                  <span className="block text-xs text-gray-500 sm:mt-0.5">{d.description}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="card mb-6 border-teal-100">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">3. Number of Questions (MCQs)</h2>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {counts.map((cVal) => (
              <button key={cVal} onClick={() => setCount(cVal)}
                className={`py-2.5 rounded-xl border-2 text-sm font-bold transition-all ${
                  count === cVal ? 'border-teal-500 bg-teal-600 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300'
                }`}>
                {cVal}<span className="block text-xs sm:inline sm:text-sm"> questions</span>
              </button>
            ))}
          </div>
        </div>

        {role && (
          <div className="bg-teal-50 border border-teal-200 rounded-xl p-3.5 mb-4">
            <p className="text-sm text-teal-800">
              <span className="font-semibold">{diff}-level</span> practice test for <span className="font-semibold capitalize">{role}</span> with <span className="font-semibold">{count} questions</span>
            </p>
          </div>
        )}

        <p className="mb-3 text-sm text-gray-600" aria-live="polite">
          {quote.message}{' '}
          <button type="button" disabled={starting} onClick={quote.refresh} className="text-indigo-700">Refresh cost</button>
        </p>
        <button onClick={handleStart} disabled={!quote.ready || !role || starting} className="btn-primary w-full bg-teal-600 hover:bg-teal-700 focus:ring-teal-500">
          {starting
            ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin inline-block align-middle mr-2" />Generating questions...</>
            : 'Start Practice Test →'
          }
        </button>
      </div>
    </div>
  )
}
export default PracticeSelect
