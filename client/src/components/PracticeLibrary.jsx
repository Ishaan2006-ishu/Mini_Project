import { useState } from 'react'

const levels = ['easy', 'medium', 'hard']
const states = { new: 'New', review: 'Needs review', solved: 'Solved' }
const countSolved = rows => rows.filter(q => q.status === 'solved').length
const total = item => Object.values(item.prompts).flat().length
const questions = (topic, level) => (topic.prompts[level] || []).map((prompt, i) =>
  ({ prompt, ...topic.progress?.[level]?.[i] }))
const includesText = (text, term) => text?.toLowerCase().includes(term)

export default function PracticeLibrary({ data, selected, difficulty, busy, error, start, changeTopic, changeLevel, customize }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [chapter, setChapter] = useState('')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState([])
  const topics = data.topics
  const term = search.trim().toLowerCase()
  const matches = topics.filter(t => [t.topic, t.category].some(value => includesText(value, term)))
  const results = term ? topics.flatMap(t => levels.flatMap(level => {
    const hits = questions(t, level).filter(q => includesText(q.prompt, term) || includesText(q.chapter, term))
    return hits.length ? [{ topic: t.topic, level, hits }] : []
  })) : []
  const rows = questions(selected, difficulty)
  const chapters = [...new Set(rows.map(q => q.chapter))]
  const visible = rows.filter(q => (!status || status === q.status) && (!chapter || chapter === q.chapter) &&
    (!query || includesText(q.prompt, query) || includesText(q.chapter, query)))
  const fresh = visible.filter(q => q.status === 'new')
  const batch = (fresh.length ? fresh : visible).slice(0, 5)
  const groups = topics.flatMap(t => levels.map(level => ({
    topic: t.topic, level, missed: t.progress?.[level]?.filter(q => q.status === 'review').length || 0,
  })))
  const focus = groups.sort((a, b) => b.missed - a.missed)[0]
  const nextLevel = levels.find(level => selected.progress?.[level]?.some(q => q.status !== 'solved'))
  const solved = countSolved(rows)
  const attempted = rows.filter(q => q.status !== 'new').length
  const ready = rows.every(q => q.id)

  function resetFilters() {
    setPicked([])
    setQuery('')
    setChapter('')
    setStatus('')
  }
  function choose(topic) {
    resetFilters()
    setSearch('')
    changeTopic(topic)
  }
  function pickLevel(level) {
    resetFilters()
    changeLevel(level)
  }

  return <div className="grid lg:grid-cols-[17rem_minmax(0,1fr)] gap-5 items-start">
    <aside className="card !p-4 !shadow-none min-w-0">
      <div className="flex justify-between items-center gap-2">
        <h2 className="font-bold">Topics</h2>
        <span className="text-xs text-gray-500">{topics.reduce((n, t) => n + total(t), 0)} free questions</span>
      </div>
      <input type="search" className="input-field mt-3 !py-2" placeholder="Search questions or topics"
        aria-label="Search questions, topics or chapters" value={search} onChange={e => setSearch(e.target.value)}/>
      <div className="max-h-60 lg:max-h-[65vh] overflow-y-auto pr-1 pb-2">
        {!matches.length && !results.length && <p className="text-sm text-gray-500 mt-4">No matches. <button className="underline" onClick={() => setSearch('')}>Clear search</button></p>}
        {results.length > 0 && <h3 className="text-xs uppercase tracking-wider text-gray-500 mt-4">Matching questions</h3>}
        {results.map(({ topic, level, hits }) => <button key={topic + level} disabled={busy}
          className="block text-left w-full rounded-lg hover:bg-gray-100 p-2 text-sm"
          onClick={() => { choose(topic); pickLevel(level); setQuery(term) }}>
          <strong>{topic} · {level} ({hits.length})</strong>
          <span className="block text-xs text-gray-500 line-clamp-2">{hits[0].prompt}</span>
        </button>)}
        {[...new Set(matches.map(t => t.category))].map(category => <div key={category}>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mt-5 mb-2 px-2">{category}</h3>
          {matches.filter(t => t.category === category).map(t => <button key={t.topic}
            className={'flex items-center justify-between text-left w-full gap-2 p-2 rounded-lg text-sm hover:bg-gray-100 ' +
              (selected.topic === t.topic ? 'bg-indigo-50 text-indigo-700 font-semibold' : '')}
            disabled={busy} aria-pressed={selected.topic === t.topic} onClick={() => choose(t.topic)}>
            {t.topic}
            <span className="text-xs text-gray-500" title="Solved / total">{countSolved(Object.values(t.progress || {}).flat())}/{total(t)}</span>
          </button>)}
        </div>)}
      </div>
    </aside>
    <div className="min-w-0 space-y-4">
      {!!focus.missed && <div className="card !shadow-none !py-4 flex flex-wrap justify-between items-center gap-3 border-l-4 border-l-[var(--mm-ember)]">
        <div>
          <p className="text-xs font-semibold tracking-wider uppercase text-[var(--mm-copper)]">Most mistakes to revisit</p>
          <h2 className="font-bold text-lg mt-1">{focus.topic} · <span className="capitalize">{focus.level}</span></h2>
        </div>
        <button className="btn-secondary !w-auto" disabled={busy} onClick={() => {
          choose(focus.topic); pickLevel(focus.level); setStatus('review')
        }}>Review {focus.missed} {focus.missed === 1 ? 'mistake' : 'mistakes'} →</button>
      </div>}
      <div className="rounded-xl bg-gray-100 px-4 py-3 flex items-center justify-between gap-3 flex-wrap text-sm">
        <p><span className="text-gray-500">Daily practice · </span><strong>{data.daily}</strong></p>
        <button className="font-semibold text-indigo-700 hover:underline" disabled={busy} onClick={() => choose(data.daily)}>
          {data.done ? 'Completed today · Revisit' : 'View daily topic'} →</button>
      </div>
      <section className="card !shadow-none">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-2xl font-bold">{selected.topic}</h2>
            <p className="mt-1 text-sm text-gray-500">Free, untimed practice · Explanations after submission</p>
          </div>
          <button className="btn-secondary w-auto !py-2" disabled={busy} onClick={customize}>Customize test</button>
        </div>
        {!ready ? <p className="mt-4" role="alert">Library progress unavailable. Use Customize test to practise.</p> : <>
          <div className="mt-5 flex flex-wrap gap-3 items-center justify-between">
            <div className="inline-flex bg-gray-100 rounded-xl p-1">
              {levels.map(level => <button className={'capitalize text-sm font-semibold py-2 px-3 rounded-lg ' +
                (level === difficulty ? 'bg-white text-indigo-700' : 'text-gray-500')} key={level}
                disabled={busy} aria-pressed={difficulty === level} onClick={() => pickLevel(level)}>{level}</button>)}
            </div>
            <p className="text-sm"><strong>{solved}/{rows.length}</strong> solved · <strong>
              {attempted ? Math.round(100 * solved / attempted) + '%' : '—'}</strong> accuracy</p>
          </div>
          <progress aria-label="Questions solved" value={solved} max={rows.length} className="block w-full h-2 mt-4 accent-[var(--mm-ember)]"/>
          {solved === rows.length && <p className="mt-3 text-sm text-[var(--mm-success)]">
            {nextLevel ? <>Level complete. <button disabled={busy} className="underline" onClick={() => pickLevel(nextLevel)}>Continue with {nextLevel}</button></> : 'All levels complete for this topic.'}
          </p>}
          <p className="text-xs text-gray-500 mt-2">Based on your latest answer per question in free practice at this level.</p>
          {query && <button className="mt-4 text-sm text-indigo-700" onClick={resetFilters}>Results for “{query}” · Clear ×</button>}
          <div className="flex items-center gap-2 flex-wrap my-5">
            <select aria-label="Chapter" className="input-field !w-auto !py-2.5" value={chapter}
              disabled={busy} onChange={e => { setPicked([]); setChapter(e.target.value) }}>
              <option value="">All chapters</option>
              {chapters.map(name => <option key={name}>{name}</option>)}
            </select>
            <select aria-label="Question status" className="input-field !w-auto !py-2.5" value={status}
              disabled={busy} onChange={e => { setPicked([]); setStatus(e.target.value) }}>
              <option value="">All questions</option>
              {Object.entries(states).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            {picked.length > 0 ? <>
              <button className="underline text-sm" disabled={busy} onClick={() => setPicked([])}>Clear selection</button>
              <button className="btn-primary !w-auto sm:ml-auto !py-2.5" disabled={busy}
                onClick={() => start(picked)}>Practice {picked.length} selected</button>
            </> : batch.length > 0 && <button className="btn-primary w-auto sm:ml-auto !py-2.5" disabled={busy}
              onClick={() => start(batch.map(q => q.id))}>
              {busy ? 'Starting…' : 'Practice ' + batch.length + (fresh.length ? ' new' : '') + (batch.length === 1 ? ' question' : ' questions')}
            </button>}
          </div>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {!visible.length && <p className="text-sm py-4">No questions match. <button onClick={resetFilters} className="underline">Clear filters</button></p>}
          {!!visible.length && <p className="text-xs text-gray-500 mb-3" role="status">{visible.length} of {rows.length} questions · Select questions to build a practice set</p>}
          <ul>{visible.map(q => <li key={q.id} className="flex items-center justify-between border-t border-gray-200 py-4 gap-3">
            <input type="checkbox" className="w-4 h-4 shrink-0 accent-[var(--mm-ember)]" disabled={busy}
              aria-label={'Select ' + q.prompt} checked={picked.includes(q.id)}
              onChange={e => setPicked(e.target.checked ? [...picked, q.id] : picked.filter(id => id !== q.id))}/>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-gray-500 mb-1.5">
                <span className={q.status === 'solved' ? 'text-green-700' : q.status === 'review' ? 'text-amber-700' : ''}>{states[q.status]}</span>
                {' · '}{q.chapter}
              </div>
              <p className="font-medium text-sm leading-6">{q.prompt}</p>
            </div>
            <button className="shrink-0 text-sm font-semibold text-indigo-700 hover:underline py-2"
              aria-label={'Practice ' + q.prompt} onClick={() => start([q.id])} disabled={busy}>
              {q.status === 'new' ? 'Solve' : 'Retry'} →
            </button>
          </li>)}</ul>
        </>}
      </section>
    </div>
  </div>
}
