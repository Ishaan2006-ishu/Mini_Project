
// client/src/context/AuthContext.jsx
import { useState, useEffect } from 'react'
import { authAPI } from '../services/api'

import AuthContext from './useAuth'

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(() => localStorage.getItem('mm_token') || null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const fetchUser = async () => {
      if (!token) {
        setUser(null)
        setLoading(false)
        return
      }
      try {
        const res = await authAPI.getMe()
        if (!active) return
        if (res?.data?.user) {
          setUser(res.data.user)
        } else {
          logout()
        }
      } catch {
        // Token might be invalid or expired
        if (active) logout()
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchUser()
    return () => { active = false }
  }, [token])

  const login = (newToken, userData) => {
    if (!newToken) {
      throw new Error('Token is required for login')
    }
    localStorage.setItem('mm_token', newToken)
    if (userData) {
      localStorage.setItem('mm_user', JSON.stringify(userData))
      setUser(userData)
    }
    setToken(newToken)
  }

  const logout = () => {
    localStorage.removeItem('mm_token')
    localStorage.removeItem('mm_user')
    setToken(null)
    setUser(null)
  }

  const updateUser = (data) => {
    setUser((prev) => {
      const nextUser = { ...prev, ...data }
      localStorage.setItem('mm_user', JSON.stringify(nextUser))
      return nextUser
    })
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}
