import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { sessionAPI, paymentAPI } from '../services/api'
import { useAuth } from '../context/useAuth'
import Navbar from '../components/Navbar'
import toast from 'react-hot-toast'
import Loader from '../components/Loader'

const History = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sessions, setSessions] = useState([])
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading]   = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [query, setQuery] = useState({ page: 1, mode: '', difficulty: '', date: '' })
  const [hasMore, setHasMore] = useState(false)
  const [failed, setFailed] = useState(false)
  const change = patch => {
    setLoading(true)
    setFailed(false)
    setQuery({ ...query, page: 1, ...patch })
  }
  const [activeTab, setActiveTab] = useState(location.state?.tab || 'sessions') // 'sessions' or 'transactions'

  const fetchTransactions = async () => {
    try {
      const transactionsRes = await paymentAPI.getTransactionHistory()
      setTransactions(transactionsRes.data.transactions || [])
    } catch {
      toast.error('Unable to load transactions. Please try again.')
    }
  }

  const handleRefreshTransactions = async () => {
    setRefreshing(true)
    await fetchTransactions()
    setRefreshing(false)
  }

  useEffect(() => {
    let active = true
    sessionAPI.getHistory(query).then(({ data }) => {
      if (!active) return
      setSessions(data.sessions)
      setHasMore(data.hasMore)
    }).catch(() => {
      if (active) setFailed(true)
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query])

  useEffect(() => {
    let active = true
    paymentAPI.getTransactionHistory()
      .then(({ data }) => { if (active) setTransactions(data.transactions || []) })
      .catch(() => { if (active) toast.error('Unable to load transactions. Please try again.') })
    return () => { active = false }
  }, [])

  const dc = { easy: 'bg-green-100 text-green-700', medium: 'bg-yellow-100 text-yellow-700', hard: 'bg-red-100 text-red-700' }
  const tc = { practice: 'bg-emerald-100 text-emerald-700', interview: 'bg-indigo-100 text-indigo-700' }
  const getSessionType = (session) => (session?.type === 'practice' ? 'practice' : 'interview')

  const getStatusColor = (status) => {
    switch(status) {
      case 'success': return 'bg-green-100 text-green-700'
      case 'failed': return 'bg-red-100 text-red-700'
      case 'pending': return 'bg-yellow-100 text-yellow-700'
      case 'cancelled': return 'bg-gray-100 text-gray-700'
      default: return 'bg-gray-100 text-gray-600'
    }
  }

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
  }

  const formatTime = (date) => {
    return new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-900">History</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {activeTab === 'sessions' 
                ? `Page ${query.page}`
                : `${transactions.length} transactions`}
            </p>
          </div>
          {activeTab === 'sessions' && (
            <button onClick={() => navigate('/interview-setup')}
              className="px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors">
              + New interview
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-5 border-b border-gray-200">
          <button
            onClick={() => setActiveTab('sessions')}
            className={`px-4 py-3 font-semibold text-sm border-b-2 transition-colors ${
              activeTab === 'sessions'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            Sessions
          </button>
          <button
            onClick={() => setActiveTab('transactions')}
            className={`px-4 py-3 font-semibold text-sm border-b-2 transition-colors ${
              activeTab === 'transactions'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            Transactions ({transactions.length})
          </button>
        </div>

        {/* Sessions Tab */}
        {activeTab === 'sessions' && (
          <>
            <div className="flex flex-wrap items-end gap-3 mb-5 text-sm">
              {Object.entries({
                mode: ['hr', 'technical', 'resume', 'jd', 'company', 'mcq', 'legacy'],
                difficulty: ['easy', 'medium', 'hard'],
              }).map(([key, options]) => <label key={key} className="capitalize">{key}
                <select className="block p-2 border rounded-lg bg-white capitalize" value={query[key]}
                  onChange={e => change({ [key]: e.target.value })}>
                  <option value="">All</option>
                  {options.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>)}
              <label>Date (UTC)
                <input type="date" value={query.date} className="block p-2 border rounded-lg bg-white"
                  onChange={e => change({ date: e.target.value })} />
              </label>
            </div>

            {loading ? <Loader /> : failed ? <p role="alert">Unable to load history. <button className="underline"
              onClick={() => change(query)}>Retry</button></p> : sessions.length === 0 ? (
              <div className="card py-12 text-center">
                <div className="text-4xl mb-3">📂</div>
                <p className="text-gray-500 text-sm">No sessions found.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {sessions.map(s => (
                  <button key={s._id} onClick={() => navigate((s.completedAt ? '/feedback/' : s.kind === 'voice' ? '/live-interview/' : s.kind === 'mcq' ? '/session/' : '/feedback/') + s._id)}
                    className="card w-full text-left p-4 cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all flex items-center gap-4">
                    <div className={`w-16 h-14 rounded-xl flex flex-col items-center justify-center font-bold flex-shrink-0 ${
                      !Number.isFinite(s.overallScore) ? 'bg-gray-100 text-gray-600' : s.overallScore >= 7 ? 'bg-green-100 text-green-700' : s.overallScore >= 5 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-600'
                    }`}>
                      <span className="text-base leading-none">{s.completedAt ? (s.overallScore ?? '—') : '—'}</span>
                      <span className="text-xs opacity-70">{s.completedAt ? (Number.isFinite(s.overallScore) ? '/10' : 'Unscored') : 'Open'}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm capitalize">{s.role}{s.kind === 'mcq' ? ' / MCQ ' + [s.topic, s.source].filter(Boolean).join(' / ') : s.mode && ' / ' + s.mode + ' / ' + s.state}{s.partial ? ' · Partial' : s.legacy ? ' · Legacy' : ''}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className={`badge capitalize ${dc[s.difficulty] || 'bg-gray-100 text-gray-600'}`}>{s.difficulty}</span>
                        <span className={`badge capitalize ${tc[getSessionType(s)]}`}>{getSessionType(s)}</span>
                        <span className="text-xs text-gray-400">
                          {formatDate(s.completedAt || s.createdAt)}
                        </span>
                      </div>
                    </div>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-300 flex-shrink-0"><polyline points="9 18 15 12 9 6"/></svg>
                  </button>
                ))}
              </div>
            )}
            {!failed && <nav aria-label="History pages" className="flex items-center justify-between gap-3 my-5">
              <button className="btn-secondary !w-auto" disabled={loading || query.page === 1}
                onClick={() => change({ page: query.page - 1 })}>Previous</button>
              <span className="whitespace-nowrap text-sm text-gray-500">Page {query.page}</span>
              <button className="btn-secondary !w-auto" disabled={loading || !hasMore}
                onClick={() => change({ page: query.page + 1 })}>Next</button>
            </nav>}
          </>
        )}

        {/* Transactions Tab */}
        {activeTab === 'transactions' && (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <button className="text-sm text-indigo-700" onClick={() => navigate('/premium')}>View credit balance and plans</button>
              {user?.role === 'admin' && <form onSubmit={async event => {
                event.preventDefault()
                const id = event.currentTarget.elements.transaction.value.trim()
                if (!/^[a-f0-9]{24}$/i.test(id)) return toast.error('Enter a transaction ID')
                try {
                  const { data } = await paymentAPI.reconcile(id)
                  toast.success('Provider status: ' + data.outcome)
                  await fetchTransactions()
                } catch { toast.error('Unable to reconcile this payment.') }
              }}>
                <input className="border rounded p-2" name="transaction" aria-label="Transaction ID" placeholder="Transaction ID" required />
                <button className="ml-2 text-sm text-indigo-700">Recheck provider</button>
              </form>}
              <button
                onClick={handleRefreshTransactions}
                disabled={refreshing}
                className="px-3 py-1.5 bg-indigo-100 text-indigo-600 rounded-lg text-xs font-semibold hover:bg-indigo-200 transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={refreshing ? 'animate-spin' : ''}>
                  <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M3 8h8v8"/>
                </svg>
                {refreshing ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
            {transactions.length === 0 ? (
              <div className="card py-12 text-center">
                <div className="text-4xl mb-3">💳</div>
                <p className="text-gray-500 text-sm">No transactions yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {transactions.map(t => (
                  <div key={t._id}
                    className="card p-4 hover:shadow-md transition-all">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-semibold text-gray-900">{t.planName}</h3>
                          <span className={`badge capitalize text-xs font-medium px-2 py-0.5 rounded-full ${getStatusColor(t.status)}`}>
                            {t.status}{t.reviewRequired && " - support review needed"}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
                          <div>
                            <p className="text-xs text-gray-500 mb-0.5">Transaction ID</p>
                            <p className="font-mono text-xs font-semibold">{t._id}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 mb-0.5">Amount</p>
                            <p className="font-semibold">{t.planPrice || (t.amount / 100).toFixed(2) + " " + t.currency}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 mb-0.5">Plan Period</p>
                            <p className="font-semibold">{t.planPeriod}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 mb-0.5">Date & Time</p>
                            <p className="text-xs">{formatDate(t.createdAt)} {formatTime(t.createdAt)}</p>
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-gray-200">
                          <p className="text-xs text-gray-500">Order ID: <span className="font-mono text-gray-700">{t.razorpayOrderId}</span></p>
                          
                          {t.razorpayPaymentId && <p className="text-xs text-gray-500">Payment ID {t.razorpayPaymentId}</p>}
                          {t.reviewRequired && <p className="text-sm text-amber-700">Share the transaction ID with support before retrying.</p>}

                          {t.status === 'pending' && (
                            <div className="mt-3 flex gap-2">
                              <button
                                onClick={async () => {
                                  try {
                                    await paymentAPI.cancelTransaction(t._id)
                                    await handleRefreshTransactions()
                                  } catch (err) {
                                    toast.error(err.response?.data?.message || 'Unable to cancel transaction.')
                                  }
                                }}
                                className="flex-1 px-2 py-1.5 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                          {t.status === 'failed' && (
                            <div className="mt-3 flex gap-2">
                              <button
                                onClick={() => {
                                  navigate('/premium')
                                }}
                                className="flex-1 px-2 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded transition-colors"
                              >
                                Retry Payment
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className={`flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center text-lg ${
                        ['success', 'refunded'].includes(t.status) ? 'bg-green-100' : ['failed', 'expired', 'cancelled'].includes(t.status) ? 'bg-red-100' : 'bg-yellow-100'
                      }`}>
                        {['success', 'refunded'].includes(t.status) ? '✓' : ['failed', 'cancelled', 'expired'].includes(t.status) ? '✕' : '⏳'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
export default History
