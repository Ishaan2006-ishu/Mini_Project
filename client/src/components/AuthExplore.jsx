import { useState } from 'react'
import Brand from './Brand'

const employers = ['Zomato', 'Apple', 'Google', 'Flipkart', 'Microsoft', 'Amazon', 'Netflix', 'Adobe', 'Swiggy', 'Meta']

// Public examples are separate from the scored question bank and never create attempts.
const samples = [
  {
    topic: 'Data structures',
    prompt: 'You’re building an editor. Which data structure lets Undo reverse the most recent change first?',
    options: ['Queue', 'Stack', 'Hash set', 'Heap'],
    answer: 'Stack',
    why: 'A stack removes the last item added. If you type A, then B, the first Undo removes B.',
  },
  {
    topic: 'Aptitude',
    prompt: 'A team cuts page load time from 800 ms to 600 ms. What is the percentage decrease?',
    options: ['20%', '33%', '25%', '75%'],
    answer: '25%',
    why: 'The team saved 200 ms. Divide by the original 800 ms to get 0.25, or 25%.',
  },
  {
    topic: 'Databases',
    prompt: 'You need a report of every customer, including customers with no orders. Which join keeps all rows from the customers table on the left?',
    options: ['LEFT JOIN', 'INNER JOIN', 'RIGHT JOIN', 'CROSS JOIN'],
    answer: 'LEFT JOIN',
    why: 'A left join keeps every customer. For a customer without orders, the order columns contain NULL.',
  },
]

function PracticePreview() {
  const [index, setIndex] = useState(0)
  const [choice, setChoice] = useState(null)
  const sample = samples[index]
  return <section aria-labelledby="try-title" className="max-w-6xl mx-auto px-6 pt-12 md:pt-16 grid md:grid-cols-[1fr_1.65fr] items-center gap-7 md:gap-16">
    <div>
      <p className="text-xs tracking-[0.2em] uppercase font-semibold text-[var(--mm-copper)]">Practice Zone</p>
      <h2 id="try-title" className="mt-3 text-3xl sm:text-4xl font-bold">Try a question</h2>
      <p className="mt-4 text-sm text-gray-500 leading-6 max-w-sm">Pick an answer for an instant explanation. These three examples are free to try without an account.</p>
      <a href="#account" className="inline-block mt-5 font-semibold text-sm text-[var(--mm-copper)] hover:underline">Sign in or register to track progress ↑</a>
    </div>
    <div className="card">
      <div className="flex items-center gap-3 justify-between text-xs font-semibold text-[var(--mm-copper)]">
        <span>{sample.topic}</span>
        <span>{index + 1} / {samples.length}</span>
      </div>
      <h3 aria-live="polite" className="font-semibold text-lg my-4">{sample.prompt}</h3>
      <div className="grid sm:grid-cols-2 gap-2">
        {sample.options.map((option, i) => {
          const color = choice && option === sample.answer ? 'border-[var(--mm-success)] text-[var(--mm-success)]'
            : choice === option ? 'border-[var(--mm-danger)] text-[var(--mm-danger)]' : 'border-[var(--mm-border)]'
          return <button key={option} type="button" disabled={!!choice} aria-pressed={choice === option}
            className={'flex gap-3 items-center text-left rounded-xl p-3 border text-sm font-semibold enabled:hover:bg-[var(--mm-surface-2)] ' + color}
            onClick={() => setChoice(option)}>
            <span className="text-xs text-gray-500">{'ABCD'[i]}</span>{option}
          </button>
        })}
      </div>
      <div role="status">{choice && <div className="mt-4 p-4 rounded-xl bg-gray-100 text-sm leading-6">
        <strong>{choice === sample.answer ? 'Correct!' : 'The answer is ' + sample.answer + '.'}</strong> {sample.why}
      </div>}</div>
      <div className="flex gap-4 justify-between items-center mt-5">
        <span className="text-xs text-gray-500">Sample only · Results aren’t saved</span>
        <button type="button" className="btn-primary !w-auto !py-2 shrink-0" onClick={() => {
          setIndex((index + 1) % samples.length)
          setChoice(null)
        }}>{index === samples.length - 1 ? 'Start again' : 'Next question →'}</button>
      </div>
    </div>
  </section>
}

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
              className="flex shrink-0 items-center">
              {employers.map(name => <li key={name} className="flex flex-col items-center gap-2 w-28 sm:w-36">
                <img src={'/companies/' + name.toLowerCase() + '.svg'} alt="" width="64" height="64"
                  className="w-16 h-16 rounded-2xl bg-[#fff] p-3.5 shadow-sm"/>
                <span className="text-sm font-semibold">{name}</span>
              </li>)}
            </ul>)}
          </div>
        </div>
        <p className="text-xs text-gray-500">These names illustrate career goals. No affiliation or endorsement is implied.</p>
      </div>
    </section>
    <PracticePreview />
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
      </div>
    </section>
    <footer className="border-t border-[var(--mm-border)] bg-[var(--mm-surface)]">
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <a href="#account" aria-label="MockMate home" className="inline-flex"><Brand /></a>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 text-sm font-medium">
            <a className="py-3 hover:underline" href="#try-title">Practice demo</a>
            <a className="py-3 hover:underline" href="#faq-title">FAQs</a>
            <a className="py-3 hover:underline" href="/forgot-password">Reset password</a>
          </nav>
        </div>
        <div className="mt-5 pt-4 border-t border-[var(--mm-border)] flex flex-wrap gap-x-5 gap-y-2 items-center justify-between text-xs text-gray-500">
          <small className="text-xs">© {new Date().getFullYear()} MockMate. All rights reserved.</small>
          <a href="#account" className="py-2 text-sm font-semibold text-[var(--mm-copper)] hover:underline">Back to the form ↑</a>
        </div>
      </div>
    </footer>
  </div>
}
