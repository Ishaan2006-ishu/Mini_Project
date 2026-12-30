import GoogleButton from '../components/GoogleButton'
import AuthLayout from '../components/AuthLayout'
import { useState, useCallback } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { authAPI } from '../services/api'
import { useAuth } from '../context/useAuth'
import toast from 'react-hot-toast'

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
    <AuthLayout>
      <h2 className="text-3xl sm:text-4xl font-bold">Welcome back</h2>
      <div className="login-tips mt-2 mb-6 grid text-sm leading-5 text-gray-500">
        {FEATURES.map((feature, index) => (
          <p key={feature} className="col-start-1 row-start-1" style={{ animationDelay: index * 3 + 's' }}>
            {feature}
          </p>
        ))}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="email-address" className="block text-sm font-medium text-gray-700 mb-1.5">Email address</label>
          <input id="email-address" autoComplete="email" className={`input-field ${errors.email ? 'input-error' : ''}`} type="email"
            placeholder="you@example.com" value={form.email}
            onChange={e => { setForm({ ...form, email: e.target.value }); setErrors({ ...errors, email: undefined }) }} />
          {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email}</p>}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
            <Link to="/forgot-password" className="text-sm text-indigo-600 font-semibold hover:underline">Forgot password?</Link>
          </div>
          <div className="relative">
            <input id="password" autoComplete="current-password" className={`input-field pr-10 ${errors.password ? 'input-error' : ''}`}
              type={showPw ? 'text' : 'password'} placeholder="Enter your password"
              value={form.password} onChange={e => { setForm({ ...form, password: e.target.value }); setErrors({ ...errors, password: undefined }) }} />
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
          {!loading && <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>}
        </button>
      </form>
      <div className="auth-google"><GoogleButton onSuccess={signedIn} /></div>
    </AuthLayout>
  )
}
export default Login
