import { useState } from 'react'
import { applyTheme } from '../theme'

export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState(() => globalThis.document?.documentElement.dataset.theme || 'dark')
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next, true)
    setTheme(next)
  }

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
      onClick={toggle}
    >
      <span aria-hidden="true">{theme === 'dark' ? '◐' : '◑'}</span>
      <span className="theme-toggle-label">{theme === 'dark' ? 'Dark' : 'Light'}</span>
    </button>
  )
}
