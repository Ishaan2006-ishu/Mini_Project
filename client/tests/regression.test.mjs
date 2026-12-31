import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync, existsSync } from 'node:fs'
import process from 'node:process'
import { act, createElement as h } from 'react'
import { JSDOM } from 'jsdom'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { createSession } from '../src/services/session.js'
import axios from 'axios'
import Auth from '../src/context/useAuth.js'
import { apiTarget, testCheckoutKey } from '../src/services/localConfig.js'
import { readTheme, applyTheme } from '../src/theme.js'

assert.equal(process.permission?.has('net'), false, 'Use npm test')
const { transformWithOxc } = await import('vite')
// Compile only the components under test. No Vite server, env loader or HTTP client.
const modules = new Map()
for (const name of ['components/Navbar', 'components/Loader', 'components/ProtectedRoute',
  'components/Brand', 'components/ThemeToggle', 'components/PracticeLibrary', 'components/AuthExplore', 'components/AuthLayout',
  'components/GoogleButton', 'components/AdminLookup', 'components/AccountPrivacy',
  'components/PracticeActions', 'pages/Coach', 'pages/PracticeZone', 'pages/Session', 'pages/History', 'pages/Dashboard', 'pages/Profile', 'pages/Login', 'components/InterviewAnswer', 'components/InterviewReport', 'pages/Feedback',
  'context/AuthContext', 'pages/CompanyPrep', 'pages/InterviewSetup', 'pages/LiveInterview', 'pages/Register', 'pages/ForgotPassword', 'pages/ResumeStudio', 'pages/PracticeSelect', 'components/Wallet', 'pages/Premium']) {
  const url = new URL('../src/' + name + '.jsx', import.meta.url)
  const { code } = await transformWithOxc(readFileSync(url, 'utf8'), name + '.jsx',
    { jsx: { runtime: 'automatic' } })
  modules.set(url.href, code.replaceAll('import.meta.env.VITE_GOOGLE_CLIENT_ID', '"fixture"').replaceAll('import.meta.env.VITE_RAZORPAY_KEY_ID', '"rzp_test_fixture"'))
}
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../services/api') {
      return { shortCircuit: true, url: 'data:text/javascript,export default {}%3B export const sessionAPI={},authAPI={},interviewAPI={},companyAPI={},planAPI={},resumeAPI={},paymentAPI={},walletAPI={}' }
    }
    if (specifier.startsWith('.') && !specifier.endsWith('.jsx')) {
      const url = new URL(specifier, context.parentURL)
      if (modules.has(url.href + '.jsx')) return next(specifier + '.jsx', context)
      if (existsSync(new URL(url.href + '.js'))) return next(specifier + '.js', context)
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    if (modules.has(url)) return { shortCircuit: true, format: 'module', source: modules.get(url) }
    return next(url, context)
  },
})
const { default: Protected } = await import('../src/components/ProtectedRoute.jsx')
const { default: Dashboard } = await import('../src/pages/Dashboard.jsx')
const { default: History } = await import('../src/pages/History.jsx')
const { default: Feedback } = await import('../src/pages/Feedback.jsx')
const { default: Report } = await import('../src/components/InterviewReport.jsx')
const { default: Answer } = await import('../src/components/InterviewAnswer.jsx')
const { default: Companies } = await import('../src/pages/CompanyPrep.jsx')
const { default: Setup } = await import('../src/pages/InterviewSetup.jsx')
const { default: Live } = await import('../src/pages/LiveInterview.jsx')
const { default: Studio } = await import('../src/pages/ResumeStudio.jsx')
const { default: Coach } = await import('../src/pages/Coach.jsx')
const { default: coachApi } = await import('../services/api')
const { default: Zone } = await import('../src/pages/PracticeZone.jsx')
const { default: TestSession } = await import('../src/pages/Session.jsx')
const { default: Practice } = await import('../src/pages/PracticeSelect.jsx')
const { default: Premium } = await import('../src/pages/Premium.jsx')
const { default: Profile } = await import('../src/pages/Profile.jsx')
const { default: GoogleButton } = await import('../src/components/GoogleButton.jsx')
const { default: Login } = await import('../src/pages/Login.jsx')
const { default: Register } = await import('../src/pages/Register.jsx')
const { default: ForgotPassword } = await import('../src/pages/ForgotPassword.jsx')
const { default: Brand } = await import('../src/components/Brand.jsx')
const { default: ThemeToggle } = await import('../src/components/ThemeToggle.jsx')
const { AuthProvider } = await import('../src/context/AuthContext.jsx')
const { useMcqAttempt } = await import('../src/pages/useMcqAttempt.js')
const { sessionAPI, authAPI, interviewAPI, companyAPI, planAPI, resumeAPI, walletAPI, paymentAPI } = await import('../services/api')
hooks.deregister()

const page = (child, auth = { user: { name: 'Fixture' } }, entry = '/') =>
  render(h(MemoryRouter, { initialEntries: [entry] }, h(Auth.Provider, { value: auth }, child)))
const turn = { seq: 1, question: '<script>', answer: 'Example', score: 6 }
const report = extra => page(h(Report, { session: { turns: [turn], count: 5, ...extra } }))

