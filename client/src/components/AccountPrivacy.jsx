import { useState } from 'react'
import { authAPI } from '../services/api'
import { useAuth } from '../context/useAuth'
import toast from 'react-hot-toast'

export default function AccountPrivacy() {
  const { user, updateUser } = useAuth()
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')

  async function run(action) {
    setBusy(action)
    setError('')
    try {
      if (action === 'export') {
        const { data } = await authAPI.exportData()
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
        const link = document.createElement('a')
        link.href = url
        link.download = 'mockmate-data.json'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
      } else {
        const { data } = await authAPI.requestDeletion()
        updateUser(data.user)
        toast.success('Deletion request recorded')
      }
    } catch {
      setError('Could not complete this request. Please retry.')
    } finally { setBusy('') }
  }

  return <section className="card p-6 space-y-4 text-sm">
    <h2 className="font-semibold text-base">Account privacy</h2>
    <p className="text-gray-600">Your profile is private to your account. Clear optional fields and save to remove them.
      Your download includes personal details, interview answers, feedback and transaction history. Keep it private.</p>
    <button disabled={!!busy} className="text-indigo-700 font-medium" onClick={() => run('export')}>
      {busy === 'export' ? 'Preparing download…' : 'Download my data (JSON)'}
    </button>
    <div className="border-t pt-4 space-y-3">
      {user.deletionRequestedAt ? <p role="status">Deletion requested on {new Date(user.deletionRequestedAt).toLocaleDateString()}. Pending review.</p> : <>
        <p>Request manual review for deletion. Your account stays active until reviewed. Payment records may need to be retained.</p>
        {confirm && <button disabled={!!busy} className="mr-4" onClick={() => setConfirm(false)}>Cancel</button>}
        <button disabled={!!busy} className="text-red-700 font-medium"
          onClick={() => confirm ? run('delete') : setConfirm(true)}>
          {busy === 'delete' ? 'Submitting…' : confirm ? 'Confirm deletion request' : 'Request account deletion'}
        </button>
      </>}
    </div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </section>
}
