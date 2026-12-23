import { useState } from 'react'
import { authAPI } from '../services/api'

export default function AdminLookup() {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function lookup(event) {
    event.preventDefault()
    const id = event.currentTarget.elements.account.value.trim()
    setBusy(true)
    setMessage('')
    try {
      const { data } = await authAPI.adminUser(id)
      const status = data.deletionRequestedAt ? 'Deletion requested ' + new Date(data.deletionRequestedAt).toLocaleString() : 'No deletion request'
      setMessage([data.id, data.role, status].join(' · '))
    } catch { setMessage('Account unavailable. Check the ID and your permissions.') }
    finally { setBusy(false) }
  }
  return <form className="card p-6 space-y-3" onSubmit={lookup}>
    <h2 className="font-semibold">Admin · Account status</h2>
    <label className="block text-sm">Account ID
      <input required name="account" className="input-field" pattern="[a-fA-F0-9]{24}" />
    </label>
    <button disabled={busy} className="text-indigo-700">{busy ? 'Checking…' : 'Check status'}</button>
    <p className="text-sm break-words" role="status">{message}</p>
  </form>
}
