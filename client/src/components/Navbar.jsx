import toast from 'react-hot-toast'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import Brand from './Brand'
import ThemeToggle from './ThemeToggle'

const Navbar = () => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(null)
  const menuOpen = open === 'account'
  const trigger = useRef(null)
  function toggle(event, name) {
    trigger.current = event.currentTarget
    setOpen(open === name ? null : name)
  }
  const menuRef = useRef(null)

  const links = [
    { to: '/dashboard',     label: 'Dashboard' },
    { to: '/interview-setup',   label: 'Interview Studio' },
    { to: '/resumes', label: 'Resume Studio' },
    { to: '/coach', label: 'AI Coach' },
    { to: '/full-mock', label: 'Full Mock' },
    { to: '/company-prep',  label: 'Company Prep' },
    { to: '/practice-zone', label: 'Practice Zone' },
    { to: '/premium',       label: 'Credits' },
    { to: '/history',       label: 'History' },
  ]

  const [dashboard, interview, resume, coach, mock, company, practice, credits, history] = links
  const tools = [resume, coach, mock, company]
  const navLink = ({ to, label }) => (
    <Link key={to} to={to} onClick={() => setOpen(null)}
      aria-current={pathname === to ? 'page' : undefined}
      className="workspace-link">{label}</Link>
  )

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(null)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    const escape = event => {
      if (event.key === 'Escape') {
        setOpen(null)
        trigger.current?.focus()
      }
    }
    if (open) document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <nav aria-label="Main" className="workspace-nav bg-white border-b border-slate-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3" ref={menuRef}>
        <Link to="/dashboard" onClick={() => setOpen(null)} className="no-underline"><Brand /></Link>

        <div className="hidden lg:flex items-center gap-1">
          {navLink(dashboard)}
          {navLink(interview)}
          {navLink(practice)}
          <div className="relative">
            <button className="workspace-link" aria-expanded={open === 'tools'}
              data-active={tools.some(link => link.to === pathname)}
              onClick={event => toggle(event, 'tools')}>
              Tools
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {open === 'tools' && <div className="absolute left-0 top-12 grid w-48 rounded-xl border border-gray-200 bg-white shadow-lg p-2">
              {tools.map(navLink)}
            </div>}
          </div>
          {navLink(history)}
          {navLink(credits)}
        </div>

        <div className="relative flex items-center gap-2">
          <ThemeToggle />
          <button
            aria-label="Account and navigation" aria-expanded={menuOpen}
            onClick={event => toggle(event, 'account')}
            className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-gray-100 transition-colors"
          >
            <span className="hidden min-[360px]:inline lg:!hidden font-semibold text-sm">Menu</span>
            <div className="w-7 h-7 bg-indigo-600 rounded-full flex items-center justify-center text-white text-xs font-bold">
              {user?.name?.[0]?.toUpperCase() || 'U'}
            </div>
            <span className="text-sm text-gray-700 font-medium hidden xl:block max-w-32 truncate">{user?.name}</span>
            <svg className={`hidden md:block text-gray-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-12 max-h-[75vh] overflow-y-auto w-60 max-w-[90vw] rounded-2xl border border-gray-200 bg-white shadow-lg py-2 z-50">
              <div className="px-4 py-2 border-b border-gray-100">
                <p className="text-sm font-semibold text-gray-900 truncate">{user?.name}</p>
                <p className="text-xs text-gray-500 truncate">{user?.email}</p>
              </div>
              <div className="lg:hidden">
                {links.map(({ to, label }) => <Link key={to} to={to} onClick={() => setOpen(null)}
                  aria-current={pathname === to ? 'page' : undefined}
                  className={`block px-4 py-2 text-sm ${pathname === to ? 'bg-indigo-50 text-indigo-600 font-semibold' : 'text-gray-700 hover:bg-gray-50'}`}>{label}</Link>)}
              </div>
              <button
                onClick={() => { setOpen(null); navigate('/profile') }}
                className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 ${pathname === '/profile' ? 'text-indigo-600 font-semibold' : 'text-gray-700'}`}
              >
                Profile
              </button>
              <button
                onClick={async () => {
                  setOpen(null)
                  try { await logout() }
                  catch { toast.error('Server logout unconfirmed. Clear site cookies before leaving a shared device.') }
                  navigate('/login', { replace: true })
                }}
                className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  )
}
export default Navbar
