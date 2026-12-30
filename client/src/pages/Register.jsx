import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authAPI } from '../services/api'
import toast from 'react-hot-toast'
import Brand from '../components/Brand'
import AuthExplore from '../components/AuthExplore'
import ThemeToggle from '../components/ThemeToggle'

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
    <div id="account" className="grid grid-cols-1 lg:grid-cols-2">
      <div className="auth-ember-panel hidden lg:flex flex-col justify-center px-14 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-[var(--mm-ember)]/5" />
        <div className="relative z-10 max-w-sm">
          <div className="flex items-center gap-3 mb-10">
            <Brand />
          </div>
          <p className="text-sm uppercase tracking-[0.28em] text-[var(--mm-copper)] mb-4">Ignite your potential.</p>
          <h1 className="font-bold text-5xl leading-[1.02] mb-5">Start practising<br/>smarter.</h1>
          <p className="text-gray-500 text-sm leading-relaxed mb-10">Create your free account and begin preparing for your dream job with AI-powered mock interviews.</p>
          {['Free account forever', 'AI questions for 10+ roles', 'Instant answer scoring', 'Session history & analytics'].map(f => (
            <div key={f} className="flex items-center gap-3 mb-3">
              <div className="w-5 h-5 bg-[var(--mm-surface-3)] text-[var(--mm-copper)] rounded-full flex items-center justify-center flex-shrink-0">
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M2 6l3 3 5-5"/></svg>
              </div>
              <span className="text-sm">{f}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-5 sm:px-6 sm:py-10 bg-gray-50">
        <div className="w-full min-w-0 max-w-md">
          <div className="flex items-center justify-between lg:justify-end mb-5 sm:mb-8">
            <span className="lg:hidden"><Brand /></span>
            <ThemeToggle />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-1">Create your account</h2>
          <p className="text-sm text-gray-500 mb-5 sm:mb-7">Join MockMate Pro — it's free.</p>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="full-name" className="block text-sm font-medium text-gray-700 mb-1.5">Full name</label>
              <input id="full-name" autoComplete="name" className={`input-field ${errors.name ? 'input-error' : ''}`} type="text"
                placeholder="Your full name" value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })} />
              {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="email-address" className="block text-sm font-medium text-gray-700 mb-1.5">Email address</label>
              <input id="email-address" autoComplete="email" className={`input-field ${errors.email ? 'input-error' : ''}`} type="email"
                placeholder="you@example.com" value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })} />
              {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email}</p>}
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
              <div className="relative">
                <input id="password" autoComplete="new-password" className={`input-field pr-10 ${errors.password ? 'input-error' : ''}`}
                  type={showPw ? 'text' : 'password'} placeholder="Min. 6 characters"
                  value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
                <button type="button" aria-label={showPw ? "Hide password" : "Show password"} onClick={() => setShowPw(!showPw)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 p-3 text-gray-400 hover:text-gray-600">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
              </div>
              {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password}</p>}
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 mb-1.5">Confirm password</label>
              <input id="confirm-password" autoComplete="new-password" className={`input-field ${errors.confirm ? 'input-error' : ''}`}
                type="password" placeholder="Re-enter password" value={form.confirm}
                onChange={e => setForm({ ...form, confirm: e.target.value })} />
              {errors.confirm && <p className="text-xs text-red-500 mt-1">{errors.confirm}</p>}
            </div>
            <button type="submit" disabled={loading} className="btn-primary !mt-6">
              {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              {loading ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            Already have an account?{' '}
            <Link to="/login" className="text-indigo-600 font-semibold hover:underline">Sign in</Link>
          </p>
          <a href="#explore" className="block text-sm text-center mt-5 text-gray-500 hover:underline">Explore MockMate & FAQs ↓</a>
        </div>
      </div>
      <AuthExplore />
    </div>
  )
}
export default Register
