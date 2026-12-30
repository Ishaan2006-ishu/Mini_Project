import { useState } from 'react'
import { Link } from 'react-router-dom'
import Brand from './Brand'
import ThemeToggle from './ThemeToggle'
import AuthExplore from './AuthExplore'

const rounds = [
  ['Technical', 'How would you keep a busy checkout page fast during a sale?', 'Start with what you would measure. Pick one bottleneck and explain how you would test your fix.'],
  ['HR', 'Tell me about a time you disagreed with a teammate.', 'Describe the decision, how you listened and what changed as a result.'],
  ['Résumé', 'Which project on your résumé taught you the most?', 'Choose one decision you owned. Explain the trade-off and what you would do differently today.'],
]

function InterviewPreview() {
  const [index, setIndex] = useState(0)
  const [hint, setHint] = useState(false)
  const [, question, tip] = rounds[index]
  return <section className="auth-preview" aria-label="Sample interview">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-xs font-semibold tracking-widest uppercase text-[var(--mm-copper)]">Sample interview</span>
      <svg width="66" height="24" viewBox="0 0 66 24" aria-hidden="true" className="text-[var(--mm-ember)]">
        {[4, 10, 6, 16, 22, 12, 6, 14, 18, 8, 12, 6, 4].map((height, i) =>
          <rect key={i} x={i * 5} y={12 - height / 2} width="3" height={height} rx="1.5" fill="currentColor"/>)}
      </svg>
    </div>
    <div className="flex flex-wrap gap-1.5 mt-4" role="group" aria-label="Interview type">
      {rounds.map(([label], i) => <button type="button" key={label} aria-pressed={index === i}
        onClick={() => { setIndex(i); setHint(false) }}>{label}</button>)}
    </div>
    <p key={index} aria-live="polite" className="my-4 font-semibold sm:text-lg leading-snug">{question}</p>
    <button type="button" aria-expanded={hint} aria-controls="answer-tip" className="inline-flex items-center gap-2 py-1.5 text-sm font-semibold text-[var(--mm-copper)]"
      onClick={() => setHint(!hint)}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M9 17c0-3-4-3-4-8a7 7 0 1 1 14 0c0 5-4 5-4 8ZM9 21h6"/>
      </svg>
      {hint ? 'Hide tip' : 'How to answer'}
    </button>
    <p id="answer-tip" hidden={!hint} className="mt-2 text-sm text-gray-500 leading-relaxed">{tip}</p>
  </section>
}

export default function AuthLayout({ register = false, children }) {
  return <div id="account" className="grid grid-cols-1 lg:grid-cols-2">
    <div className="auth-ember-panel relative isolate px-4 sm:px-8 lg:px-12 py-8 lg:py-12 lg:min-h-[46rem] flex items-center justify-center">
      <div className="w-full max-w-md">
        <div className="hidden lg:block">
          <Brand />
          <h1 className="mt-12 mb-5 text-[clamp(2.8rem,4vw,4rem)] font-bold leading-[1.05]">
            {register ? 'Your first mock' : 'Practise today.'}<br/>
            <span className="text-[var(--mm-copper)]">{register ? 'starts here.' : 'Feel ready.'}</span>
          </h1>
          <p className="max-w-sm mb-8 text-gray-500 leading-relaxed">Try a question, get a tip and build confidence for your next interview.</p>
        </div>
        <InterviewPreview />
      </div>
    </div>
    <div className="row-start-1 lg:row-start-auto flex items-center justify-center px-5 sm:px-8 py-6 lg:py-10 bg-gray-50">
      <div className="w-full min-w-0 max-w-md">
        <div className="flex items-center justify-between lg:justify-end mb-6">
          <span className="lg:hidden"><Brand /></span>
          <ThemeToggle />
        </div>
        {children}
        <p className="text-center text-sm text-gray-500 mt-6">
          {register ? 'Already have an account? ' : 'Don’t have an account? '}
          <Link to={register ? '/login' : '/register'} className="text-indigo-600 font-semibold hover:underline">
            {register ? 'Sign in' : 'Create one free'}
          </Link>
        </p>
        <a href="#explore" className="block text-sm text-center mt-5 text-gray-500 hover:underline">Explore MockMate & FAQs ↓</a>
      </div>
    </div>
    <AuthExplore />
  </div>
}
