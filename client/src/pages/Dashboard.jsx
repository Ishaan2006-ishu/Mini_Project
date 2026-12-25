import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { sessionAPI } from '../services/api';
import Navbar from '../components/Navbar';
import Loader from '../components/Loader';

const greet = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const scoreBg = (s) =>
  s >= 7
    ? 'bg-green-100 text-green-700'
    : s >= 5
    ? 'bg-yellow-100 text-yellow-700'
    : 'bg-red-100 text-red-600';

const diffBadge = {
  easy: 'bg-green-100 text-green-700',
  medium: 'bg-yellow-100 text-yellow-700',
  hard: 'bg-red-100 text-red-700',
};

const typeBadge = {
  practice: 'bg-emerald-100 text-emerald-700',
  interview: 'bg-indigo-100 text-indigo-700',
};

const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActive] = useState('overview');

  const [stats, setStats] = useState(null);
  const [selected, setSelected] = useState(0);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([sessionAPI.getHistory(), sessionAPI.summary()])
      .then(([recent, summary]) => {
        if (!active) return;
        setHistory(recent.data.sessions);
        setStats(summary.data);
      })
      .catch(() => { if (active) setStats(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);

  if (loading) return <Loader />;
  if (!stats) return <><Navbar /><main className="card max-w-xl mx-auto my-8">
    <p role="alert">Unable to load dashboard statistics.</p>
    <button className="btn-primary" onClick={() => { setLoading(true); setReload(reload + 1); }}>Retry</button>
  </main></>;

  const { total, series, uniqueRoles, topRoles, streak, difficultyCounts: diffCounts } = stats;
  const group = series[selected];
  const skillRows = group?.mode === 'mcq' && group.topic ? series
    .filter(s => s.mode === 'mcq' && s.topic && s.role === group.role && s.company === group.company &&
      s.difficulty === group.difficulty && s.type === group.type && s.assessment === group.assessment && s.version === group.version)
    .flatMap(s => s.skills).sort((a, b) => a.average - b.average) : group?.skills
  const avgScore = group?.average.toFixed(1);
  const bestScore = group?.best ?? null;
  const scoreDist = group?.distribution;
  const recentSessions = history.slice(0, 6);

  const kpis = [
    { icon: '🎯', label: 'Sessions Done', value: total },
    {
      icon: '📊',
      label: 'Group average',
      value: avgScore ? avgScore + '/10' : '—',
    },
    {
      icon: '🏆',
      label: 'Group best',
      value: bestScore !== null ? bestScore + '/10' : '—',
    },
    {
      icon: '🎭',
      label: 'Roles Explored',
      value: uniqueRoles,
    },
    {
      icon: '🔥',
      label: 'Day streak (UTC)',
      value: streak || 0,
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {greet()}, {user?.name?.split(' ')[0]} 👋
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {total === 0
                ? 'No complete scored sessions yet.'
                : 'You have completed ' +
                  total +
                  ' session' +
                  (total !== 1 ? 's' : '') +
                  ' so far. Keep it up!'}
            </p>
          </div>

          {user?.isPremium && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full border border-amber-200 self-start sm:self-auto">
              ⭐ Premium Member
            </span>
          )}
        </div>

        <section className="mb-6 rounded-3xl px-5 py-6 sm:p-8 overflow-hidden relative" style={{
          background: 'linear-gradient(135deg, var(--mm-surface), var(--mm-surface-2))',
          border: '1px solid var(--mm-border)',
          boxShadow: 'var(--mm-shadow)',
        }}>
          <div aria-hidden="true" className="absolute -right-20 -top-28 w-72 h-72 rounded-full" style={{ background: 'radial-gradient(circle, rgba(214,92,69,.22), transparent 68%)' }} />
          <div className="relative">
          <p className="text-xs uppercase tracking-widest text-teal-300 font-semibold">Your practice plan</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight">{user?.targetRole ? 'Prepare for ' + user.targetRole : 'Choose your next session'}</h2>
          <p className="mt-2 text-sm text-slate-300">{user?.preparationGoals || 'Start a voice or text interview, or warm up with a free practice set.'}</p>
          <div className="flex flex-wrap gap-3 mt-5">
            <button onClick={() => navigate('/interview-setup')} className="btn-primary !w-auto px-5">Start interview →</button>
            <button onClick={() => navigate('/practice-zone')} className="btn-secondary !w-auto px-5">Practice Zone</button>
          </div>
          </div>
        </section>
        <div className="grid sm:grid-cols-3 gap-3 mb-6">
          {[
            ['/resumes', 'Resume Studio', 'Review a version or compare a job'],
            ['/coach', 'AI Preparation Coach', 'Your daily plan and targeted practice'],
            ['/full-mock', 'Full Mock', 'Build a timed set of interview rounds'],
            ['/company-prep', 'Company Prep', 'Set goals and track your checklist'],
            ['/premium', 'Wallet', 'View credits, holds and test packs'],
          ].map(([path, title, description]) => <button className="card p-4 text-left hover:border-indigo-400" key={path} onClick={() => navigate(path)}>
            <span className="block font-semibold text-indigo-700">{title} →</span>
            <span className="text-sm text-gray-600">{description}</span>
          </button>)}
        </div>
        <section className="card mb-5 space-y-3">
          <h2 className="text-lg font-bold">Performance trends</h2>
          <p className="text-sm text-gray-600">Totals cover all complete, scored assessments with a known mode.
            Scores and skill comparisons use the selected group only.</p>
          {!group && <p className="p-4 bg-slate-50 text-slate-700 rounded-xl">Complete a scored session to see your first trend and skill breakdown.</p>}
          {group && <>
            <label className="block text-sm font-medium">Comparison group
              <select className="mt-1 block w-full border p-3 bg-white rounded-xl" value={selected}
                onChange={event => setSelected(Number(event.target.value))}>
                {series.map((item, index) => <option key={index} value={index}>
                  {[item.mode.toUpperCase(), item.type, item.role, item.level, item.difficulty, item.company, item.topic, item.assessment, item.version].filter(Boolean).join(' / ')}
                </option>)}
              </select>
            </label>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="font-semibold">{group.mode === 'mcq' ? 'MCQ accuracy' : 'Interview estimates'} &middot; {group.count} completed</h3>
                <p className="text-xs text-gray-600">Latest {group.trend.length}, oldest first &middot; out of 10</p>
                <ol className="flex gap-2 overflow-x-auto py-3">
                  {group.trend.map(({ completedAt, score }, i) => (
                    <li key={i} className="flex-1 min-w-10 text-xs text-center" title={fmtDate(completedAt)}>
                      <span>{score}</span>
                      <div className="my-1 h-24 bg-indigo-50 rounded flex items-end overflow-hidden">
                        <div className="w-full bg-indigo-600 rounded" style={{ height: score * 10 + '%' }} />
                      </div>
                      <time dateTime={completedAt}>{fmtDate(completedAt)}</time>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="space-y-3">
                <h3 className="font-semibold">{group.mode === 'mcq' ? 'Matching topics' : 'Skills'} &middot; lowest average first</h3>
                {!skillRows.length && <p className="text-sm text-gray-500">No comparable skill evidence.</p>}
                {skillRows.length > 0 && <button className="text-sm text-indigo-700 underline mb-2" onClick={() => {
                  const weakest = [...skillRows].sort((a, b) => a.average - b.average)[0]
                  if (group.mode === 'mcq') navigate('/practice-zone', { state: { topic: weakest.label } })
                  else navigate('/interview-setup', { state: { topic: weakest.label, mode: group.mode } })
                }}>Practice lowest-scoring skill</button>}
                {skillRows.map(skill => <div key={skill.label} className="text-sm">
                  <div className="flex justify-between gap-3">
                    <span>{skill.label} ({skill.count})</span><strong>{skill.average}/10</strong>
                  </div>
                  <div className="mt-1 h-2 bg-gray-100 rounded">
                    <div className="h-full rounded bg-teal-600" style={{ width: skill.average * 10 + '%' }} />
                  </div>
                </div>)}
              </div>
            </div>
          </>}
        </section>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
          {kpis.map(({ icon, label, value }) => (
            <div key={label} className="card p-4 text-center">
              <div className="text-2xl mb-1">{icon}</div>
              <div className="text-xl font-bold text-gray-900">{value}</div>
              <div className="text-xs text-gray-500 mt-0.5 leading-tight">
                {label}
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-5">
          {[
            { id: 'overview', label: '📊 Overview' },
            {
              id: 'recent',
              label: '🕑 Recent Sessions (' + recentSessions.length + ')',
            },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActive(t.id)}
              className={
                'flex-1 py-2 text-sm font-semibold rounded-lg transition-all ' +
                (activeTab === t.id
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700')
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="card p-5">
              <h3 className="text-sm font-bold text-gray-900 mb-4">
                Group score distribution
              </h3>

              {!group ? (
                <p className="text-sm text-gray-400 italic">No scored sessions yet.</p>
              ) : (
                <div className="space-y-3">
                  {[
                    {
                      label: 'Excellent (80-100%)',
                      count: scoreDist.excellent,
                      color: 'bg-green-500',
                    },
                    {
                      label: 'Good (60-79%)',
                      count: scoreDist.good,
                      color: 'bg-blue-500',
                    },
                    {
                      label: 'Average (40-59%)',
                      count: scoreDist.average,
                      color: 'bg-yellow-400',
                    },
                    {
                      label: 'Poor (0-39%)',
                      count: scoreDist.poor,
                      color: 'bg-red-400',
                    },
                  ].map(({ label, count, color }) => (
                    <div key={label}>
                      <div className="flex justify-between text-xs text-gray-600 mb-1">
                        <span>{label}</span>
                        <span className="font-semibold">{count}</span>
                      </div>
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={'h-full rounded-full transition-all duration-700 ' + color}
                          style={{ width: (count / group.count) * 100 + '%' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-bold text-gray-900 mb-4">
                Difficulty Split
              </h3>

              {total === 0 ? (
                <p className="text-sm text-gray-400 italic">No sessions yet.</p>
              ) : (
                <div className="space-y-3">
                  {['easy', 'medium', 'hard'].map((d) => (
                    <div key={d}>
                      <div className="flex justify-between text-xs text-gray-600 mb-1">
                        <span className="capitalize">{d}</span>
                        <span className="font-semibold">{diffCounts[d]} sessions</span>
                      </div>
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={
                            'h-full rounded-full transition-all duration-700 ' +
                            (d === 'easy'
                              ? 'bg-green-400'
                              : d === 'medium'
                              ? 'bg-yellow-400'
                              : 'bg-red-400')
                          }
                          style={{
                            width: total
                              ? (diffCounts[d] / total) * 100 + '%'
                              : '0%',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-bold text-gray-900 mb-4">
                Top Roles Practised
              </h3>

              {topRoles.length === 0 ? (
                <p className="text-sm text-gray-400 italic">No sessions yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {topRoles.map(([role, count]) => (
                    <div key={role} className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 text-sm font-bold flex-shrink-0">
                        {role.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate capitalize">
                          {role}
                        </p>
                        <p className="text-xs text-gray-400">
                          {count} session{count !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="h-1.5 w-20 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 rounded-full"
                          style={{
                            width: topRoles[0][1]
                              ? (count / topRoles[0][1]) * 100 + '%'
                              : '0%',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-5 bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200">
              <h3 className="text-sm font-bold text-indigo-900 mb-3">
                💡 Quick Tips
              </h3>
              <ul className="space-y-2.5">
                {[
                  { tip: 'Practise daily to build a streak 🔥', done: streak > 0 },
                  { tip: 'Try Hard difficulty to level up', done: diffCounts.hard > 0 },
                  {
                    tip: 'Try an Interview mode session',
                    done: stats.interviews > 0,
                  },
                  { tip: 'Aim for 80%+ in every session', done: scoreDist?.excellent > 0 },
                ].map(({ tip, done }) => (
                  <li key={tip} className="flex items-start gap-2 text-sm text-indigo-800">
                    <span
                      className={
                        'flex-shrink-0 mt-0.5 ' +
                        (done ? 'text-green-500' : 'text-indigo-300')
                      }
                    >
                      {done ? '✓' : '○'}
                    </span>
                    <span className={done ? 'line-through text-indigo-400' : ''}>
                      {tip}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'recent' && (
          <div>
            {recentSessions.length === 0 ? (
              <div className="card py-16 text-center">
                <div className="text-5xl mb-3">📭</div>
                <h3 className="text-base font-bold text-gray-900 mb-1">
                  No sessions yet
                </h3>
                <p className="text-sm text-gray-500 mb-5">
                  Start your first session to see it here.
                </p>
                <button
                  onClick={() => navigate('/practice-zone')}
                  className="btn-primary inline-flex"
                >
                  Start First Session
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {recentSessions.map((s) => (
                  <div
                    key={s._id}
                    onClick={() => navigate((s.completedAt ? '/feedback/' : s.kind === 'voice' ? '/live-interview/' : s.kind === 'mcq' ? '/session/' : '/feedback/') + s._id)}
                    className="card p-4 cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all flex items-center gap-4"
                  >
                    <div
                      className={
                        'w-12 h-12 rounded-xl flex flex-col items-center justify-center font-bold flex-shrink-0 ' +
                        scoreBg(s.overallScore || 0)
                      }
                    >
                      <span className="text-base leading-none">
                        {s.completedAt ? (s.overallScore ?? '—') : '—'}
                      </span>
                      <span className="text-xs opacity-70">/10</span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm capitalize truncate">
                        {s.role} {s.topic} {s.mode || s.kind} {s.partial && '(partial)'}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={
                            'badge capitalize ' +
                            (diffBadge[s.difficulty] || 'bg-gray-100 text-gray-600')
                          }
                        >
                          {s.difficulty}
                        </span>
                        <span
                          className={
                            'badge capitalize ' +
                            (typeBadge[s.type] || 'bg-gray-100 text-gray-600')
                          }
                        >
                          {s.type || 'practice'}
                        </span>
                        <span className="text-xs text-gray-400">
                          {fmtDate(s.completedAt || s.createdAt)}
                        </span>
                      </div>
                    </div>

                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="text-gray-300 flex-shrink-0"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </div>
                ))}

                {history.length > 0 && (
                  <button
                    onClick={() => navigate('/history')}
                    className="w-full py-3 text-sm font-semibold text-indigo-600 hover:text-indigo-700 text-center transition-colors"
                  >
                    {'View all sessions'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
