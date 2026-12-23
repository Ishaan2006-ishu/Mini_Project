import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { authAPI } from '../services/api'
import { useAuth } from '../context/useAuth'
import Navbar from '../components/Navbar'
import GoogleButton from '../components/GoogleButton'
import AccountPrivacy from '../components/AccountPrivacy'
import AdminLookup from '../components/AdminLookup'
import toast from 'react-hot-toast'

const fields = [
  ['college', 'College or university', 'text', 160],
  ['education', 'Degree or education', 'text', 160],
  ['graduationYear', 'Graduation year', 'number'],
  ['skills', 'Skills (comma separated, up to 40)'],
  ['targetRole', 'Target role', 'text', 120],
  ['targetCompany', 'Target company', 'text', 120],
  ['targetDate', 'Preparation deadline', 'date'],
]

function Profile({ onboarding = false }) {
  const { user, updateUser } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(() => ({
    ...Object.fromEntries(fields.map(([key]) => [key, user[key] ?? ''])),
    name: user.name, skills: (user.skills || []).join(', '), preparationGoals: user.preparationGoals || '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const linked = useCallback(data => {
    updateUser(data.user)
    toast.success('Google account linked')
  }, [updateUser])

  async function save(event, skip) {
    event.preventDefault()
    if (!skip && form.name.trim().length < 2) return setError('Enter at least two characters for your name.')
    setSaving(true)
    setError('')
    try {
      const { data } = await authAPI.updateMe(skip ? { onboarded: true } : {
        ...form, name: form.name.trim(), onboarded: true,
        skills: form.skills.split(',').map(value => value.trim()).filter(Boolean),
        graduationYear: form.graduationYear === '' ? null : Number(form.graduationYear),
      })
      updateUser(data.user)
      toast.success(skip ? 'You can complete your profile later' : 'Profile updated')
      if (onboarding) navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save. Please retry.')
    } finally { setSaving(false) }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-gray-900">{onboarding ? 'Set up your profile' : 'Your profile'}</h1>
          <p className="text-sm text-gray-500 mt-1">Only your display name is required. You can change these details later.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="card p-6">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-2xl font-bold">
                {user?.name?.[0]?.toUpperCase() || 'U'}
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">{user?.name || 'User'}</h2>
                <p className="text-sm text-gray-500">{user?.email}</p>
                <div className="mt-2">
                  {user?.isPremium ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1 text-xs font-semibold border border-amber-200">
                      <span>⭐</span>
                      Legacy Premium Member
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-700 px-2.5 py-1 text-xs font-semibold border border-gray-200">
                      <span>•</span>
                      Account Profile
                    </span>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={event => save(event, false)} className="space-y-4">
              <div>
                <label htmlFor="display-name" className="block text-sm font-medium text-gray-700 mb-1.5">Display name</label>
                <input
                  id="display-name" required maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="input-field"
                  placeholder="Your name"
                />
              </div>

              {fields.map(([key, label, type, max]) => (
                <label key={key} className="block text-sm font-medium text-gray-700">
                  {label}
                  <input className="input-field mt-1" type={type || 'text'} maxLength={max}
                    min={type === 'number' ? 1900 : undefined} max={type === 'number' ? 2200 : undefined}
                    value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />
                </label>
              ))}
              <label className="block text-sm font-medium text-gray-700">Preparation goals
                <textarea className="input-field mt-1" maxLength={1000} rows={3} value={form.preparationGoals}
                  onChange={e => setForm({ ...form, preparationGoals: e.target.value })} />
              </label>
              {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Saving...' : onboarding ? 'Save and continue' : 'Save changes'}
              </button>
              {onboarding && <button className="ml-4 text-sm text-gray-600" type="button" disabled={saving}
                onClick={event => save(event, true)}>Skip for now</button>}
            </form>
          </div>

          <div className="space-y-4">
            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 mb-4">Account summary</h3>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-500">Email</span>
                  <span className="font-medium text-gray-900 text-right break-all">{user?.email}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-500">Legacy plan</span>
                  {user?.isPremium ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-xs font-semibold border border-amber-200">
                      ⭐ Premium
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-700 px-2 py-0.5 text-xs font-semibold border border-gray-200">
                      None
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-500">Joined</span>
                  <span className="font-medium text-gray-900">
                    {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                  </span>
                </div>
              </div>
            </div>

            <section className="card p-6 text-sm">
              <h2 className="font-semibold text-base mb-2">Sign-in methods</h2>
              <p className="capitalize">{user.role} account</p>
              <p className="text-gray-500 break-all">Account ID: {user.id}</p>
              {user.googleLinked ? <p>Google linked</p> : <GoogleButton link onSuccess={linked} />}
            </section>
            {!onboarding && <AccountPrivacy />}
            {!onboarding && user.role === 'admin' && <AdminLookup />}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Profile
