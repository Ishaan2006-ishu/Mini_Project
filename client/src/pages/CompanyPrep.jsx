import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { companyAPI } from '../services/api'

const levelColor = {
  Entry:  'bg-emerald-100 text-emerald-700',
  Mid:    'bg-indigo-100 text-indigo-700',
  Senior: 'bg-purple-100 text-purple-700',
}

const CompanyPrep = () => {
  const navigate = useNavigate()
  const [companies, setCompanies] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [goals, setGoals] = useState([])
  const [revision, setRevision] = useState(0)
  const [adminTopics, setAdminTopics] = useState(null)
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [expanded, setExpanded] = useState(null)

  useEffect(() => {
    let mounted = true

    const loadCompanies = async () => {
      try {
        setLoading(true)
        setError('')
        const { data } = await companyAPI.getCompanies()
        if (!mounted) return
        setGoals(data.goals || [])
        setRevision(data.revision || 0)
        setAdminTopics(data.topics)
        setCompanies(Array.isArray(data?.companies) ? data.companies : [])
      } catch (err) {
        if (!mounted) return
        setError(err.response?.data?.message || 'Failed to load companies. Please try again.')
      } finally {
        if (mounted) setLoading(false)
      }
    }

    loadCompanies()

    return () => {
      mounted = false
    }
  }, [refresh])

  const updateGoal = async (company, role, completed, remove = false) => {
    setBusy(true)
    setError('')
    try {
      const { data } = await companyAPI.goal({ slug: company.slug, title: role.title, completed, revision, remove })
      setGoals(data.goals)
      setRevision(data.revision)
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save checklist.')
    } finally { setBusy(false) }
  }

  const filtered = companies.filter(c =>
    [c.name, ...c.roles.map(r => r.title)].some(value => value.toLowerCase().includes(search.trim().toLowerCase()))
  )

  const configureInterview = (company, role) => {
    navigate('/interview-setup', {
      state: {
        company: company.name,
        role: role.title,
        level: role.level, topic: role.guide?.topics[0],
      },
    })
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-5xl mx-auto px-4 py-8">

        {/* Header */}
        <div className="mb-7">
          <h1 className="text-xl font-bold text-gray-900">Company-wise Prep</h1>
          <p className="text-sm text-gray-500 mt-1">
            Roles are practice targets. Availability and hiring stages can change. Pick a company and role — configure a simulated interview in Interview Studio.
          </p>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          <input
            type="text"
            aria-label="Search company or role" placeholder="Search company or role..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 transition"
          />
        </div>

        {goals.length > 0 && <section className="mb-6">
          <h2 className="font-semibold mb-2">My preparation goals</h2>
          <div className="flex gap-2 flex-wrap">{goals.map(goal => {
            const company = companies.find(c => c.slug === goal.slug)
            return company && <button key={goal.slug + goal.title} className="rounded-xl bg-teal-50 text-teal-900 px-3 py-2 text-sm"
              onClick={() => { setSearch(company.name); setExpanded(company.id) }}>
              {company.name} / {goal.title} &middot; {goal.completed.length} done
            </button>
          })}</div>
        </section>}

        {/* Interview Studio */}
        <div className="bg-gradient-to-r from-violet-600 to-indigo-600 rounded-2xl p-5 mb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-yellow-300 text-sm">⭐</span>
              <span className="text-white font-bold text-sm">Company practice</span>
            </div>
            <p className="text-white/75 text-sm">
              Practice questions are simulations. Review the credit estimate before starting.
            </p>
          </div>
          <button
            onClick={() => navigate('/premium')}
            className="flex-shrink-0 bg-white text-indigo-600 font-bold px-5 py-2.5 rounded-xl text-sm hover:bg-indigo-50 transition-colors whitespace-nowrap shadow-sm"
          >
            View credits →
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span role="alert">{error}</span> <button className="underline" onClick={() => setRefresh(refresh + 1)}>Reload</button>
          </div>
        )}

        {/* Cards Grid */}
        {loading ? (
          <div className="text-center py-16 text-gray-400 text-sm">Loading companies...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-400 text-sm">No companies found.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
            {filtered.map(company => (
              <div
                key={company.id}
                className={`card bg-white rounded-2xl border ${company.border} overflow-hidden transition-all hover:shadow-md`}
              >
                {/* Company Header */}
                <div className={`bg-gradient-to-br ${company.color} px-5 pt-5 pb-4 border-b ${company.border}`}>
                  <div className="flex items-center gap-3 mb-1">
                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-xl shadow-sm border border-gray-100">
                      {company.logo}
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-gray-900">{company.name}</h2>
                      <p className="text-xs text-gray-500">{company.roles.length} practice roles</p>
                    </div>
                  </div>
                </div>

                {/* Roles */}
                <div className="divide-y divide-gray-50">
                  {(expanded === company.id ? company.roles : company.roles.slice(0, 2)).map(role => {
                    const goal = goals.find(g => g.slug === company.slug && g.title === role.title)
                    const guide = role.status === 'published' && role.guide
                    const tasks = ['review', ...(guide?.topics || []), 'mock']
                    const checked = goal?.completed.filter(t => tasks.includes(t)) || []
                    return <article key={role.title} className="px-5 py-4 space-y-3 text-sm">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="font-semibold">{role.title} <span className={levelColor[role.level]}>{role.level}</span></h3>
                        {role.status !== 'unpublished' && <button className="btn-primary text-xs" onClick={() => configureInterview(company, role)}>
                          Configure mock
                        </button>}
                      </div>
                      {guide ? <details className="space-y-3">
                        <summary className="cursor-pointer font-medium text-indigo-700">Published guide &middot; reviewed {guide.reviewed}</summary>
                        <h4 className="font-semibold">Recruitment guidance</h4>
                        <p>{guide.guidance} Rounds can vary by opening and location.</p>
                        <a href={guide.source} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline">Check employer source</a>
                        {guide.knowledge && <section className="space-y-2 rounded-xl bg-indigo-50 p-4">
                          <h4 className="font-semibold">Company context · {guide.knowledge.status}</h4>
                          <p>{guide.knowledge.profile}</p>
                          <p>{guide.knowledge.stages}</p>
                          <a className="text-indigo-700 underline" href={guide.knowledge.source} target="_blank" rel="noreferrer">
                            Employer reference · {guide.knowledge.reviewed}
                          </a>
                          <h4 className="font-semibold">Original MockMate questions</h4>
                          <p>Technical · {guide.knowledge.technical}</p>
                          <p>Behavioral · {guide.knowledge.behavioral}</p>
                          <p className="text-xs">Employer references inform the scenario. No past interview questions are claimed.</p>
                        </section>}
                        <h4 className="font-semibold">MockMate preparation</h4>
                        <p>{guide.preparation}</p>
                        <div className="flex flex-wrap gap-2">
                          {guide.topics.map(topic => <button key={topic} className="bg-indigo-50 text-indigo-800 px-3 py-2 rounded-lg"
                            onClick={() => navigate('/practice-zone', { state: { company: company.name, role: role.title, topic } })}>
                            Practise {topic}
                          </button>)}
                        </div>
                        <p><strong>Mock scenario</strong> &middot; {guide.template}</p>
                      </details> : <p className="text-amber-800">{role.status === 'unpublished' ? 'Guide withdrawn.' : 'No reviewed guide. Recruitment details are unverified.'}</p>}
                      {goal ? <fieldset className="space-y-2 bg-teal-50 rounded-lg p-3" disabled={busy}>
                        <legend className="font-semibold">Checklist &middot; {checked.length}/{tasks.length}</legend>
                        {tasks.map(task => <label className="flex gap-2" key={task}>
                          <input type="checkbox" checked={checked.includes(task)} onChange={e =>
                            updateGoal(company, role, e.target.checked ? [...checked, task] : checked.filter(t => t !== task))} />
                          {task === 'review' ? 'Check the role and recruitment instructions' : task === 'mock' ? 'Complete a mock' : 'Practise ' + task}
                        </label>)}
                        <button onClick={() => updateGoal(company, role, [], true)} className="underline">Remove goal</button>
                      </fieldset> : <button className="text-teal-800 underline" disabled={busy} onClick={() => updateGoal(company, role, [])}>Save goal</button>}
                      {adminTopics && <GuideEditor company={company} role={role} topics={adminTopics} refresh={() => setRefresh(refresh + 1)} />}
                    </article>
                  })}
                </div>

                {/* Show more / less */}
                {company.roles.length > 2 && (
                  <button
                    onClick={() => setExpanded(expanded === company.id ? null : company.id)}
                    className="w-full text-xs text-indigo-500 hover:text-indigo-700 font-medium py-2.5 border-t border-gray-50 bg-gray-50/50 hover:bg-gray-100 transition-colors"
                  >
                    {expanded === company.id
                      ? '▲ Show less'
                      : `▼ Show ${company.roles.length - 2} more role${company.roles.length - 2 > 1 ? 's' : ''}`}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default CompanyPrep
function GuideEditor({ company, role, topics, refresh }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const guide = role.guide || {}
  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    try {
      await companyAPI.publish(company.slug, {
        ...Object.fromEntries(form),
        ...(form.get('knowledge-profile') && { knowledge: Object.fromEntries(
          [...form].filter(([key]) => key.startsWith('knowledge-')).map(([key, value]) => [key.slice(10), value])) }),
        title: role.title, revision: company.revision,
        topics: form.getAll('topics'), published: form.has('published'),
      })
      refresh()
    } catch (err) {
      setError(err.response?.data?.message || 'Guide save failed.')
    } finally { setBusy(false) }
  }
  return <details>
    <summary className="cursor-pointer">Manage guide</summary>
    <form className="space-y-3 py-3" onSubmit={save}>
      {['source', 'reviewed', 'guidance', 'preparation', 'template', 'reason'].map(key =>
        <label key={key} className="block capitalize">{key}
          {['source', 'reviewed', 'reason'].includes(key) ?
            <input className="block w-full p-2 border rounded" name={key} required defaultValue={guide[key]}
              type={key === 'source' ? 'url' : key === 'reviewed' ? 'date' : 'text'} /> :
            <textarea className="block w-full p-2 border rounded" required maxLength={1000} name={key} defaultValue={guide[key]} />}
        </label>)}
      <fieldset className="space-y-2"><legend>Employer context and original exercises</legend>
        {['profile', 'source', 'reviewed', 'stages', 'technical', 'behavioral'].map(field =>
          <label className="block capitalize" key={field}>{field}
            <input className="w-full p-2 border rounded" maxLength={500} name={'knowledge-' + field}
              type={field === 'source' ? 'url' : field === 'reviewed' ? 'date' : 'text'}
              defaultValue={guide.knowledge?.[field]} required={!!guide.knowledge} />
          </label>)}
        <label>Source status <select name="knowledge-status" defaultValue={guide.knowledge?.status}>
          <option value="reviewed">Reviewed</option><option value="historical">Historical</option>
        </select></label>
      </fieldset>
      <fieldset className="flex flex-wrap gap-2"><legend>Topics</legend>
        {topics.map(topic => <label key={topic}><input type="checkbox" name="topics" value={topic}
          defaultChecked={guide.topics?.includes(topic)} /> {topic}</label>)}
      </fieldset>
      <label className="block"><input type="checkbox" name="published" defaultChecked={guide.published} /> Publish this guide</label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="btn-primary">{busy ? 'Saving...' : 'Save guide'}</button>
    </form>
  </details>
}
