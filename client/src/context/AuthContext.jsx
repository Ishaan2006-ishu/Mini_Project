import { useState, useEffect, useCallback } from 'react'
import { authAPI } from '../services/api'
import AuthContext from './useAuth'

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    try {
      localStorage.removeItem('mm_token')
      localStorage.removeItem('mm_user')
    } catch {
      // A blocked storage area should not prevent session restoration.
    }
    let active = true
    const unsubscribe = authAPI.session.subscribe(setSession)
    authAPI.session.refresh().catch(() => {}).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false; unsubscribe() }
  }, [])

  const login = useCallback((token, user) => {
    if (!token || !user?.id) throw Error('Sign-in response incomplete.')
    authAPI.session.login(token, user)
  }, [])

  const updateUser = useCallback(fields => {
    setSession(prev => prev && (!fields.id || fields.id === prev.user.id) ?
      { ...prev, user: { ...prev.user, ...fields } } : prev)
  }, [])

  return (
    <AuthContext.Provider value={{ user: session?.user, token: session?.token, loading,
      login, logout: authAPI.session.logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}
