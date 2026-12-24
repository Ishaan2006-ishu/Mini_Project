import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import useQuote from '../components/useQuote'
import { resumeAPI } from '../services/api'

const card = 'rounded-2xl bg-white border border-gray-200 p-5 sm:p-6 shadow-sm'
const secondary = 'rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50'
const primary = 'rounded-lg bg-indigo-600 text-white px-4 py-2.5 font-semibold hover:bg-indigo-700 disabled:opacity-50'
const labels = { text: 'Resume text', skills: 'Skills', projects: 'Projects', education: 'Education', experience: 'Experience' }
const message = error => error.response?.data?.message || 'Unable to complete this request. Refresh and check the saved version before retrying.'

function Feedback({ result }) {
  return <section className={card} aria-label="Saved analysis">
    <h2 className="text-lg font-bold">Latest feedback</h2>
    <p className="text-sm text-gray-500">Revision {result.revision} · {new Date(result.createdAt).toLocaleString()}</p>
    {result.compared && <div className="my-4 p-4 rounded-xl bg-indigo-50">
      <h3 className="font-bold text-indigo-800">{result.compatibility}% estimated match</h3>
      <p className="text-sm mt-1">{result.rationale}</p>
      <p className="text-xs mt-3">This AI estimate applies to the job description submitted with this analysis. It cannot predict ATS acceptance or a hiring decision.</p>
    </div>}
    <div className="grid sm:grid-cols-2 gap-5 mt-5">
      {Object.entries({ strengths: 'Strengths', weaknesses: 'Weaknesses', improvements: 'Suggested changes', gaps: 'Job requirements with limited evidence' })
        .map(([key, label]) => result[key]?.length > 0 && <div key={key}>
          <h3 className="font-semibold">{label}</h3>
          <ul className="list-disc pl-5 mt-2 space-y-2 text-sm text-gray-700">
            {result[key].map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </div>)}
    </div>
    <p className="mt-4 text-xs text-gray-500">Check suggestions against your actual work. Missing evidence does not establish a lack of skill.</p>
  </section>
}

export default function ResumeStudio() {
  const [library, setLibrary] = useState(null)
  const [current, setCurrent] = useState(null)
  const [fields, setFields] = useState({})
  const [retain, setRetain] = useState(false)
  const [jd, setJD] = useState('')
  const [busy, setBusy] = useState('Loading versions…')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [progress, setProgress] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const quote = useQuote('resume')
  const dirty = current && Object.keys(labels).some(key => fields[key] !== current.fields[key])
  const selected = current && library?.selected === current.id

  useEffect(() => {
    let live = true
    async function init() {
      try {
        const { data } = await resumeAPI.list()
        const id = data.selected || data.versions[0]?._id
        const resume = id ? (await resumeAPI.get(id)).data.resume : null
        if (!live) return
        setLibrary(data)
        setCurrent(resume)
        setFields(resume?.fields || {})
        setJD('')
      } catch (err) {
        if (live) setError(message(err))
      } finally {
        if (live) setBusy('')
      }
    }
    init()
    return () => { live = false }
  }, [retry])

  async function run(label, action) {
    if (busy) return
    setBusy(label)
    setError('')
    try { await action() }
    catch (err) { setError(message(err)) }
    finally { setProgress(null); setBusy('') }
  }
  function show(resume) {
    if (resume.id !== current?.id) setJD('')
    setCurrent(resume)
    setFields(resume.fields)
  }
  function reload() {
    setError('')
    setBusy('Loading versions…')
    setRetry(value => value + 1)
  }
  function upload(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (!/\.(pdf|docx)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) {
      return setError('Choose a non-empty PDF or DOCX up to 10 MB.')
    }
    run('Uploading your document…', async () => {
      setProgress(0)
      const { data: { resume } } = await resumeAPI.upload(file, retain, ({ loaded }) => {
        const percent = Math.min(100, Math.floor(100 * loaded / file.size))
        setProgress(percent)
        if (percent === 100) setBusy('Scanning for malware and extracting sections…')
      })
      show(resume)
      setRetain(false)
      setLibrary({ ...library, versions: [{ _id: resume.id, name: resume.name, createdAt: resume.createdAt }, ...library.versions] })
    })
  }
  function edit(change) {
    run('Saving…', async () => {
      const { data } = await resumeAPI.edit(current.id, { revision: current.revision, ...change })
      show(data.resume)
      if ('selected' in change) setLibrary({ ...library, selected: change.selected ? current.id : null })
    })
  }
  function analyze() {
    run('Reviewing your resume…', async () => {
      try {
        const { data } = await resumeAPI.analyze(current.id, {
          revision: current.revision, jobDescription: jd.trim(),
          ...quote.request([current.id, current.revision, jd.trim(), attempt]),
        })
        show(data.resume)
      } catch (err) {
        if (err.response?.status === 502) setAttempt(value => value + 1)
        throw err
      } finally { quote.refresh() }
    })
  }
  function download() {
    run('Retrieving file…', async () => {
      const { data } = await resumeAPI.download(current.id)
      const url = URL.createObjectURL(data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'resume.' + current.format
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })
  }
  function remove() {
    if (!window.confirm('Delete this version, its original file and saved feedback permanently?')) return
    run('Deleting…', async () => {
      await resumeAPI.remove(current.id, current.revision)
      setCurrent(null)
      setFields({})
      setJD('')
      setLibrary({ ...library, selected: selected ? null : library.selected,
        versions: library.versions.filter(v => v._id !== current.id) })
    })
  }
  return <div className="min-h-screen bg-gray-50 text-gray-900">
    <Navbar />
    <main className="max-w-6xl mx-auto px-4 py-8 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap justify-between gap-3 items-center mb-6">
        <div><h1 className="text-2xl font-bold">Resume Studio</h1>
          <p className="text-sm text-gray-600 mt-1">Check your experience against a role and choose a version for future interviews.</p></div>
        <button className={secondary} disabled={!!busy || !!dirty} onClick={reload}>Refresh versions</button>
      </div>
      {busy && <p role="status" className="p-3 bg-indigo-50 mb-4 rounded-xl">{busy}
        {progress !== null && <progress className="block w-full mt-2 accent-indigo-600" aria-label="Upload progress" max="100" value={progress} />}</p>}
      {error && <p role="alert" className="p-3 bg-red-50 text-red-800 mb-4 rounded-xl">{error}</p>}
      {library && <fieldset disabled={!!busy} className="grid min-w-0 gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] items-start">
        <aside className={card}>
          <h2 className="font-bold mb-3">Your versions</h2>
          <div className="space-y-2 mb-5">
            {library.versions.map(version => <button key={version._id} disabled={!!dirty}
              aria-pressed={current?.id === version._id}
              className={'block w-full rounded-xl p-3 text-left text-sm border ' + (current?.id === version._id ? 'bg-indigo-50 border-indigo-300' : 'border-gray-100 hover:bg-gray-50')}
              onClick={() => run('Opening…', async () => show((await resumeAPI.get(version._id)).data.resume))}>
              <strong className="block">{version.name}</strong>
              <span className="text-xs">{new Date(version.createdAt).toLocaleString()}</span>
              {library.selected === version._id && <span className="block text-indigo-700 font-semibold">Interview selection</span>}
            </button>)}
          </div>
          {library.uploads ? <>
            <label className="block rounded-xl border border-dashed border-indigo-300 bg-indigo-50 p-3 text-sm font-semibold">Upload new version
              <input type="file" disabled={!!dirty} accept=".pdf,.docx" onChange={upload}
                className="block mt-2 w-full text-xs file:rounded-lg file:border-0 file:bg-indigo-600 file:text-white file:p-2" />
            </label>
            <p className="text-xs mt-2 text-gray-500">PDF or DOCX · 10 MB maximum</p>
            <label className="flex gap-2 items-start mt-4 text-sm"><input type="checkbox" checked={retain} onChange={e => setRetain(e.target.checked)} />Keep encrypted original for download</label>
            <p className="text-xs mt-2 text-gray-500">Extracted information and the latest feedback stay private until you delete the version.</p>
          </> : <p className="text-sm text-gray-600">Uploads are disabled until private storage and scanning are configured.</p>}
        </aside>
        {!current ? <section className={card}><h2 className="font-bold">No version open</h2>
          <p className="mt-2 text-gray-600">Open a saved version or upload a document to review its text.</p></section> :
          <div className="space-y-5 min-w-0">
            <section className={card}>
              <h2 className="font-bold text-lg">{current.name}</h2>
              <p className="text-sm text-gray-500 mt-1">Revision {current.revision} · Check the extracted text and correct any errors.</p>
              {!current.quality.readable && <p className="my-3 rounded-xl p-3 bg-amber-50 text-amber-900">Too little readable text. For a scanned PDF, paste the text manually and save it. OCR is unavailable.</p>}
              {current.quality.missing.length > 0 && <p className="my-3 text-sm text-amber-800">Could not confirm {current.quality.missing.join(', ')}. Add relevant details below.</p>}
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                {Object.entries(labels).map(([key, label]) => <label key={key} className={'text-sm font-semibold ' + (key === 'text' ? 'sm:col-span-2' : '')}>{label}
                  <textarea value={fields[key]} rows={key === 'text' ? 7 : 3}
                    maxLength={key === 'text' ? 30000 : key === 'skills' ? 2000 : 5000}
                    onChange={e => setFields({ ...fields, [key]: e.target.value })}
                    className="w-full mt-1 rounded-xl border border-gray-300 p-3 font-normal focus:ring-2 focus:ring-indigo-300" />
                </label>)}
              </div>
              {dirty && <p className="text-sm text-amber-800 my-3">Save changes before switching versions. Saving clears feedback for the previous revision.</p>}
              <div className="flex gap-3 flex-wrap mt-4">
                <button className={primary} disabled={!dirty} onClick={() => edit({ fields })}>Save changes</button>
                {dirty && <button className={secondary} onClick={() => setFields(current.fields)}>Undo edits</button>}
                <button className={secondary} disabled={!!dirty || (!selected && !current.quality.readable)}
                  onClick={() => edit({ selected: !selected })}>{selected ? 'Clear selection' : 'Select for interviews'}</button>
              </div>
              {selected && <p className="text-sm text-indigo-700 mt-3">Future interview context uses the saved skills, projects, education and experience. No interview has started.</p>}
              {selected && !dirty && current.quality.readable && <Link className="inline-block mt-3 font-semibold text-indigo-700 underline" to="/interview-setup" state={{ mode: 'resume' }}>Practice with this resume →</Link>}
            </section>

            <section className={card}>
              <h2 className="font-bold text-lg">AI review</h2>
              <p className="text-sm text-gray-600 mt-2">Analysis sends saved resume excerpts and any pasted job description to the AI provider. Remove sensitive details first. Long sections may be shortened.</p>
              <label className="block font-semibold text-sm mt-4">Job description (optional)
                <textarea rows={5} maxLength={8000} value={jd} onChange={e => setJD(e.target.value)}
                  placeholder="Paste the requirements to include a compatibility estimate."
                  className="block font-normal w-full mt-1 rounded-xl border border-gray-300 p-3" />
              </label>
              <div className="my-4 text-sm">{quote.message} <button className="text-indigo-700" onClick={quote.refresh}>Refresh cost</button></div>
              <button disabled={!library.ai || !quote.ready || !!dirty || !current.quality.readable}
                className={primary} onClick={analyze}>{jd.trim() ? 'Compare with job' : 'Analyze resume'}</button>
              {!library.ai && <p className="text-sm mt-2">AI analysis is disabled in this environment.</p>}
              {error && <p className="text-red-800 mt-2 text-sm">{error}</p>}
            </section>
            {current.analysis && <Feedback result={current.analysis} />}
            <section className={card}>
              <h2 className="font-bold">File and privacy</h2>
              <p className="text-sm text-gray-600 mt-2">{current.retained ? 'Removing the original keeps your reviewed text and feedback.' : 'The original file was not retained.'}</p>
              <div className="flex flex-wrap gap-3 mt-3">
                {current.retained && <>
                  <button className={secondary} onClick={download}>Download original</button>
                  <button className={secondary} disabled={!!dirty} onClick={() => {
                    if (window.confirm('Permanently remove only the original file?')) edit({ removeOriginal: true })
                  }}>Remove original</button>
                </>}
                <button className="text-sm font-semibold text-red-700" onClick={remove}>Delete version</button>
              </div>
            </section>
          </div>}
      </fieldset>}
    </main>
  </div>
}
