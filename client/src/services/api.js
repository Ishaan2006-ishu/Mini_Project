import { createSession } from './session'
import axios from 'axios'
import { apiTarget } from './localConfig'

const apiBaseURL = apiTarget(import.meta.env.DEV, import.meta.env.VITE_API_BASE_URL)

const api = axios.create({
  baseURL: apiBaseURL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

const session = createSession(api)
const anonymous = { publicRequest: true }

export const authAPI = {
  session,
  google: data => api.post('/auth/google', data, data.link ? {} : anonymous),
  exportData: () => api.post('/auth/me/export'),
  requestDeletion: () => api.post('/auth/me/delete-request', { confirm: true }),
  adminUser: id => api.get('/admin/users/' + encodeURIComponent(id)),
  register:  (data)  => api.post('/auth/register', data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  login:     (data)  => api.post('/auth/login', data, anonymous),
  getMe:     ()      => api.get('/auth/me'),
  updateMe:   (data)  => api.patch('/auth/me', data),
}

export const sessionAPI = {
  topics: () => api.get('/topics'),
  revision: (saved, page) => api.get(saved ? '/questions/bookmarks' : '/practice/revision', { params: { page } }),
  bookmark: (id, questionId, value) => api.request({
    url: '/questions/' + id + ':' + questionId + '/bookmark', method: value ? 'post' : 'delete',
  }),
  getRoles:      ()            => api.get('/sessions/roles'),
  getConfig:     ()            => api.get('/sessions/config'),
  getHistory: params => api.get('/sessions/history', { params, timeout: 15000 }),
  summary: () => api.get('/analytics/summary', { timeout: 15000 }),
  exportReport: id => api.get('/reports/' + id + '/export', { timeout: 15000 }),
  retry: (id, body) => api.post('/reports/' + id + '/retry', body, { timeout: 15000 }),
  getSession:    (id)          => api.get(`/sessions/${id}`, { timeout: 15000 }),
  startSession:  (data)        => api.post('/sessions/start', data),
  saveAnswers: (id, answers, revision) => api.put(`/sessions/${id}/answers`, { answers, revision }, { timeout: 15000 }),
  submitSession: (id, answers, revision) => api.post(`/sessions/${id}/submit`, { answers, revision }, { timeout: 15000 }),
}

export const resumeAPI = {
  list: () => api.get('/resumes'),
  get: id => api.get('/resumes/' + id),
  download: id => api.get('/resumes/' + id + '?download=1', { responseType: 'blob' }),
  upload: (file, retain, onUploadProgress) => api.post('/resumes', file, { timeout: 60000, onUploadProgress, headers: {
    'Content-Type': file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' :
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'X-Resume-Name': encodeURIComponent(file.name), 'X-Retain-Original': String(retain),
  } }),
  edit: (id, data) => api.patch('/resumes/' + id, data),
  remove: (id, revision) => api.delete('/resumes/' + id, { data: { revision } }),
  analyze: (id, data) => api.post('/resumes/' + id + '/analyze', data, { timeout: 45000 }),
}

export const walletAPI = {
  get: () => api.get('/wallet'),
  ledger: params => api.get('/wallet/ledger', { params }),
};

export const planAPI = {
  getPlans: () => api.get('/billing/plans'),
}

export const companyAPI = {
  goal: data => api.post('/goals', data),
  publish: (slug, data) => api.patch('/admin/companies/' + slug, data),
  getCompanies: () => api.get('/companies'),
}

export const paymentAPI = {
  createOrder: (data) => api.post('/billing/orders', data),
  verifyPayment: (data) => api.post('/billing/verify', data),
  getTransactionHistory: () => api.get('/billing/transactions'),
  reconcile: id => api.post('/admin/payments/' + id + '/reconcile'),
  cancelTransaction: (transactionId) => api.post(`/payments/cancel-transaction/${transactionId}`),
}

export const interviewAPI = {
  control: (id, action, version) => api.post('/interview/' + id + '/' + action, { version }, { timeout: 35000 }),
  start: (data) => api.post('/interview/start', data, { timeout: 35000 }),
  respond: (id, data) => api.post(`/interview/${id}/respond`, data, { timeout: 35000 }),
  finish: (id, data) => api.post(`/interview/${id}/finish`, data, { timeout: 35000 }),
}

export default api

export const labAPI = {
  read: path => api.get('/lab/' + path).then(r => r.data),
  send: (path, body) => api.post('/lab/' + path, body, { timeout: 40000 }).then(r => r.data),
}
