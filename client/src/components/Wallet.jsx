import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { walletAPI } from '../services/api'

const labels = { starter: 'Welcome award', purchase: 'Credit pack', reserve: 'Reserved',
  settled: 'Completed', released: 'Hold released', refunded: 'Refund', 'pack-refund': 'Pack refund' }
const activities = { hr: 'HR interview', company: 'Company mock', technical: 'Technical interview',
  resume: 'Resume analysis', mcq: 'Generated practice' }

function Ledger() {
  const [entries, setEntries] = useState([])
  const [more, setMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  async function next() {
    setLoading(true)
    setError(false)
    try {
      const last = entries.at(-1)
      const { data } = await walletAPI.ledger(last && { before: last.createdAt, key: last._id })
      setEntries(previous => [...previous, ...data.entries])
      setMore(data.more)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }
  return <div className="mt-4 border-t pt-3 text-sm">
    {entries.map(entry => <div key={entry._id} className="flex flex-wrap justify-between gap-2 border-b py-3">
      <span>{labels[entry.type] || entry.type}{entry.activity && " · " + activities[entry.activity]} · {new Date(entry.createdAt).toLocaleString()}</span>
      <span className="tabular-nums">Available {entry.availableDelta > 0 ? '+' : ''}{entry.availableDelta} · Reserved {entry.reservedDelta > 0 ? '+' : ''}{entry.reservedDelta}</span>
      <span className="font-medium">{entry.available} available · {entry.reserved ?? 0} reserved</span>
    </div>)}
    {!more && !entries.length && <p>No credit activity yet.</p>}
    {more && <button className="text-indigo-700 font-semibold" onClick={next} disabled={loading}>
      {loading ? 'Loading…' : error ? 'Retry credit history' : entries.length ? 'Show older entries' : 'Show credit history'}
    </button>}
  </div>
}

export default function Wallet() {
  const [wallet, setWallet] = useState(null)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let current = true
    walletAPI.get().then(({ data }) => { if (current) setWallet(data.wallet) })
      .catch(() => { if (current) setWallet(false) })
    return () => { current = false }
  }, [refresh])

  return <section className="rounded-2xl border border-gray-200 bg-white p-6 mb-10">
    <div className="flex justify-between gap-3 mb-4">
      <h2 className="font-bold">Your wallet</h2>
      <Link className="text-indigo-700 text-sm" to="/history" state={{ tab: 'transactions' }}>Payment history</Link>
    </div>
    {wallet === null ? 'Loading balance…' : wallet === false ?
      <button onClick={() => setRefresh(refresh + 1)}>Balance unavailable. Retry</button> :
      !wallet.enabled ? 'Credit charges are disabled.' : <>
        <div className="grid grid-cols-2 gap-4 text-slate-600 bg-slate-50 rounded-xl p-4">
          <p><strong className="block text-3xl text-indigo-700">{wallet.available}</strong>Available credits</p>
          <p><strong className="block text-3xl text-gray-900">{wallet.reserved}</strong>Reserved credits</p>
        </div>
        {wallet.plans.map(plan => <p className="mt-4 text-sm" key={plan._id}>
          <strong>{plan.planId}</strong> · {plan.limit - plan.used} of {plan.limit} {plan.activity} sessions remaining ·
          {' '}{new Date(plan.startsAt).toLocaleDateString()} to {new Date(plan.expiresAt).toLocaleString()}
        </p>)}
        <p className="text-sm mt-4 text-slate-600">Reserved credits are held during an activity. Failed activities release the hold.</p>
        {wallet.quotes && <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-indigo-700">Activity costs</summary>
          <dl className="mt-2 grid gap-2">
            {Object.entries({ ...activities, resumeInterview: 'Resume interview', jd: 'Job description interview' }).map(([key, label]) =>
              wallet.quotes[key] && <div key={key} className="flex justify-between gap-3"><dt>{label}</dt>
                <dd>{wallet.quotes[key].entitlement ? 'Included' : wallet.quotes[key].amount + ' credits'}</dd></div>)}
            <div className="flex justify-between"><dt>Curated practice</dt><dd>Free</dd></div>
          </dl>
        </details>}
        <Ledger />
      </>}
    {wallet?.legacy && <p className="mt-3 text-sm">Legacy premium access retained</p>}
  </section>
}
