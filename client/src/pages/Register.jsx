import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authAPI } from '../services/api'
import toast from 'react-hot-toast'
import AuthLayout from '../components/AuthLayout'

const Register = () => {
  const navigate = useNavigate()
  const [form, setForm]     = useState({ name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const [showPw, setShowPw]   = useState(false)

  const validate = () => {
    const e = {}
    if (!form.name.trim() || form.name.trim().length < 2) e.name = 'Name must be at least 2 characters'
    if (!form.email || !/^[\w.-]+@[\w.-]+\.\w{2,}$/.test(form.email)) e.email = 'Enter a valid email'
    if (!form.password || form.password.length < 6) e.password = 'Password must be at least 6 characters'
    if (form.password !== form.confirm) e.confirm = 'Passwords do not match'
    return e
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) { setErrors(errs); return }
    setErrors({})
    setLoading(true)
    try {
      await authAPI.register({ name: form.name.trim(), email: form.email, password: form.password })
      toast.success('Account created! Please sign in.')
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed')
    } finally { setLoading(false) }
  }

  return (
    <AuthLayout register>
      <h2 className="text-3xl sm:text-4xl font-bold">Create your account</h2>
      <p className="text-sm text-gray-500 mt-2 mb-6">Get <strong className="text-[var(--mm-copper)]">100 free credits</strong> on your first sign-in.</p>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="full-name" className="block text-sm font-medium text-gray-700 mb-1.5">Full name</label>
          <input id="full-name" autoComplete="name" className={`input-field ${errors.name ? 'input-error' : ''}`} type="text"
            placeholder="Your full name" value={form.name}
            onChange={e => { setForm({ ...form, name: e.target.value }); setErrors({ ...errors, name: undefined }) }} />
          {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
        </div>
        <div>
          <label htmlFor="email-address" className="block text-sm font-medium text-gray-700 mb-1.5">Email address</label>
          <input id="email-address" autoComplete="email" className={`input-field ${errors.email ? 'input-error' : ''}`} type="email"
            placeholder="you@example.com" value={form.email}
            onChange={e => { setForm({ ...form, email: e.target.value }); setErrors({ ...errors, email: undefined }) }} />
          {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email}</p>}
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
          <div className="relative">
            <input id="password" autoComplete="new-password" className={`input-field pr-10 ${errors.password ? 'input-error' : ''}`}
              type={showPw ? 'text' : 'password'} placeholder="Min. 6 characters"
              value={form.password} onChange={e => { setForm({ ...form, password: e.target.value }); setErrors({ ...errors, password: undefined }) }} />
            <button type="button" aria-label={showPw ? "Hide passwords" : "Show passwords"} aria-pressed={showPw} onClick={() => setShowPw(!showPw)}
              className="absolute right-0 top-1/2 -translate-y-1/2 p-3 text-gray-400 hover:text-gray-600">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
          </div>
          {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password}</p>}
        </div>
        <div>
          <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 mb-1.5">Confirm password</label>
          <input id="confirm-password" autoComplete="new-password" className={`input-field ${form.confirm ? (form.confirm === form.password ? '!border-[var(--mm-success)]' : 'input-error') : errors.confirm ? 'input-error' : ''}`}
            type={showPw ? "text" : "password"} placeholder="Re-enter password" value={form.confirm}
            onChange={e => { setForm({ ...form, confirm: e.target.value }); setErrors({ ...errors, confirm: undefined }) }} />
          <p role="status" className={'text-xs mt-1 ' + (form.confirm && form.confirm === form.password ? 'text-green-700' : 'text-red-500')}>
            {form.confirm ? (form.confirm === form.password ? 'Passwords match' : 'Passwords do not match') : errors.confirm}
          </p>
        </div>
        <button type="submit" disabled={loading} className="btn-primary !mt-6">
          {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
          {loading ? 'Creating account...' : 'Create account'}
          {!loading && <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>}
        </button>
      </form>
    </AuthLayout>
  )
}
export default Register