test('brand lockup and Ember theme tokens stay accessible', () => {
  const html = render(h(Brand))
  assert.match(html, /mockmate-mark\.svg/)
  assert.match(html, /MockMate/)
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  assert.match(css, /--mm-background: #151110/)
  assert.match(css, /--mm-ember: #d65c45/)
  assert.match(css, /prefers-reduced-motion/)
})

test('protected content waits for authentication', () => {
  const child = h(Protected, null, 'private content')
  assert.doesNotMatch(page(child, {}), /private content/)
  assert.doesNotMatch(page(child, { loading: true, token: 'fixture' }), /private content/)
  assert.match(page(child, { token: 'fixture' }), /private content/)
})

test('feedback ignores a completed report from browser history pending owner verification', () => {
  const result = { _id: 'saved', completedAt: '2026-01-01', role: 'Previous account' }
  const html = page(h(Routes, null, h(Route, { path: '/feedback/:id', element: h(Feedback) })),
    {}, { pathname: '/feedback/saved', state: { result } })
  assert.match(html, /Loading feedback/)
  assert.doesNotMatch(html, /Previous account/)
})

test('partial reports escape transcript text and do not invent scores', () => {
  const html = report({ report: { partial: true, reason: 'Interrupted' } })
  assert.match(html, /Interrupted/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>|0\/10/)
})

test('stored feedback and legacy scores remain readable', () => {
  assert.match(report({ legacy: true }), /Saved score: 6/)
  const html = report({ overallScore: 8, report: { questionScores: [{ seq: 1, feedback: 'Evidence', score: 7 }] } })
  assert.match(html, /Evidence/)
  assert.match(html, /8\/10/)
})

test('typed answers remain available without browser speech support', t => {
  globalThis.window = {}
  t.after(() => { delete globalThis.window })
  const fallback = render(h(Answer, { turn }))
  assert.match(fallback, /textarea/)
  assert.doesNotMatch(fallback, /Use microphone/)
  globalThis.window.SpeechRecognition = class {}
  assert.match(render(h(Answer, { turn })), /Use microphone/)
})

test('development rejects remote API targets without changing production routing', () => {
  const remote = 'https://service.invalid/api'
  assert.equal(apiTarget(true, remote), '/api')
  assert.equal(apiTarget(true, '//service.invalid'), '/api')
  assert.equal(apiTarget(true, 'http://localhost:5800/api'), 'http://localhost:5800/api')
  assert.equal(apiTarget(false, remote), remote)
})

test('checkout requires a sandbox identifier', () => {
  const key = 'rzp_test_fixture'
  assert.ok(testCheckoutKey(key))
  assert.ok(!testCheckoutKey(undefined))
  assert.ok(!testCheckoutKey('other'))
})

async function mount(t, child, entry = '/') {
  const dom = new JSDOM('<main></main>', { url: 'https://fixture.invalid/' })
  Object.assign(globalThis, { window: dom.window, document: dom.window.document,
    localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true })
  const { createRoot } = await import('react-dom/client')
  const host = document.querySelector('main')
  const root = createRoot(host)
  t.after(async () => {
    await act(async () => root.unmount())
    dom.window.close()
    for (const key of ['window', 'document', 'localStorage', 'IS_REACT_ACT_ENVIRONMENT']) delete globalThis[key]
    for (const api of [coachApi, sessionAPI, authAPI, interviewAPI, companyAPI, planAPI, resumeAPI, walletAPI, paymentAPI]) {
      for (const key of Object.keys(api)) delete api[key]
    }
  })
  await act(async () => root.render(h(MemoryRouter, { initialEntries: [entry] }, child)))
  return host
}

test('Ember follows system preference until a choice is saved and tolerates blocked storage', async t => {
  const host = await mount(t, h(ThemeToggle))
  window.matchMedia = () => ({ matches: true })
  assert.equal(readTheme(), 'light')
  assert.equal(localStorage.getItem('mockmate-theme'), null)
  await act(async () => host.querySelector('button').click())
  assert.equal(document.documentElement.dataset.theme, 'light')
  assert.equal(localStorage.getItem('mockmate-theme'), 'light')
  window.matchMedia = () => ({ matches: false })
  assert.equal(readTheme(), 'light')
  Object.defineProperty(window, 'localStorage', { get() { throw Error('Blocked') } })
  assert.equal(readTheme(), 'dark')
  applyTheme('dark', true)
  assert.equal(document.documentElement.dataset.theme, 'dark')
})

test('both authentication screens offer theme selection, career examples and FAQs', () => {
  for (const screen of [Login, Register]) {
    const html = page(h(screen), { user: null })
    assert.match(html, /Switch to light theme/)
    assert.match(html, /companies\/zomato\.svg.*companies\/apple\.svg/s)
    assert.match(html, /Try a question/)
    assert.match(html, /100 free credits/)
    assert.match(html, /verified user count/)
    assert.equal(html.match(/<details/g).length, 6)
    const doc = new JSDOM(html).window.document
    const panel = doc.querySelector('.auth-ember-panel')
    assert.ok(panel.querySelector('.brand-lockup'))
    assert.ok(!panel.querySelector('.brand-inverse, [class*="text-white"], [stroke="white"]'))
    const footer = doc.querySelector('footer')
    assert.ok(footer.textContent.includes('© ' + new Date().getFullYear() + ' MockMate. All rights reserved.'))
    assert.ok(footer.querySelector('a[href="/forgot-password"]'))
    for (const link of footer.querySelectorAll('a[href^="#"]')) {
      assert.ok(doc.querySelector(link.hash))
    }
    assert.ok([...doc.querySelectorAll('form input')].every(input => input.labels.length === 1))
  }
})

test('password recovery offers theme selection and an associated email label', () => {
  const doc = new JSDOM(page(h(ForgotPassword), { user: null })).window.document
  assert.ok(doc.querySelector('[aria-label="Switch to light theme"]'))
  assert.equal(doc.querySelector('input').labels[0].textContent, 'Email address')
})

test('login tips share a content-sized row instead of a clipped single line', () => {
  const html = page(h(Login), { user: null })
  const tips = new JSDOM(html).window.document.querySelector('.login-tips')
  assert.equal(tips.children.length, 5)
  assert.ok([...tips.children].every(tip => tip.classList.contains('row-start-1') &&
    tip.classList.contains('col-start-1')))
  assert.ok(!tips.closest('.overflow-hidden'))
})

test('sample interview changes rounds and resets the hint without submitting the form', async t => {
  const host = await mount(t, h(Register))
  const preview = host.querySelector('[aria-label="Sample interview"]')
  await act(async () => buttonWith(preview, 'How to answer').click())
  assert.equal(preview.querySelector('#answer-tip').hidden, false)
  await act(async () => buttonWith(preview, 'HR').click())
  assert.match(preview.textContent, /disagreed/)
  assert.equal(preview.querySelector('#answer-tip').hidden, true)
  assert.doesNotMatch(host.textContent, /Email is required/)
})

test('public preview explains answers, resets on next and leaves the account form untouched', async t => {
  const host = await mount(t, h(Auth.Provider, { value: { user: null } }, h(Register)))
  const preview = host.querySelector('[aria-labelledby="try-title"]')
  const form = host.querySelector('form')
  assert.equal(host.querySelectorAll('.career-track ul:first-child img').length, 10)
  assert.equal(preview.querySelector('[role=status]').textContent, '')
  await act(async () => buttonWith(preview, 'Queue').click())
  assert.match(preview.textContent, /The answer is Stack/)
  await act(async () => buttonWith(preview, 'Next question').click())
  assert.equal(preview.querySelector('[role=status]').textContent, '')
  await act(async () => buttonWith(preview, '25%').click())
  assert.match(preview.textContent, /Correct!/)
  await act(async () => buttonWith(preview, 'Next question').click())
  await act(async () => buttonWith(preview, 'Start again').click())
  assert.ok(buttonWith(preview, 'Queue'))
  assert.ok(host.querySelector('form') === form)
})

test('resume studio disables uploads without private storage and scanner', async t => {
  resumeAPI.list = async () => ({ data: { uploads: false, versions: [] } })
  walletAPI.get = async () => ({ data: { wallet: { enabled: false } } })
  const host = await mount(t, h(Auth.Provider, { value: { user: { name: 'Student' } } }, h(Studio)))
  assert.match(host.textContent, /Uploads are disabled/)
  assert.equal(host.querySelector('input[type=file]'), null)
})

test('resume studio reviews a manual correction, selects, quotes, compares and deletes', async t => {
  const fields = { text: '', skills: '', projects: '', experience: '', education: '' }
  let resume = { id: 'abc', revision: 1, fields, name: 'fixture.pdf', quality: { readable: false, missing: ['skills'] } }
  resumeAPI.list = async () => ({ data: { versions: [{ _id: resume.id, name: resume.name }], ai: true, uploads: true } })
  resumeAPI.get = async () => ({ data: { resume } })
  resumeAPI.edit = async (id, patch) => {
    if (patch.fields) resume = { ...resume, fields: patch.fields, revision: 2, quality: { readable: true, missing: [] } }
    return { data: { resume } }
  }
  resumeAPI.analyze = t.mock.fn(async () => ({ data: { resume: { ...resume, analysis: {
    compared: true, compatibility: 71, rationale: '<script>test</script>', strengths: ['Project evidence'],
  } } } }))
  resumeAPI.remove = t.mock.fn(async () => ({}))
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available: 10, quotes: { resume: { amount: 10, version: 'v2' } } } } })
  const host = await mount(t, h(Auth.Provider, { value: { user: { name: 'Student' } } }, h(Studio)))
  const button = label => [...host.querySelectorAll('button')].find(b => b.textContent.includes(label))
  const change = async (index, value) => {
    const input = host.querySelectorAll('textarea')[index]
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
  }
  assert.ok(button('Analyze resume').disabled)
  assert.match(host.textContent, /paste the text manually/)
  await change(0, 'Synthetic resume JavaScript student')
  await act(async () => button('Save changes').click())
  await act(async () => button('Select for interviews').click())
  assert.match(host.textContent, /Interview selection/)
  await change(5, 'React job')
  await act(async () => button('Compare with job').click())
  const payload = resumeAPI.analyze.mock.calls[0].arguments[1]
  assert.equal(payload.quoteVersion, 'v2')
  assert.equal(payload.jobDescription, 'React job')
  assert.equal(payload.revision, 2)
  assert.ok(payload.requestKey)
  assert.match(host.textContent, /71% estimated match/)
  assert.match(host.textContent, /cannot predict ATS/)
  assert.equal(host.querySelector('script'), null)
  window.confirm = () => true
  await act(async () => button('Delete version').click())
  assert.deepEqual(resumeAPI.remove.mock.calls[0].arguments, ['abc', 2])
  assert.match(host.textContent, /No version open/)
})

