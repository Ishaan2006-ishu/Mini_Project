import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { sessionAPI, walletAPI } from '../services/api';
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
  const [activeTab, setActive] = useState('recent');

  const [stats, setStats] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [selected, setSelected] = useState(0);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    walletAPI.get().then(({ data }) => {
      if (active) setWallet(data.wallet);
    }).catch(() => { if (active) setWallet(null); });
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
    ['Scored sessions', total, 'M4 5h16v12H9l-5 4z M8 9h8 M8 13h5'],
    ['Group average', avgScore, 'M4 19V9 M12 19V4 M20 19v-7', true],
    ['Group best', bestScore, 'M3 17l6-6 4 4 8-10 M14 5h7v7', true],
    ['Roles explored', uniqueRoles, 'M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M12 11v3'],
    ['Day streak (UTC)', streak || 0, 'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M9 15l2 2 4-4'],
  ];

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="dashboard max-w-7xl mx-auto px-4 sm:px-6 py-7 lg:py-10 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {greet()}{user?.name && ', ' + user.name.split(' ')[0]}
              </h1>
              {user?.isPremium && <span className="badge text-indigo-700">Premium</span>}
            </div>
            <p className="mt-1 text-sm text-gray-500">
              {user?.targetRole ? 'Preparing for ' + user.targetRole : 'Your interview preparation at a glance'}
            </p>
            {user?.preparationGoals && <p className="mt-1 text-sm max-w-xl">{user.preparationGoals}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/practice-zone" className="btn-secondary w-auto">Practice Zone</Link>
            <Link to="/interview-setup" className="btn-primary w-auto">
              <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3" />
              </svg>
              Start interview
            </Link>
          </div>
        </header>

        {wallet?.enabled && <section className="card !shadow-none !py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">{wallet.available} credits available</h2>
            <p className="text-sm text-gray-500">
              {wallet.reserved > 0 ? wallet.reserved + ' credits held for ongoing activities.' :
                wallet.available === 0 && wallet.sandboxCheckout === false ? 'You can still practise for free in the question library.' :
                wallet.available === 0 ? 'Add credits for paid activities. The question library is still free.' :
                wallet.welcomeCredits > 0 ? 'You received ' + wallet.welcomeCredits + ' free welcome credits on first sign-in. This is a one-time bonus.' :
                'See activity costs and your credit history.'}
            </p>
          </div>
          <Link to="/premium" className="btn-secondary !w-auto">{wallet.available === 0 && wallet.sandboxCheckout !== false ? 'View credit packs' : 'View wallet'}</Link>
        </section>}

        <dl className="dashboard-metrics">
          {kpis.map(([label, value, path, score]) => (
            <div key={label}>
              <dt className="flex items-center gap-2 text-xs font-medium text-gray-500">
                <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="text-indigo-600 shrink-0"><path d={path} /></svg>
                {label}
              </dt>
              <dd className="mt-2 font-semibold text-2xl tracking-tight">{value ?? '—'}
                {score && value != null && <span className="text-sm font-normal text-gray-500"> / 10</span>}
              </dd>
            </div>
          ))}
        </dl>

        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Performance trends</h2>
              {group && <p className="text-xs text-gray-500 mt-1">Select a group to compare scores across similar sessions.</p>}
            </div>
            {group && <label className="block w-full lg:w-1/2 min-w-0">
              <span className="sr-only">Comparison group</span>
              <select className="input-field truncate !pr-8" value={selected}
                onChange={event => setSelected(Number(event.target.value))}>
                {series.map((item, index) => <option key={index} value={index}>
                  {[item.mode.toUpperCase(), item.type, item.role, item.level, item.difficulty, item.company, item.topic, item.assessment, item.version].filter(Boolean).join(' / ')}
                </option>)}
              </select>
            </label>}
          </div>
          {!group && <p className="mt-5 p-4 bg-slate-50 text-slate-700 rounded-xl">Complete a scored session to see your first trend and skill breakdown.</p>}
          {group && <div className="grid gap-6 lg:grid-cols-2 mt-5 pt-5 border-t border-gray-200">
            <div className="min-w-0">
              <h3 className="font-semibold">{group.mode === 'mcq' ? 'MCQ accuracy' : 'Interview estimates'}</h3>
              <p className="text-xs text-gray-500 mt-1">
                {group.count} completed
                {group.trend.length > 1 && <> &middot; Latest {group.trend.length}, oldest first</>}
              </p>
              {group.trend.length === 1 ? (
                <div className="flex flex-wrap items-center gap-5 py-6">
                  <div className="score-ring" style={{ '--score': group.trend[0].score * 10 + '%' }}>
                    <span>{group.trend[0].score}<small> / 10</small></span>
                  </div>
                  <div className="flex-1 min-w-32">
                    <p className="font-semibold text-sm">First score &middot; {fmtDate(group.trend[0].completedAt)}</p>
                    <p className="mt-1 text-sm text-gray-500">Complete another session in this group to see your trend.</p>
                  </div>
                </div>
              ) : (
                <ol aria-label="Scores out of 10" className="flex gap-2 overflow-x-auto py-4">
                  {group.trend.map(({ completedAt, score }, i) => (
                    <li key={i} className="flex-1 min-w-14 text-xs text-center" title={fmtDate(completedAt)}>
                      <span>{score}</span>
                      <div className="my-2 mx-auto w-6 h-24 bg-indigo-50 rounded flex items-end overflow-hidden">
                        <div className="w-full rounded" style={{ height: score * 10 + '%', background: 'var(--mm-ember)' }} />
                      </div>
                      <time className="text-gray-500" dateTime={completedAt}>{fmtDate(completedAt)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div className="space-y-4 lg:border-l border-gray-200 lg:pl-6">
              <h3 className="font-semibold">{group.mode === 'mcq' ? 'Matching topics' : 'Skills'}</h3>
              {!skillRows.length && <p className="text-sm text-gray-500">No comparable skill evidence.</p>}
              {skillRows.map(skill => <div key={skill.label} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span>{skill.label} <span className="text-gray-500">({skill.count})</span></span><strong>{skill.average}/10</strong>
                </div>
                <div className="mt-2 h-1.5 bg-gray-100 rounded">
                  <div className="h-full rounded" style={{ width: skill.average * 10 + '%', background: 'var(--mm-copper)' }} />
                </div>
              </div>)}
              {skillRows.length > 0 && <button className="text-sm font-semibold text-indigo-700 hover:underline" onClick={() => {
                const weakest = [...skillRows].sort((a, b) => a.average - b.average)[0]
                if (group.mode === 'mcq') navigate('/practice-zone', { state: { topic: weakest.label } })
                else navigate('/interview-setup', { state: { topic: weakest.label, mode: group.mode } })
              }}>Practice lowest-scoring skill &rarr;</button>}
            </div>
          </div>}
        </section>

        <div className="flex gap-6 border-b border-gray-200">
          {['recent', 'overview'].map(tab => (
            <button key={tab} aria-pressed={activeTab === tab} onClick={() => setActive(tab)}
              className={'pb-3 text-sm font-semibold border-b-2 ' + (activeTab === tab ? 'border-current text-indigo-700' : 'border-transparent text-gray-500')}>
              {tab === 'recent' ? 'Recent sessions' : 'Breakdown'}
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
                Practice tips
              </h3>
              <ul className="space-y-2.5">
                {[
                  { tip: 'Practise daily to build a streak', done: streak > 0 },
                  { tip: 'Try a hard session', done: diffCounts.hard > 0 },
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
                        (done ? 'text-green-500' : 'text-indigo-600')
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
                  <Link
                    key={s._id}
                    to={(s.completedAt ? '/feedback/' : s.kind === 'voice' ? '/live-interview/' : s.kind === 'mcq' ? '/session/' : '/feedback/') + s._id}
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
                        {s.difficulty && <span
                          className={
                            'badge capitalize ' +
                            (diffBadge[s.difficulty] || 'bg-gray-100 text-gray-600')
                          }
                        >
                          {s.difficulty}
                        </span>}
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
                  </Link>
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
      </main>
    </div>
  );
};

export default Dashboard;
