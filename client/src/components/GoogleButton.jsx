import { useEffect, useRef, useState } from 'react'
import { authAPI } from '../services/api'
import toast from 'react-hot-toast'

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
let sdk
function loadGoogle() {
  if (!sdk) sdk = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => {
      if (window.google?.accounts?.id) resolve(window.google.accounts.id)
      else script.onerror()
    }
    script.onerror = () => {
      sdk = null
      reject(Error('Google sign-in unavailable'))
    }
    document.head.appendChild(script)
  })
  return sdk
}

export default function GoogleButton({ onSuccess, link = false }) {
  const holder = useRef(null)
  const password = useRef(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!clientId) return
    let active = true
    let sending = false
    const container = holder.current
    loadGoogle().then(google => {
      if (!active) return
      google.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          if (!active || sending || !credential) return
          if (link && !password.current.value) return toast.error('Enter your current password first.')
          sending = true
          setBusy(true)
          try {
            const { data } = await authAPI.google(link ?
              { credential, link: true, password: password.current.value } : { credential })
            if (active) onSuccess(data)
          } catch (error) {
            if (active) toast.error(error.response?.data?.message || 'Google sign-in failed. Try again.')
          } finally {
            sending = false
            if (active) setBusy(false)
          }
        },
      })
      google.renderButton(container, { type: 'standard', text: 'continue_with', theme: 'outline' })
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false; container?.replaceChildren() }
  }, [link, onSuccess, retry])
  if (!clientId) return null
  return <div className="space-y-3 my-4">
    {link && <label className="block text-sm">Confirm your password, then choose the same email on Google.
      <input className="input-field mt-2" ref={password} type="password" autoComplete="current-password" />
    </label>}
    <div ref={holder} className={busy ? 'pointer-events-none opacity-50' : ''} />
    {busy && <p role="status">Checking Google account…</p>}
    {failed && <button type="button" onClick={() => { setFailed(false); setRetry(retry + 1) }}>Retry Google sign-in</button>}
  </div>
}
