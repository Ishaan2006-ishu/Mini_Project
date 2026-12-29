import { MicrophoneCheck } from '../components/InterviewAnswer';
import useQuote from '../components/useQuote'
import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { interviewAPI, sessionAPI, companyAPI, resumeAPI } from '../services/api';
import toast from 'react-hot-toast';

const LEVELS = [
  {
    id: 'fresher',
    label: 'Fresher',
    icon: '🌱',
    desc: 'No experience or < 1 year',
    detail: 'Up to 5 questions',
    color: 'border-emerald-400 bg-emerald-50',
    active: 'border-emerald-500 bg-emerald-500 text-white',
    badge: 'bg-emerald-100 text-emerald-700',
  },
  {
    id: 'junior',
    label: 'Junior',
    icon: '🚀',
    desc: '1–3 years experience',
    detail: 'Up to 8 questions',
    color: 'border-indigo-300 bg-indigo-50',
    active: 'border-indigo-500 bg-indigo-500 text-white',
    badge: 'bg-indigo-100 text-indigo-700',
  },
  {
    id: 'senior',
    label: 'Senior',
    icon: '⚡',
    desc: '3+ years experience',
    detail: 'Up to 10 questions',
    color: 'border-purple-300 bg-purple-50',
    active: 'border-purple-500 bg-purple-500 text-white',
    badge: 'bg-purple-100 text-purple-700',
  },
];