test('activity quote blocks insufficient credit, refreshes and binds retries', async t => {
  sessionAPI.getRoles = async () => ({ data: { roles: ['Engineer'] } })
  sessionAPI.getConfig = async () => ({ data: { config: {} } })
  sessionAPI.startSession = t.mock.fn(async () => { throw Error('offline') })
  let available = 4
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available, quotes: { mcq: { amount: 5, version: 'v1' } } } } })
  const host = await mount(t, h(Auth.Provider, { value: { user: { name: 'Student' } } }, h(Practice)))
  const button = label => [...host.querySelectorAll('button')].find(b => b.textContent.includes(label))
  await act(async () => button('Engineer').click())
  assert.ok(button('Start Practice').disabled)
  available = 5
  await act(async () => button('Refresh cost').click())
  assert.match(host.textContent, /5 credits/)
  for (let i = 0; i < 2; i++) await act(async () => button('Start Practice').click())
  const [first, second] = sessionAPI.startSession.mock.calls.map(call => call.arguments[0])
  assert.equal(first.quoteVersion, 'v1')
  assert.ok(first.requestKey)
  assert.equal(first.requestKey, second.requestKey)
})

test('production wallet with no offers directs users to free practice without advertising checkout', async t => {
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available: 0, reserved: 0, plans: [], sandboxCheckout: false } } })
  planAPI.getPlans = async () => ({ data: { plans: [] } })
  const host = await mount(t, authenticated(h(Premium)))
  assert.doesNotMatch(host.textContent, /Razorpay sandbox|Test checkout/)
  assert.match(host.textContent, /Practise for free/)
})

test('checkout opens the stub only for the matching test account', async t => {
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available: 13, reserved: 5, plans: [] } } })
  walletAPI.ledger = async () => ({ data: { entries: [{ _id: 'item', type: 'reserve', available: 13, availableDelta: -5, reservedDelta: 5, createdAt: new Date() }], more: false } })
  const plan = { version: 'fixture-price', name: 'Fixture', planId: 'fixture', features: [], cta: 'Select fixture' }
  planAPI.getPlans = async () => ({ data: { plans: [plan] } })
  let keyId = 'rzp_test_different'
  paymentAPI.createOrder = t.mock.fn(async () => ({ data: { keyId, order: { id: 'fixture' }, plan } }))
  const host = await mount(t, h(Auth.Provider, { value: { user: { name: 'Student' } } }, h(Premium)))
  assert.match(host.textContent, /13Available credits/)
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Show credit history').click())
  assert.match(host.textContent, /Available -5/)
  const open = t.mock.fn()
  window.Razorpay = class {
    constructor(options) { this.open = () => open(options) }
    on() {}
  }
  const select = () => [...host.querySelectorAll('button')].find(b => b.textContent === plan.cta).click()
  await act(async () => select())
  assert.equal(open.mock.callCount(), 0)
  assert.match(host.querySelector('[role=alert]').textContent, /Check transaction history/)
  keyId = 'rzp_test_fixture'
  await act(async () => select())
  assert.equal(open.mock.callCount(), 1)
  assert.equal(host.querySelector('[role=alert]'), null)
  const [first, second] = paymentAPI.createOrder.mock.calls.map(call => call.arguments[0])
  assert.equal(first.version, plan.version)
  assert.ok(first.requestKey)
  assert.deepEqual(first, second)
  assert.equal(open.mock.calls[0].arguments[0].prefill.name, 'Student')
})

function sessionFixture(adapter) {
  const api = axios.create({ adapter })
  authAPI.session = createSession(api)
  return api
}

test('login uses memory and logout clears identity and revokes the cookie', async t => {
  let auth
  const paths = []
  sessionFixture(async config => {
    paths.push(config.url)
    if (config.url.includes('refresh')) throw Error('No cookie')
    return { data: {} }
  })
  await mount(t, h(AuthProvider, null, h(Auth.Consumer, null, value => { auth = value; return null })))
  await act(async () => auth.login('fixture', { id: 'a', name: 'Student' }))
  assert.equal(auth.user.name, 'Student')
  assert.equal(localStorage.getItem('mm_token'), null)
  await act(async () => auth.logout())
  assert.equal(auth.user, undefined)
  assert.deepEqual(paths, ['/auth/refresh', '/auth/logout'])
})

