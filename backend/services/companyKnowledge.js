// Public context only. All exercises are original MockMate scenarios.
const profiles = {
  google: {
    source: 'https://google.github.io/eng-practices/review/',
    profile: 'Google engineering guidance discusses design, readability and automated tests in code review.',
    stages: 'Engineering reference only. No hiring sequence verified.',
    technical: 'How would you review a change that adds a search index but doubles the complexity of the query code?',
    behavioral: 'How would you resolve a code review disagreement about readability without slowing a release?',
  },
  amazon: {
    source: 'https://www.amazon.jobs/content/en-gb/how-we-hire/interview-prep/software-development-topics',
    profile: 'Amazon SDE preparation covers coding, data structures and system design.',
    stages: 'The SDE resource describes an online assessment. Confirm your role and next steps with recruiting.',
    technical: 'How would you design a queue for order updates that may arrive twice or out of order?',
    behavioral: 'How would you take ownership of a delayed order notification that affects customers across teams?',
  },
  paypal: {
    source: 'https://developer.paypal.com/api/make-api-requests/',
    profile: 'PayPal documents request IDs for safe retries on supported payment operations.',
    stages: 'Developer reference only. No hiring sequence verified.',
    technical: 'What should happen to the request ID when a checkout times out after the payment was accepted?',
    behavioral: 'How would you coordinate support and engineering while investigating potentially duplicated payments?',
  },
  jpmorgan: {
    source: 'https://www.jpmorganchase.com/careers/explore-opportunities/programs/software-engineer-fulltime',
    profile: 'The JPMorganChase software engineering program describes agile teams supporting consumer, wholesale and internal functions.',
    stages: 'Program overview only. Confirm application stages for your location.',
    technical: 'How would you reconcile two transaction feeds when one bank statement is missing a record?',
    behavioral: 'How would you work with another agile team to resolve a discrepancy in a bank statement before release?',
  },
  tcs: {
    source: 'https://www.tcs.com/careers/india/tcs-all-india-nqt-hiring',
    profile: 'The India NQT notice for 2024–26 graduates includes reasoning, quantitative tasks and advanced coding.',
    stages: 'That drive used test performance for interview shortlisting. Current eligibility and sequence are unverified.',
    historical: true,
    technical: 'How would you count the candidates above the average score in a batch without sorting it?',
    behavioral: 'How would you explain a batch scoring discrepancy to a client and agree on a verification plan?',
  },
}

function reference(slug) {
  const profile = Object.hasOwn(profiles, slug) && profiles[slug]
  if (!profile) return
  const { historical, ...details } = profile
  return { ...details, reviewed: '2026-12-25', status: historical ? 'historical' : 'reviewed' }
}

const depth = {
  easy: 'Ask for one concrete example and trace its result.',
  medium: 'Explore one edge case and compare two approaches.',
  hard: 'Challenge a trade-off with conflicting constraints and require a validation plan.',
}

function retrieve(selection, { difficulty = 'medium', round = 'technical', topic = '' }) {
  const guide = selection?.guide
  if (!guide?.published) return
  const ref = guide.knowledge
  const target = guide.topics.find(t => t.toLowerCase() === topic.toLowerCase())
  const focus = target || (round === 'behavioral' ? 'HR' : guide.topics[0])
  return {
    revisionDate: guide.reviewed, role: selection.title, preparation: guide.preparation,
    round, difficulty, challenge: depth[difficulty], topic: focus,
    exercise: ref?.[round] || guide.template, topics: guide.topics, roleTemplate: guide.template,
    ...(ref && { profile: ref.profile, source: ref.source, reviewed: ref.reviewed, status: ref.status,
      stages: ref.stages }),
  }
}
module.exports = { reference, retrieve }
