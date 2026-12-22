import axios from 'axios'
import { apiTarget } from './localConfig'

const apiBaseURL = apiTarget(import.meta.env.DEV, import.meta.env.VITE_API_BASE_URL)

const api = axios.create({
  baseURL: apiBaseURL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('mm_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const token = localStorage.getItem('mm_token')
    if (err.response?.status === 401 && token && err.config?.headers?.Authorization === `Bearer ${token}`) {
      localStorage.removeItem('mm_token')
      localStorage.removeItem('mm_user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export const authAPI = {
  register:  (data)  => api.post('/auth/register', data),
  verifyOtp: (data)  => api.post('/auth/verify-otp', data),
  resendOtp: (email) => api.post('/auth/resend-otp', { email }),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  login:     (data)  => api.post('/auth/login', data),
  getMe:     ()      => api.get('/auth/me'),
  updateMe:   (data)  => api.patch('/auth/me', data),
}

export const sessionAPI = {
  getRoles:      ()            => api.get('/sessions/roles'),
  getConfig:     ()            => api.get('/sessions/config'),
  getHistory:    ()            => api.get('/sessions/history'),
  getSession:    (id)          => api.get(`/sessions/${id}`, { timeout: 15000 }),
  startSession:  (data)        => api.post('/sessions/start', data),
  saveAnswers: (id, answers, revision) => api.put(`/sessions/${id}/answers`, { answers, revision }, { timeout: 15000 }),
  submitSession: (id, answers, revision) => api.post(`/sessions/${id}/submit`, { answers, revision }, { timeout: 15000 }),
}

export const planAPI = {
  getPlans: () => api.get('/plans'),
}

export const companyAPI = {
  getCompanies: () => api.get('/companies'),
}

export const paymentAPI = {
  createOrder: (data) => api.post('/payments/create-order', data),
  verifyPayment: (data) => api.post('/payments/verify', data),
  getTransactionHistory: () => api.get('/payments/transaction-history'),
  cancelTransaction: (transactionId) => api.post(`/payments/cancel-transaction/${transactionId}`),
}

export const interviewAPI = {
  start: (data) => api.post('/interview/start', data, { timeout: 35000 }),
  respond: (id, data) => api.post(`/interview/${id}/respond`, data, { timeout: 35000 }),
  finish: (id, data) => api.post(`/interview/${id}/finish`, data, { timeout: 35000 }),
}

export default api
