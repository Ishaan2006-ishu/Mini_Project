import GoogleButton from '../components/GoogleButton'
import AuthExplore from '../components/AuthExplore'
import { useState, useCallback } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { authAPI } from '../services/api'
import { useAuth } from '../context/useAuth'
import toast from 'react-hot-toast'
import Brand from '../components/Brand'
import ThemeToggle from '../components/ThemeToggle'

const FEATURES = [
  'Practise questions for your target role.',
  'Choose easy, medium or hard questions.',
  'Review feedback after each interview.',
  'Get explanations for practice answers.',
  'Track your progress over time.',
]

const Login = () => {
  const { login, user, loading: restoring } = useAuth()
  const signedIn = useCallback(data => login(data.token, data.user), [login])
  const [form, setForm]       = useState({ email: '', password: '' })
  const [errors, setErrors]   = useState({})
  const [loading, setLoading] = useState(false)
  const [showPw, setShowPw]   = useState(false)

  if (restoring) return <p role="status" className="p-8">Checking your session...</p>
  if (user) return <Navigate replace to={user.onboarded ? '/dashboard' : '/onboarding'} />

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.email)    errs.email    = 'Email is required'
    if (!form.password) errs.password = 'Password is required'
    if (Object.keys(errs).length) { setErrors(errs); return }
    setErrors({})
    setLoading(true)
    try {
      const res = await authAPI.login(form)

      signedIn(res.data)
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message || 'Login failed'
      toast.error(errorMsg)
      setLoading(false)
    }
  }

  return (
    <div id="account" className="grid grid-cols-1 lg:grid-cols-2">
      {/* Left Panel */}
      <div className="auth-ember-panel hidden lg:flex flex-col justify-center px-14 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-[var(--mm-ember)]/5" />
        <div className="absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-[var(--mm-ember)]/5" />
        <div className="relative z-10 max-w-sm">
          <div className="flex items-center gap-3 mb-12">
            <Brand />
          </div>
          <p className="text-sm uppercase tracking-[0.28em] text-[var(--mm-copper)] mb-4">Ignite your potential.</p>
          <h1 className="font-bold text-5xl leading-[1.02] mb-5">Prepare with<br/>purpose.</h1>
          <p className="text-gray-500 text-sm leading-relaxed mb-10">
            AI-powered mock interviews tailored to your role. Get instant feedback and track your improvement.
          </p>
          {['Role-specific AI questions', 'Instant scoring & feedback', 'Track your progress', 'Free to get started'].map(f => (
            <div key={f} className="flex items-center gap-3 mb-3">
              <div className="w-5 h-5 bg-[var(--mm-surface-3)] text-[var(--mm-copper)] rounded-full flex items-center justify-center flex-shrink-0">
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M2 6l3 3 5-5"/></svg>
              </div>
              <span className="text-sm">{f}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Form */}
      <div className="flex items-center justify-center px-4 py-5 sm:px-6 sm:py-12 bg-gray-50">
        <div className="w-full min-w-0 max-w-md">
          <div className="flex items-center justify-between lg:justify-end mb-5 sm:mb-8">
            <span className="lg:hidden"><Brand /></span>
            <ThemeToggle />
          </div>

          <h2 className="text-2xl font-bold text-gray-900 mb-1">Sign in</h2>
          <p className="text-sm text-gray-500 mb-4 sm:mb-7">Welcome back! Sign in to continue.</p>

          {/* Feature Highlight Card */}
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[var(--mm-border)] bg-white p-4 sm:p-5">
            <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">MockMate Pro is ready</p>
              <div className="login-tips mt-1 grid text-sm leading-5 text-gray-500">
                {FEATURES.map((feature, index) => (
                  <p key={feature} className="col-start-1 row-start-1" style={{ animationDelay: index * 3 + 's' }}>
                    {feature}
                  </p>
                ))}
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
                <input id="password" autoComplete="current-password" className={`input-field pr-10 ${errors.password ? 'input-error' : ''}`}
                  type={showPw ? 'text' : 'password'} placeholder="Enter your password"
                  value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
                <button type="button" aria-label={showPw ? "Hide password" : "Show password"} onClick={() => setShowPw(!showPw)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 p-3 text-gray-400 hover:text-gray-600">
                  {showPw
                    ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  }
                </button>
              </div>
              {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password}</p>}
            </div>

            <button type="submit" disabled={loading} className="btn-primary !mt-6">
              {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <GoogleButton onSuccess={signedIn} />

          <div className="text-right mt-3">
            <Link to="/forgot-password" className="text-sm text-indigo-600 font-semibold hover:underline">
              Forgot password?
            </Link>
          </div>

          <p className="text-center text-sm text-gray-500 mt-6">
            Don't have an account?{' '}
            <Link to="/register" className="text-indigo-600 font-semibold hover:underline">Create one free</Link>
          </p>
          <a href="#explore" className="block text-sm text-center mt-5 text-gray-500 hover:underline">Explore MockMate & FAQs ↓</a>
        </div>
      </div>
      <AuthExplore />

    </div>
  )
}
export default Login