test('late refresh cannot replace a different signed-in account', async t => {
  let auth
  const pending = Promise.withResolvers()
  sessionFixture(() => pending.promise)
  await mount(t, h(AuthProvider, null, h(Auth.Consumer, null, value => { auth = value; return null })))
  await act(async () => auth.login('second', { id: 'b', name: 'Second' }))
  await act(async () => pending.resolve({ data: { user: { id: 'a', name: 'First' } } }))
  assert.equal(auth.user.name, 'Second')
})

test('simultaneous expired requests share one refresh and retry once', async () => {
  let rotations = 0
  const api = sessionFixture(async config => {
    if (config.url === '/auth/refresh') {
      rotations++
      return { data: { token: 'new', user: { id: 'a' } } }
    }
    if (config.headers.Authorization !== 'Bearer new') throw { config, response: { status: 401 } }
    return { data: 'ok' }
  })
  authAPI.session.login('old', { id: 'a' })
  await Promise.all([api.get('/one'), api.get('/two')])
  assert.equal(rotations, 1)
})

const student = { id: 'a', role: 'student', name: 'Fixture', skills: ['JS'], createdAt: '2026-01-01' }

test('Google linking needs password confirmation and sends the verified credential for server checks', async t => {
  let callback
  const onSuccess = t.mock.fn()
  authAPI.google = t.mock.fn(async () => ({ data: { user: student } }))
  const host = await mount(t, h(GoogleButton, { link: true, onSuccess }))
  window.google = { accounts: { id: {
    initialize(config) { callback = config.callback },
    renderButton() {},
  } } }
  await act(async () => document.querySelector('script[src*="accounts.google.com"]').onload())
  await act(async () => { await callback({ credential: 'synthetic' }) })
  assert.equal(authAPI.google.mock.callCount(), 0)
  host.querySelector('input').value = 'synthetic-only'
  await act(async () => { await callback({ credential: 'synthetic' }) })
  assert.equal(authAPI.google.mock.calls[0].arguments[0].link, true)
  assert.equal(onSuccess.mock.callCount(), 1)
})

test('restored first login goes to skippable onboarding', async t => {
  authAPI.updateMe = t.mock.fn(async () => ({ data: { user: student } }))
  const host = await mount(t, h(Auth.Provider, { value: { user: student, updateUser() {} } },
    h(Routes, null, h(Route, { path: '/', element: h(Login) }),
      h(Route, { path: '/onboarding', element: h(Profile, { onboarding: true }) }),
      h(Route, { path: '/dashboard', element: 'Ready' }))))
  assert.match(host.textContent, /Set up your profile/)
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Skip for now').click())
  assert.deepEqual(authAPI.updateMe.mock.calls[0].arguments[0], { onboarded: true })
  assert.equal(host.textContent, 'Ready')
})

test('profile saves skills and deletion requires separate confirmation', async t => {
  authAPI.updateMe = t.mock.fn(async () => ({ data: { user: student } }))
  authAPI.requestDeletion = t.mock.fn(async () => ({ data: { user: student } }))
  const host = await mount(t, h(Auth.Provider, { value: { user: student, updateUser() {} } }, h(Profile)))
  assert.doesNotMatch(host.textContent, /Check status/)
  await act(async () => host.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })))
  assert.deepEqual(authAPI.updateMe.mock.calls[0].arguments[0].skills, ['JS'])
  const click = label => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === label).click())
  await click('Request account deletion')
  assert.equal(authAPI.requestDeletion.mock.callCount(), 0)
  await click('Confirm deletion request')
  assert.equal(authAPI.requestDeletion.mock.callCount(), 1)
})

for (const duplicate of [false, true]) {
  test('direct signup ' + (duplicate ? 'keeps duplicate on form' : 'opens login'), async t => {
    authAPI.register = t.mock.fn(async () => {
      if (duplicate) throw Error('duplicate')
    })
    const host = await mount(t, h(Routes, null, h(Route, { path: '/', element: h(Register) }),
      h(Route, { path: '/login', element: 'Sign in here' })))
    const values = ['Student', 'student@example.invalid', 'fixture-only', 'fixture-only']
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    for (const [i, input] of [...host.querySelectorAll('input')].entries()) {
      await act(async () => {
        set.call(input, values[i])
        input.dispatchEvent(new window.Event('input', { bubbles: true }))
      })
    }
    assert.match(host.textContent, /Passwords match/)
    await act(async () => host.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })))
    assert.equal(authAPI.register.mock.callCount(), 1)
    if (duplicate) assert.ok(host.querySelector('form'))
    else assert.equal(host.textContent, 'Sign in here')
  })
}

for (const fail of [false, true]) {
  test('feedback owner read ' + (fail ? 'handles errors' : 'renders deadline grading'), async t => {
    sessionAPI.getSession = async () => {
      if (fail) throw Error('private fixture')
      return { data: { session: { completedAt: '2026-01-01', finalizedBy: 'deadline',
        questions: [{ isCorrect: true, userAnswer: 'A' }, {}], overallScore: 5 } } }
    }
    const host = await mount(t, h(Auth.Provider, { value: { user: {} } }, h(Feedback)))
    assert.match(host.textContent, fail ? /Unable to load feedback/ : /Time expired.*50%/)
    assert.doesNotMatch(host.textContent, /private fixture/)
  })
}

for (const expiry of [false, true]) {
  test('MCQ autosave, reconnect and ' + (expiry ? 'server expiry' : 'manual submit'), async t => {
    let current, saved = [], revision = 0, expired = false
    const attempt = { kind: 'mcq', serverNow: new Date(0), deadlineAt: new Date(60000) }
    sessionAPI.getSession = async () => ({ data: { session: {
      ...attempt, answerRevision: revision, answers: saved, completedAt: expired ? new Date() : null,
    } } })
    sessionAPI.saveAnswers = async (id, choices, version) => {
      assert.equal(version, revision)
      saved = choices
      return { data: { answerRevision: ++revision } }
    }
    sessionAPI.submitSession = t.mock.fn(async () => ({}))
    function Probe() {
      current = useMcqAttempt('fixture')
      return null
    }
    t.mock.timers.enable({ apis: ['setInterval'] })
    const host = await mount(t, h(Routes, null, h(Route, { path: '/', element: h(Probe) }),
      h(Route, { path: '/feedback/fixture', element: 'Report' })))
    await act(async () => current.choose('q1', 'A'))
    assert.deepEqual(saved, [{ questionId: 'q1', userAnswer: 'A' }])
    saved = [{ questionId: 'q1', userAnswer: 'B' }]
    revision++
    await act(async () => window.dispatchEvent(new window.Event('online')))
    assert.equal(current.answers.q1, 'B')
    if (expiry) {
      expired = true
      t.mock.method(performance, 'now', () => 1e9)
      await act(async () => t.mock.timers.tick(250))
      assert.equal(sessionAPI.submitSession.mock.callCount(), 0)
    } else {
      await act(async () => current.submit())
      assert.deepEqual(sessionAPI.submitSession.mock.calls[0].arguments, ['fixture', saved, revision])
    }
    assert.equal(host.textContent, 'Report')
  })
}