const modes = {
  technical: 'Technical', hr: 'HR / behavioral', resume: 'Resume-based',
  jd: 'Job description', company: 'Company-specific',
};
const input = 'w-full mt-1 rounded-lg border border-gray-300 p-2.5 text-sm font-normal text-gray-900 bg-white';
const InterviewSetup = () => {
  const preset = useLocation().state;
  const [mode, setMode] = useState(preset?.company ? 'company' : ['resume', 'hr', 'jd'].includes(preset?.mode) ? preset.mode : 'technical');
  const [company, setCompany] = useState(preset?.company || '');
  const [round, setRound] = useState('technical');
  const [companies, setCompanies] = useState([]);
  const [resume, setResume] = useState(null);
  const [includeResume, setIncludeResume] = useState(false);
  const [jobDescription, setJobDescription] = useState('');
  const [topic, setTopic] = useState(preset?.topic || '');
  const [tone, setTone] = useState('neutral');
  const [difficulty, setDifficulty] = useState(({ Entry: 'easy', Senior: 'hard' })[preset?.level] || 'medium');
  const [duration, setDuration] = useState(20);
  const [channel, setChannel] = useState('voice');
  const [reload, setReload] = useState(0);
  const [contextError, setContextError] = useState('');
  const companyMode = mode === 'company';
  const useResume = includeResume || mode === 'resume';
  const navigate = useNavigate();
  const [roles, setRoles]       = useState([]);
  const [role, setRole]         = useState(preset?.role || '');
  const [level, setLevel]       = useState(({ Entry: 'fresher', Mid: 'junior', Senior: 'senior' })[preset?.level] || '');
  const [loading, setLoading]   = useState(true);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let live = true;
    async function loadOptions() {
      try {
        const { data } = companyMode ? await companyAPI.getCompanies() : await sessionAPI.getRoles();
        if (!live) return;
        if (companyMode) setCompanies(data.companies || []);
        else setRoles(data.roles || []);
      } catch {
        if (live) setContextError('Could not load roles. Retry the options below.');
      } finally { if (live) setLoading(false); }
    }
    loadOptions();
    if (useResume) resumeAPI.list().then(async ({ data }) => {
      const selected = data.selected && (await resumeAPI.get(data.selected)).data.resume;
      if (live) setResume(selected?.quality.readable ? selected : null);
    }).catch(() => { if (live) setContextError('Unable to load your resume. Retry the options below.'); });
    return () => { live = false; };
  }, [companyMode, useResume, reload]);

  const guide = companyMode && companies.find(c => c.name === company)?.roles.find(r => r.title === role)?.guide;
  const suggested = typeof preset?.role === 'string' && preset.role.trim() && preset.role.length <= 120
    && !roles.some(r => (typeof r === 'string' ? r : r?.name) === preset.role) ? [preset.role] : [];
  const choices = companyMode ? companies.find(c => c.name === company)?.roles.filter(r => r.status !== 'unpublished').map(r => r.title) || [] : [...suggested, ...roles];
  const quote = useQuote(mode === 'resume' ? 'resumeInterview' : mode);
  const valid = role.trim() && level && (!companyMode || choices.includes(role)) &&
    (mode !== 'jd' || jobDescription.trim()) && (!useResume || resume);
  const handleStart = async () => {
    if (!role)  return toast.error('Please select a role');
    if (!level) return toast.error('Please select your experience level');
    setStarting(true);
    try {
      const config = { mode, ...(companyMode && { round }), role, level, company: company.trim(), difficulty, tone, topic: topic.trim(),
        durationMinutes: duration, channel, jobDescription: jobDescription.trim(),
        ...(useResume && { resumeId: resume.id, resumeRevision: resume.revision }) };
      const { data } = await interviewAPI.start({ ...config, ...quote.request(config) });
      if (!data?.success) throw new Error(data?.message || 'Failed to start interview');
      navigate('/live-interview/' + data.session.id);
    } catch (err) {
      if (err.response?.data?.sessionId) {
        navigate('/live-interview/' + err.response.data.sessionId);
        return;
      }
      toast.error(err.response?.data?.message || err.message || 'Failed to start interview');
    } finally {
      setStarting(false);
    }
  };

  const selectedLevel = LEVELS.find(l => l.id === level);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-2xl mx-auto px-4 py-8">

        <h1 className="text-2xl font-bold">Interview Studio</h1>
        <p className="mt-1 mb-6 text-sm text-gray-600">Choose a round, then review your settings and credit estimate.</p>
        <div className="card p-5 mb-4 space-y-4">
          <h2 className="font-semibold">Interview mode</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Object.entries(modes).map(([key, label]) => <button key={key} aria-pressed={mode === key}
              className={mode === key ? 'btn-primary' : 'border rounded-lg p-2 text-sm hover:bg-gray-50'}
              onClick={() => {
                if (key === mode) return;
                if (companyMode || key === 'company') { setCompany(''); setRole(''); setLoading(true); }
                setMode(key);
                setContextError('');
              }}>{label}</button>)}
          </div>
          {companyMode ? <>
            <label className="block text-sm font-semibold">Company
              <select className={input} value={company} onChange={e => { setCompany(e.target.value); setRole(''); setTopic(''); }}>
                <option value="">Choose company</option>
                {companies.map(c => <option key={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block font-semibold">Practice round
              <select className={input} value={round} onChange={e => { setRound(e.target.value); setTopic(''); }}>
                <option value="technical">Technical</option><option value="behavioral">Behavioral</option>
              </select>
            </label>
            <p className="text-sm text-gray-600">{guide ? 'AI-generated company simulation' : 'General AI practice until a guide is selected'} · No verified employer questions.</p>
            {guide && <div className="rounded-xl bg-indigo-50 p-3 text-sm space-y-2">
              <strong>Practice focus</strong>
              <p>{guide.knowledge?.[round] || guide.template}</p>
              <p>{guide.topics.join(' · ')}</p>
              {guide.knowledge && <a className="underline" href={guide.knowledge.source} target="_blank" rel="noreferrer">
                Employer context · {guide.knowledge.status} {guide.knowledge.reviewed}</a>}
            </div>}
          </> : <label className="block text-sm font-semibold">Target company (optional)
            <input className={input} maxLength={120} value={company} onChange={e => setCompany(e.target.value)} />
          </label>}
          {contextError && <p role="alert" className="text-red-700">{contextError}</p>}
          {contextError && <button className="text-indigo-700" onClick={() => { setContextError(''); setReload(reload + 1); }}>Retry options</button>}
        </div>
        {/* Step 1 — Role */}
        <div className="card p-5 mb-4">
          <h2 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
            <span className="w-5 h-5 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs">1</span>
            Select Job Role
          </h2>
          {loading ? (
            <div className="grid grid-cols-2 gap-2">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-10 bg-gray-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {[...new Set(choices)].map(r => {
                const label = typeof r === 'string' ? r : r?.name;
                return (
                  <button
                    key={label}
                    aria-pressed={role === label}
                    onClick={() => { setRole(label); if (companyMode) setTopic(''); }}
                    className={`px-3 py-2.5 rounded-lg text-sm font-medium border-2 text-left capitalize transition-all ${
                      role === label
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Step 2 — Level */}
        <div className="card p-5 mb-4">
          <h2 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
            <span className="w-5 h-5 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs">2</span>
            Select Experience Level
          </h2>
          <div className="grid grid-cols-1 gap-3">
            {LEVELS.map(l => (
              <button
                key={l.id}
                onClick={() => { setLevel(l.id); setDifficulty({ fresher: 'easy', junior: 'medium', senior: 'hard' }[l.id]); }}
                className={`p-4 rounded-xl border-2 text-left transition-all ${
                  level === l.id ? l.active : l.color + ' hover:opacity-90'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{l.icon}</span>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`font-bold text-base ${level === l.id ? 'text-white' : 'text-gray-900'}`}>
                        {l.label}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        level === l.id ? 'bg-white/20 text-white' : l.badge
                      }`}>
                        {l.desc}
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 ${level === l.id ? 'text-white/80' : 'text-gray-500'}`}>
                      {l.detail}
                    </p>
                  </div>
                  {level === l.id && (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="card p-5 mb-4 space-y-4 text-sm font-semibold">
          <h2>Round settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              ['Difficulty', difficulty, setDifficulty, ['easy', 'medium', 'hard']],
              ['Interviewer tone', tone, setTone, ['neutral', 'supportive', 'challenging']],
              ['Duration in minutes', duration, value => setDuration(Number(value)), [10, 20, 30]],
              ['Answer preference', channel, setChannel, ['text', 'voice']],
            ].map(([label, value, change, options]) => <label key={label}>{label}
              <select className={input} value={value} onChange={event => change(event.target.value)}>
                {options.map(option => <option key={option}>{option}</option>)}
              </select>
            </label>)}
          </div>
          <label className="block">Topic focus (optional)
            <input className={input} maxLength={250} value={topic} onChange={e => setTopic(e.target.value)} />
          </label>
          <label className="block">Job description {mode === 'jd' ? '(required)' : '(optional)'}
            <textarea className={input} rows={4} maxLength={4000} value={jobDescription} onChange={e => setJobDescription(e.target.value)} />
          </label>
          {mode !== 'resume' && <label className="flex gap-2"><input type="checkbox" checked={includeResume}
            onChange={e => setIncludeResume(e.target.checked)} />Include selected resume</label>}
          {useResume && <div className="break-words">
            {resume ? resume.name + ' (revision ' + resume.revision + ')' : 'Select a readable resume to continue.'}
            {' '}<Link className="text-indigo-700" to="/resumes">Resume Studio</Link>
          </div>}
        </div>
        <div className="card p-5 mb-5 text-sm space-y-2 bg-indigo-50">
          <h2 className="font-semibold">{modes[mode]} &middot; {duration} minutes &middot; {difficulty} &middot; {tone}</h2>
          <p>{role || 'Choose a role'}{company && ' at ' + company} &middot; {selectedLevel?.detail || 'Choose experience'} &middot; {channel}</p>
          <p>Profile skills, preparation goals, included resume excerpts, job description and answers may be sent to the AI provider. Remove sensitive details first. Confirmed turns are saved for recovery.</p>
          {channel === 'voice' && !starting && <MicrophoneCheck />}
          {channel === 'voice' && <p>Questions play aloud. Click Use microphone, review your transcript and select Send answer. Your browser may use a transcription service. You can type at any time.</p>}
        </div>
        {/* Start Button */}
        <p className="mb-3 text-sm text-gray-600" aria-live="polite">
          {quote.ready && ['jd', 'resume'].includes(mode) ? 'Included · 0 credits' : quote.message}{' '}
          <button type="button" disabled={starting} onClick={quote.refresh} className="text-indigo-700">Refresh cost</button>{' '}
          <Link className="text-indigo-700 underline" to="/premium">Wallet</Link>
        </p>
        <button
          onClick={handleStart}
          disabled={!quote.ready || !valid || starting || loading}
          className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-2xl text-base transition-all shadow-lg shadow-indigo-600/20"
        >
          {starting ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Preparing your interview...
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              🎤 Start Live Interview
              {role && selectedLevel && (
                <span className="text-white/70 font-normal text-sm">
                  · {role} · {selectedLevel.label}
                </span>
              )}
            </span>
          )}
        </button>
        <button disabled={starting} className="w-full text-sm text-gray-600 mt-4" onClick={() => navigate('/dashboard')}>Cancel setup</button>
      </div>
    </div>
  );
};

export default InterviewSetup;