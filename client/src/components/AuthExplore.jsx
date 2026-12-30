import { useState } from 'react'

const employers = [
  ['zomato', 'italic font-black tracking-tighter'],
  ['Apple', 'font-semibold tracking-tight'],
  ['Google', 'font-medium tracking-tight'],
  ['Flipkart', 'italic font-bold'],
  ['Microsoft', 'font-semibold'],
  ['amazon', 'font-bold tracking-tighter'],
  ['Netflix', 'uppercase font-black tracking-tight'],
  ['Adobe', 'font-bold'],
  ['Swiggy', 'font-extrabold tracking-tight'],
  ['Meta', 'font-medium'],
]

const questions = [
  ['What can I practise for free?',
    'Explore 540 questions across 18 topics, from data structures and SQL to aptitude and English. Pick a difficulty, solve a few questions and read the explanations after you submit.'],
  ['How do welcome credits work?',
    'In this preview, new students get 100 free credits on their first sign-in. The bonus is awarded once. You can check activity costs in your wallet and keep using the free question library when your balance runs out.'],
  ['How does MockMate help me improve?',
    'Try a mock interview for your target role, then use the feedback to revise your answers. In the Practice Zone, you can build a short test from questions you missed and see which ones you now solve correctly.'],
  ['Are these real company interviews?',
    'MockMate simulates interviews. Employers do not receive your answers through this practice flow. The companies shown above are examples of career goals, and company guides are available for selected employers.'],
  ['What are the limits of AI feedback?',
    'AI can miss context or suggest an incorrect answer. Check technical advice against reliable references and ask a mentor for a second opinion. A practice score cannot predict a hiring decision.'],
  ['How many people use MockMate?',
    'MockMate is in preview. We haven’t published a verified user count yet.'],
]

export default function AuthExplore() {
  const [paused, setPaused] = useState(false)
  return <div className="col-span-full min-w-0" id="explore">
    <section aria-labelledby="career-goals" className="border-y border-[var(--mm-border)] bg-[var(--mm-surface)] py-8">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex items-center justify-between gap-4">
          <h2 id="career-goals" className="text-xl sm:text-2xl font-bold">Where would you like to work?</h2>
          <button type="button" className="motion-reduce:hidden rounded-full border border-[var(--mm-border)] p-3 hover:bg-[var(--mm-surface-2)]"
            aria-label={paused ? 'Resume company carousel' : 'Pause company carousel'} onClick={() => setPaused(!paused)}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
              <path d={paused ? 'M3 1L13 7L3 13Z' : 'M2 1H5V13H2ZM9 1H12V13H9Z'}/>
            </svg>
          </button>
        </div>
        <div className="career-strip my-5">
          <div className="career-track" style={{ animationPlayState: paused ? 'paused' : 'running' }}>
            {[0, 1].map(copy => <ul key={copy} aria-hidden={copy === 1}
              className="flex shrink-0 items-center text-2xl sm:text-3xl">
              {employers.map(([name, style]) => <li key={name} className={'flex items-center whitespace-nowrap ' + style}>
                <span aria-hidden="true" className="mx-6 sm:mx-10 w-1.5 h-1.5 rounded-full bg-[var(--mm-ember)]"/>
                {name}
              </li>)}
            </ul>)}
          </div>
        </div>
        <p className="text-xs text-gray-500">These names illustrate career goals. No affiliation or endorsement is implied.</p>
      </div>
    </section>
    <section aria-labelledby="faq-title" className="max-w-6xl mx-auto px-6 py-12 md:py-20 grid md:grid-cols-[1fr_1.65fr] gap-7 md:gap-16">
      <div>
        <p className="text-xs tracking-[0.2em] uppercase font-semibold text-[var(--mm-copper)]">Before you start</p>
        <h2 id="faq-title" className="mt-3 text-3xl sm:text-4xl font-bold max-w-xs">Frequently asked questions</h2>
      </div>
      <div className="border-t border-[var(--mm-border)]">
        {questions.map(([title, answer]) => <details key={title} className="group border-b border-[var(--mm-border)]">
          <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer font-semibold [&::-webkit-details-marker]:hidden">
            {title}
            <svg aria-hidden="true" className="shrink-0 text-[var(--mm-copper)]" width="18" height="18" stroke="currentColor" strokeWidth="2">
              <path d="M2 9H16"/><path className="group-open:hidden" d="M9 2V16"/>
            </svg>
          </summary>
          <p className="pb-5 pr-5 text-sm leading-6 text-gray-500">{answer}</p>
        </details>)}
        <a href="#account" className="inline-block mt-6 text-sm font-semibold text-[var(--mm-copper)] hover:underline">Back to the form ↑</a>
      </div>
    </section>
  </div>
}