test('interview studio opens a company role without creating a session or order', async t => {
  companyAPI.getCompanies = async () => ({ data: { companies: [
    { name: 'Fixture', id: 'fixture', roles: [{ title: 'Engineer', level: 'Entry' }] },
  ] } })
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available: 40,
    quotes: { company: { amount: 30, version: 'fixture' } } } } })
  interviewAPI.start = t.mock.fn()
  const host = await mount(t, h(Auth.Provider, { value: { user: { name: 'Student' } } },
    h(Routes, null, h(Route, { path: '/', element: h(Companies) }),
      h(Route, { path: '/interview-setup', element: h(Setup) }))))
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent.includes('Configure')).click())
  assert.match(host.textContent, /General AI practice until a guide is selected/)
  assert.match(host.textContent, /Engineer at Fixture/)
  assert.match(host.textContent, /30 credits/)
  assert.equal(interviewAPI.start.mock.callCount(), 0)
})

test('interview studio enforces JD input and sends a versioned configuration without client pricing', async t => {
  sessionAPI.getRoles = async () => ({ data: { roles: ['Developer'] } })
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available: 0,
    quotes: { jd: { amount: 0, version: 'off' }, technical: { amount: 25, version: 'price' } } } } })
  interviewAPI.start = t.mock.fn(async () => ({ data: { success: true, session: { id: 'new' } } }))
  const host = await mount(t, h(Auth.Provider, { value: { user: { name: 'Student' } } },
    h(Routes, null, h(Route, { path: '/', element: h(Setup) }),
      h(Route, { path: '/live-interview/new', element: 'Session ready' }))))
  const button = label => [...host.querySelectorAll('button')].find(b => b.textContent.includes(label))
  for (const label of ['Developer', 'Fresher', 'Job description']) await act(async () => button(label).click())
  assert.ok(button('Start Live Interview').disabled)
  const jd = host.querySelector('textarea')
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(jd, 'Build web services')
    jd.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
  await act(async () => button('Start Live Interview').click())
  const config = interviewAPI.start.mock.calls[0].arguments[0]
  assert.equal(config.mode, 'jd')
  assert.equal(config.quoteVersion, 'off')
  assert.equal(config.durationMinutes, 20)
  assert.equal(config.channel, 'voice')
  assert.equal(config.jobDescription, 'Build web services')
  assert.ok(config.requestKey)
  assert.equal(config.amount, undefined)
  assert.match(host.textContent, /Session ready/)
})

test('interview studio reloads a paused session and resumes the same turn by version', async t => {
  const session = { kind: 'voice', state: 'paused', count: 5, version: 4, mode: 'hr', contractVersion: 1,
    turns: [{ seq: 1, question: 'First?' }], channel: 'text', durationMinutes: 10,
    serverNow: new Date(0), deadlineAt: new Date(60000), remainingMs: 50000, pauseUntil: new Date(300000) }
  sessionAPI.getSession = async () => ({ data: { session } })
  interviewAPI.control = t.mock.fn(async () => ({ data: { session: { ...session, state: 'active', version: 5 } } }))
  const host = await mount(t, h(Routes, null, h(Route, { path: '/:id', element: h(Live) })), '/item')
  assert.match(host.textContent, /Paused/)
  assert.ok(host.querySelector('textarea').disabled)
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Resume interview').click())
  assert.deepEqual(interviewAPI.control.mock.calls[0].arguments, ['item', 'resume', 4])
  assert.equal(host.querySelector('textarea').disabled, false)
  assert.match(host.textContent, /First\?/)
})

test('resumed interview retries only the saved answer and finishes by version', async t => {
  const session = { kind: 'voice', state: 'evaluating', count: 5, version: 3,
    pendingKey: 'fixture-key', turns: [{ ...turn, answerMode: 'text' }],
    serverNow: new Date(0), deadlineAt: new Date(60000) }
  sessionAPI.getSession = async () => ({ data: { session } })
  interviewAPI.respond = t.mock.fn(async () => ({ data: { session: { ...session, state: 'ready', version: 5 } } }))
  interviewAPI.finish = t.mock.fn(async () => ({ data: { session: { ...session, completedAt: new Date() } } }))
  const host = await mount(t, h(Routes, null, h(Route, { path: '/:id', element: h(Live) }),
    h(Route, { path: '/feedback/item', element: 'Report' })), '/item')
  await act(async () => host.querySelector('button').click())
  assert.deepEqual(interviewAPI.respond.mock.calls[0].arguments, ['item',
    { seq: 1, answer: 'Example', answerMode: 'text', requestKey: 'fixture-key' }])
  await act(async () => host.querySelector('button').click())
  assert.deepEqual(interviewAPI.finish.mock.calls[0].arguments, ['item', { version: 5 }])
  assert.equal(host.textContent, 'Report')
})

test('speech ends in editable review, only manual submission sends the transcript', async t => {
  let rec
  const sent = t.mock.fn()
  function Voice() {
    window.SpeechRecognition = class {
      start() { rec = this }
      stop() { this.onend() }
      abort() {}
    }
    return h(Answer, { turn, onSend: sent })
  }
  const host = await mount(t, h(Voice))
  const click = text => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === text).click())
  await click('Use microphone')
  await act(async () => rec.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Example' } }] }))
  await click('Done speaking')
  assert.equal(sent.mock.callCount(), 0)
  assert.equal(host.querySelector('textarea').value, 'Example')
  assert.equal(host.querySelector('textarea').disabled, false)
  await click('Send answer')
  assert.equal(sent.mock.calls[0].arguments[0].answerMode, 'voice')
})

test('microphone denial leaves text enabled and retry releases its track', async t => {
  const stop = t.mock.fn()
  let denied = true
  function Voice() {
    window.navigator.mediaDevices = { getUserMedia: async () => {
      if (denied) throw { name: 'NotAllowedError' }
      return { getTracks: () => [{ stop }] }
    } }
    return h(Answer, { turn })
  }
  const host = await mount(t, h(Voice))
  await act(async () => host.querySelector('button').click())
  assert.match(host.textContent, /Permission denied/)
  assert.equal(host.querySelector('textarea').disabled, false)
  denied = false
  await act(async () => host.querySelector('button').click())
  assert.equal(stop.mock.callCount(), 1)
})

