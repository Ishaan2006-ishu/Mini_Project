export function readTheme() {
  try {
    const saved = window.localStorage.getItem('mockmate-theme')
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Storage may be unavailable in a private browser.
  }
  return window.matchMedia?.('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark'
}

export function applyTheme(theme, remember = false) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
    theme === 'light' ? '#f4ede7' : '#151110')
  if (remember) {
    try {
      window.localStorage.setItem('mockmate-theme', theme)
    } catch {
      // Keep the current choice for this page session.
    }
  }
}