for (const available of [100, 0]) test('dashboard shows the correct wallet action at ' + available + ' credits', async t => {
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available, welcomeCredits: 100, reserved: 0 } } })
  sessionAPI.getHistory = async () => ({ data: { sessions: [] } })
  sessionAPI.summary = async () => ({ data: { total: 0, topRoles: [], difficultyCounts: {}, series: [] } })
  const host = await mount(t, h(Auth.Provider, { value: { user: {} } }, h(Dashboard)))
  const main = host.querySelector('main')
  assert.match(main.textContent, available ? /100 free welcome credits/ : /question library is still free/)
  assert.equal(main.querySelector('a[href="/premium"]').textContent, available ? 'View wallet' : 'View credit packs')
})

test('dashboard uses the complete summary and switches comparison groups without mixing skills', async t => {
  walletAPI.get = async () => { throw Error('offline') }
  const group = { mode: 'hr', difficulty: 'hard', role: 'Developer', count: 24, average: 6.5, best: 9,
    skills: [{ label: 'Behavioral reasoning', average: 6, count: 23 }], trend: [{ completedAt: new Date().toISOString(), score: 8 }],
    distribution: { good: 24, average: 0, poor: 0, excellent: 0 } }
  sessionAPI.summary = async () => ({ data: { total: 25, topRoles: [], difficultyCounts: { easy: 0, medium: 0, hard: 25 },
    series: [group, { ...group, mode: 'mcq', count: 2, average: 8, skills: [], trend: [...group.trend, ...group.trend] }] } })
  sessionAPI.getHistory = async () => ({ data: { sessions: [] } })
  const host = await mount(t, h(Auth.Provider, { value: { user: {} } }, h(Dashboard)))
  assert.equal(host.querySelector('dl dt').textContent, 'Scored sessions')
  assert.equal(host.querySelector('dl dd').textContent, '25')
  assert.match(host.querySelector('.score-ring').textContent, /8 \/ 10/)
  const tools = host.querySelector('nav button[aria-expanded]')
  await act(async () => tools.click())
  assert.ok(host.querySelector('nav a[href="/coach"]'))
  await act(async () => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' })))
  assert.equal(document.activeElement, tools)
  assert.equal(tools.getAttribute('aria-expanded'), 'false')
  assert.match(host.textContent, /Behavioral reasoning/)
  const select = host.querySelector('select')
  await act(async () => {
    select.value = '1'
    select.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  assert.match(host.textContent, /MCQ accuracy/)
  assert.equal(host.querySelector('.score-ring'), null)
  assert.equal(host.querySelectorAll('ol li').length, 2)
  assert.doesNotMatch(host.textContent, /Behavioral reasoning/)
})

test('history requests another server page and resets pagination on mode change', async t => {
  const calls = []
  sessionAPI.getHistory = async query => {
    calls.push(query)
    return { data: { sessions: [], hasMore: true } }
  }
  paymentAPI.getTransactionHistory = async () => ({ data: {} })
  const host = await mount(t, h(Auth.Provider, { value: { user: {} } }, h(History)))
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Next').click())
  assert.equal(calls.at(-1).page, 2)
  const select = host.querySelector('select')
  await act(async () => {
    select.value = 'hr'
    select.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  assert.equal(calls.at(-1).mode, 'hr')
  assert.equal(calls.at(-1).page, 1)
})

test('report retry shows the saved practice separately and keeps missing skills unscored', async t => {
  const session = { _id: 'saved', state: 'completed', turns: [turn], count: 1, overallScore: 5, report: {
    skills: [{ label: 'Clarity', score: null, reasoning: 'Too little evidence' }],
    questionScores: [{ seq: 1, score: 5, evidence: 'Example', suggestedAnswer: 'Give details' }],
  } }
  sessionAPI.retry = t.mock.fn(async (id, body) => ({ data: { retry: body } }))
  const host = await mount(t, h(Auth.Provider, { value: { user: {} } }, h(Report, { session })))
  assert.match(host.textContent, /Missing evidence/)
  const field = host.querySelector('textarea')
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, 'Revised example')
    field.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Save retry').click())
  assert.match(host.textContent, /Attempt 1.*Revised example/)
  assert.match(host.textContent, /5\/10/)
  assert.equal(sessionAPI.retry.mock.calls[0].arguments[1].seq, 1)
})

test('silence ends recognition without submitting and a late permission grant releases the stream', async t => {
  let rec, resolvePermission
  const stop = t.mock.fn()
  const sent = t.mock.fn()
  function Voice() {
    window.navigator.mediaDevices = { getUserMedia: () => new Promise(resolve => { resolvePermission = resolve }) }
    window.SpeechRecognition = class {
      start() { rec = this }
      stop() { this.onend() }
    }
    return h(Answer, { turn, onSend: sent })
  }
  const host = await mount(t, h(Voice))
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const click = text => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === text).click())
  await click('Use microphone')
  await act(async () => rec.onresult({ results: [{ 0: { transcript: 'Draft' } }] }))
  await act(async () => t.mock.timers.tick(1800))
  assert.equal(host.querySelector('textarea').disabled, false)
  assert.equal(sent.mock.callCount(), 0)
  await click('Test microphone')
  await act(async () => t.mock.timers.tick(15000))
  await act(async () => resolvePermission({ getTracks: () => [{ stop }] }))
  assert.equal(stop.mock.callCount(), 1)
  assert.equal(host.querySelector('textarea').value, 'Draft')
})

test('legacy MCQ details with no grading metadata do not imply a zero score or grade', async t => {
  sessionAPI.getSession = async () => ({ data: { session: { completedAt: '2026-01-01',
    kind: 'mcq', questions: [{ questionText: 'Old question', feedback: 'Old feedback' }] } } })
  const host = await mount(t, h(Auth.Provider, { value: { user: {} } },
    h(Routes, null, h(Route, { path: '/:id', element: h(Feedback) }))), '/old')
  assert.match(host.textContent, /Old feedback/)
  assert.match(host.textContent, /Score unavailable/)
  assert.doesNotMatch(host.textContent, /Grade F|0%|0\/10/)
})

const authenticated = child => h(Auth.Provider, { value: { user: { name: 'Fixture' } } }, child)
const buttonWith = (host, text) => [...host.querySelectorAll('button')].find(b => b.textContent.includes(text))
const topicData = { daily: 'DSA', topics: [{ category: 'Technical', topic: 'DSA',
  prompts: { easy: ['First prompt', 'Second prompt'], medium: ['Third', 'Fourth'] } }] }

test('company guide saves owner checklist and launches targeted free practice without a wallet quote', async t => {
  const guide = { reviewed: '2026-01-01', source: 'https://example.org', topics: ['DSA'],
    guidance: 'Check the invitation', template: 'Practice scenario', preparation: 'Trace an example' }
  companyAPI.getCompanies = async () => ({ data: { companies: [{ id: 'fixture', slug: 'fixture', name: 'Fixture',
    roles: [{ title: 'Engineer', status: 'published', guide }] }] } })
  companyAPI.goal = t.mock.fn(async body => ({ data: { goals: [body], revision: body.revision + 1 } }))
  walletAPI.get = async () => { throw Error('offline') }
  sessionAPI.topics = async () => ({ data: topicData })
  sessionAPI.startSession = t.mock.fn(async () => ({ data: { session: { id: 'new' } } }))
  const host = await mount(t, authenticated(h(Routes, null, h(Route, { path: '/', element: h(Companies) }),
    h(Route, { path: '/practice-zone', element: h(Zone) }), h(Route, { path: '/session/new', element: 'Started' }))))
  assert.match(host.textContent, /Check the invitation/)
  assert.doesNotMatch(host.textContent, /Manage guide/)
  await act(async () => buttonWith(host, 'Save goal').click())
  await act(async () => host.querySelector('input[type=checkbox]').click())
  assert.deepEqual(companyAPI.goal.mock.calls[1].arguments[0].completed, ['review'])
  await act(async () => buttonWith(host, 'Practise DSA').click())
  assert.match(host.textContent, /First prompt/)
  assert.equal(sessionAPI.startSession.mock.callCount(), 0)
  await act(async () => buttonWith(host, 'Start free').click())
  const config = sessionAPI.startSession.mock.calls[0].arguments[0]
  assert.equal(config.company, 'Fixture')
  assert.equal(config.role, 'Engineer')
  assert.equal(config.source, 'curated')
  assert.equal(config.untimed, true)
  assert.equal(config.topic, 'DSA')
  assert.match(host.textContent, /Started/)
})

test('library shows progress, starts only new prompts and supports targeted review without AI', async t => {
  const statuses = ['new','review','new','solved','new','new','new','new','new','new']
  const easy = statuses.map((status,i) => ({ id: 'id'+i, status, chapter: i < 2 ? 'Basics' : 'Trees' }))
  sessionAPI.topics = async () => ({ data: { daily:'DSA', topics:[{ topic:'DSA', category:'Technical',
    prompts:{easy:easy.map(q => 'Prompt '+q.id)}, progress:{easy} }] } })
  companyAPI.getCompanies = async () => ({ data:{companies:[]} })
  walletAPI.get = async () => { throw Error('offline') }
  sessionAPI.startSession = t.mock.fn(async () => { throw Error('offline') })
  const host = await mount(t, authenticated(h(Zone)))
  assert.match(host.textContent,/50% accuracy/)
  await act(async()=>buttonWith(host,'Practice 5 new').click())
  const config = sessionAPI.startSession.mock.calls[0].arguments[0]
  assert.equal(config.source,'curated')
  assert.equal(config.count,5)
  assert.deepEqual(config.selection,['id0','id2','id4','id5','id6'])
  await act(async()=>host.querySelector('[aria-label="Select Prompt id3"]').click())
  await act(async()=>host.querySelector('[aria-label="Select Prompt id6"]').click())
  await act(async()=>buttonWith(host,'Practice 2 selected').click())
  assert.deepEqual(sessionAPI.startSession.mock.calls[1].arguments[0].selection,['id3','id6'])
  await act(async()=>buttonWith(host,'Review 1 mistake').click())
  assert.equal(buttonWith(host,'Practice 2 selected'), undefined)
  const select = host.querySelector('[aria-label="Question status"]')
  await act(async()=>{select.value='review';select.dispatchEvent(new window.Event('change',{bubbles:true}))})
  assert.doesNotMatch(host.textContent,/Prompt id0/)
  await act(async()=>host.querySelector('[aria-label="Practice Prompt id1"]').click())
  assert.deepEqual(sessionAPI.startSession.mock.calls[2].arguments[0].selection,['id1'])
})

test('practice topic search includes chapters and stays available in the responsive topic list', async t => {
  const topic = (name, chapter) => ({ topic:name, category:'Technical', prompts:{easy:['Prompt '+name]},
    progress:{easy:[{id:name, status:'new', chapter}]} })
  sessionAPI.topics = async () => ({ data: { daily:'DSA', topics:[topic('DSA','Trees'), topic('DBMS','Queries')] } })
  companyAPI.getCompanies = async () => ({ data:{companies:[]} })
  walletAPI.get = async () => { throw Error('offline') }
  const host = await mount(t, authenticated(h(Zone)))
  assert.ok(host.querySelector('[aria-label="Search questions, topics or chapters"]'))
  assert.equal(host.querySelector('[aria-label="Choose topic"]'), null)
  const search = host.querySelector('[aria-label="Search questions, topics or chapters"]')
  const setSearch = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  await act(async () => {
    setSearch.call(search, 'Queries')
    search.dispatchEvent(new window.Event('input', { bubbles:true }))
  })
  assert.ok(buttonWith(host, 'DBMS'))
  assert.ok(!buttonWith(host, 'DSA'))
  await act(async () => buttonWith(host, 'DBMS').click())
  assert.ok([...host.querySelectorAll('h2')].some(heading => heading.textContent === 'DBMS'))
  await act(async () => {
    setSearch.call(search, 'prompt dsa')
    search.dispatchEvent(new window.Event('input', { bubbles:true }))
  })
  await act(async () => buttonWith(host, 'DSA · easy').click())
  assert.ok(host.querySelector('[aria-label="Practice Prompt DSA"]'))
  assert.match(host.textContent, /Results for/)
})

test('AI topic setup binds timing, difficulty and count to the displayed quote', async t => {
  walletAPI.get = async () => ({ data: { wallet: { enabled: true, available: 10, quotes: { mcq: { amount: 5, version: 'fixture' } } } } })
  sessionAPI.topics = async () => ({ data: topicData })
  sessionAPI.startSession = t.mock.fn(async () => { throw Error('offline') })
  companyAPI.getCompanies = async () => ({ data: { companies: [] } })
  const host = await mount(t, authenticated(h(Zone)))
  await act(async()=>buttonWith(host,'Custom test').click())
  for (const [index, value] of [[1, 'ai'], [2, 'medium'], [3, '10'], [4, '15']]) {
    const select = host.querySelectorAll('fieldset select')[index]
    await act(async () => {
      select.value = value
      select.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
  }
  assert.match(host.textContent, /5 credits/)
  await act(async () => buttonWith(host, 'Start AI').click())
  const config = sessionAPI.startSession.mock.calls[0].arguments[0]
  assert.equal(config.durationMinutes, 15)
  assert.equal(config.count, 10)
  assert.equal(config.difficulty, 'medium')
  assert.equal(config.quoteVersion, 'fixture')
  assert.match(host.textContent, /Could not start/)
})

test('untimed test accepts saved answers without entering fullscreen', async t => {
  sessionAPI.getSession = async () => ({ data: { session: { kind: 'mcq', untimed: true, answerRevision: 0,
    answers: [], questions: [{ questionId: 'q1', questionText: 'Choose one', options: ['A. First', 'B. Second'] }] } } })
  sessionAPI.saveAnswers = t.mock.fn(async () => ({ data: { answerRevision: 1 } }))
  const host = await mount(t, authenticated(h(Routes, null, h(Route, { path: '/:id', element: h(TestSession) }))), '/attempt')
  assert.match(host.textContent, /Untimed/)
  await act(async () => buttonWith(host, 'A. First').click())
  assert.deepEqual(sessionAPI.saveAnswers.mock.calls[0].arguments, ['attempt', [{ questionId: 'q1', userAnswer: 'A' }], 0])
})

test('revision actions reference saved questions and never resubmit earlier answers', async t => {
  sessionAPI.topics = async () => ({ data: topicData })
  walletAPI.get = async () => ({ data: { wallet: { enabled: false } } })
  sessionAPI.revision = async () => ({ data: { questions: [{ sessionId: 'saved', questionId: 'q1',
    options: ['A. One'], questionText: 'Old prompt', explanation: 'Explanation', correctAnswer: 'A', userAnswer: 'B' }] } })
  sessionAPI.bookmark = t.mock.fn(async () => ({ data: { bookmarked: true } }))
  sessionAPI.startSession = t.mock.fn(async () => { throw Error('offline') })
  companyAPI.getCompanies = async () => ({ data: { companies: [] } })
  const host = await mount(t, authenticated(h(Zone)))
  await act(async () => buttonWith(host, 'Incorrect answers').click())
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Bookmark').click())
  assert.deepEqual(sessionAPI.bookmark.mock.calls[0].arguments, ['saved', 'q1', true])
  await act(async () => buttonWith(host, 'Retry question').click())
  const retry = sessionAPI.startSession.mock.calls[0].arguments[0]
  assert.equal(retry.retryOf, 'saved')
  assert.equal(retry.questionId, 'q1')
  assert.equal(retry.userAnswer, undefined)
  assert.equal(retry.correctAnswer, undefined)
})

test('voice mode introduces the round, waits for microphone activation and explicit submission', async t => {
  let rec, speech
  const sent = t.mock.fn()
  const Recognition = class {
    start() { rec = this }
    stop() { this.onend() }
    abort() {}
  }
  function Voice() {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    window.SpeechRecognition = Recognition
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    window.speechSynthesis = { speak(value) { speech = value }, cancel() {} }
    return h(Answer, { turn, onSend: sent, automatic: true, channel: 'voice', onManual() {} })
  }
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = await mount(t, h(Voice))
  await act(async () => t.mock.timers.tick(200))
  assert.match(speech.text, /Welcome to MockMate/)
  assert.equal(rec, undefined)
  await act(async () => speech.onend())
  assert.equal(rec, undefined)
  const click = label => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === label).click())
  await click('Use microphone')
  await act(async () => rec.onresult({ results: [{ isFinal: true, 0: { transcript: 'I tested retries' } }] }))
  await act(async () => t.mock.timers.tick(1800))
  await act(async () => rec.onend())
  assert.equal(sent.mock.callCount(), 0)
  await click('Resume speaking')
  await act(async () => rec.onresult({ results: [{ isFinal: false, 0: { transcript: 'twice' } }] }))
  await click('Done speaking')
  await click('Send answer')
  await click('Send answer')
  assert.equal(sent.mock.callCount(), 1)
  assert.equal(sent.mock.calls[0].arguments[0].answer, 'I tested retries twice')
})

test('interruption cancels narration and keeps interim speech editable after an error', async t => {
  let rec, speech
  const sent = t.mock.fn()
  const abort = t.mock.fn()
  const Recognition = class {
    start() { rec = this }
    abort() { abort() }
  }
  function Voice() {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    window.SpeechRecognition = Recognition
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    window.speechSynthesis = { speak(value) { speech = value }, cancel() {} }
    return h(Answer, { turn, onSend: sent, automatic: true, channel: 'voice', onManual() {} })
  }
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = await mount(t, h(Voice))
  await act(async () => t.mock.timers.tick(200))
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Interrupt and answer').click())
  const original = rec
  await act(async () => speech.onend())
  assert.equal(rec, original)
  await act(async () => rec.onresult({ results: [{ isFinal: false, 0: { transcript: 'Keep this draft' } }] }))
  await act(async () => rec.onerror({ error: 'network' }))
  await act(async () => rec.onend())
  await act(async () => t.mock.timers.tick(60000))
  assert.equal(abort.mock.callCount(), 1)
  assert.equal(sent.mock.callCount(), 0)
  assert.equal(host.querySelector('textarea').value, 'Keep this draft')
  assert.equal(host.querySelector('textarea').disabled, false)
})

test('coach suggests a free first assessment without inventing results',async t=>{
  walletAPI.get=async()=>({data:{wallet:{enabled:false}}})
  coachApi.get=async()=>({data:{defaults:{role:'Tester'},completed:[],messages:[],
    info:{recent:[],weak:[],skills:[],matches:[],total:0}}})
  const host=await mount(t,authenticated(h(Coach)))
  assert.equal(host.querySelector('[name=role]').value,'Tester')
  assert.match(host.textContent,/No scored evidence yet/)
  assert.match(host.textContent,/Generate plan/)
  assert.doesNotMatch(host.textContent,/Coding Lab/)
  assert.ok(host.querySelector('a[href="/practice-zone"]'))
})
test('coach tasks use saved revision and expose only confirmed progress',async t=>{
  const today=new Intl.DateTimeFormat('sv-SE').format(new Date())
  const task={id:'task1',kind:'practice',title:'Review APIs',date:today,minutes:15,topic:'APIs'}
  const data={id:'plan',revision:2,completed:[],messages:[],today,
    active:{config:{role:'Tester',deadline:today,goal:'Learn APIs',minutes:15},advice:{guidance:'Build an example.',interview:'APIs'},
      stamp:'new',start:today,tasks:[task],version:1},
    info:{stamp:'new',recent:[],weak:[],skills:[],matches:[],total:0}}
  walletAPI.get=async()=>({data:{wallet:{enabled:true,available:4,reserved:0}}})
  coachApi.get=async()=>({data})
  coachApi.post=t.mock.fn(async(path,body)=>{
    assert.equal(path,'/plans/plan/tasks/task1/complete')
    assert.equal(body.revision,2)
    const done={...task,done:new Date().toISOString()}
    return {data:{revision:3,completed:[done],active:{...data.active,tasks:[done]}}}
  })
  const host=await mount(t,authenticated(h(Coach)))
  assert.match(host.textContent,/Completed tasks \(0\)/)
  await act(async()=>buttonWith(host,'Mark complete').click())
  assert.match(host.textContent,/Completed tasks \(1\)/)
  assert.equal(coachApi.post.mock.callCount(),1)
  assert.match(host.textContent,/4 available/)
})
