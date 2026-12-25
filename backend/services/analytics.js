const Session = require('../models/Session');
const { rubric } = require('./interviewReport');

const valid = value => Number.isFinite(value) && value >= 0 && value <= 10;
const mean = (sum, count) => Number((sum / count).toFixed(2));
const sourceId = row => row._id ? String(row._id) : (typeof row.id === 'string' ? row.id : '');

// Consume newest first, keeping only aggregate counters and twelve recent points per series.
async function aggregate(rows, sources) {
  const groups = new Map();
  const roles = new Map();
  const days = new Set();
  const difficultyCounts = { easy: 0, medium: 0, hard: 0 };
  let total = 0, interviews = 0;
  for await (const row of rows) {
    const { kind, type, role, difficulty, interview, interviewContext, completedAt, overallScore } = row;
    if (!completedAt || !valid(overallScore) || !Object.hasOwn(difficultyCounts, difficulty)) continue;
    const report = interview?.report;
    const mcq = kind === 'mcq';
    if (!mcq && (kind !== 'voice' || interview?.state !== 'completed' || report?.partial !== false ||
        report.overallScore !== overallScore || !interviewContext?.mode)) continue;
    const mode = mcq ? 'mcq' : interviewContext.mode;
    if (!mcq && report.mode && report.mode !== mode) continue;
    const version = mcq ? 'accuracy' : report.rubricVersion || 'original';
    const level = interview?.level;
    const company = row.company || '';
    const topic = row.topic || interviewContext?.topic || '';
    const assessment = row.source ? [row.source, row.untimed ? 'untimed' : row.durationMinutes + ' min',
      row.count + ' questions'].join(' / ') : '';
    const key = JSON.stringify([mode, type, version, role, difficulty, level, company, topic, assessment]);
    if (!groups.has(key)) groups.set(key, {
      mode, type, version, role, difficulty, level, company, topic, assessment,
      count: 0, sum: 0, best: 0, trend: [], skills: [],
      distribution: { excellent: 0, good: 0, average: 0, poor: 0 },
    });
    const group = groups.get(key);
    total++;
    if (!mcq) interviews++;
    roles.set(role, (roles.get(role) || 0) + 1);
    difficultyCounts[difficulty]++;
    days.add(new Date(completedAt).toISOString().slice(0, 10));
    const evidenceId=sourceId(row)
    if (sources && evidenceId && !group.latest) group.latest={id:evidenceId,at:completedAt,score:overallScore};
    group.count++;
    group.sum += overallScore;
    group.best = Math.max(group.best, overallScore);
    group.distribution[overallScore >= 8 ? 'excellent' : overallScore >= 6 ? 'good' : overallScore >= 4 ? 'average' : 'poor']++;
    if (group.trend.length < 12) group.trend.unshift({ completedAt, score: overallScore });
    if (mcq && topic) {
      group.skills[0] = { ...(sources && {latest:group.latest}), label: topic, sum: group.sum, count: group.count };
    }
    if (mcq || version !== 'studio-1' || report.mode !== mode) continue;
    for (const label of rubric(mode)) {
      const item = report.skills?.find(skill => skill.label === label);
      if (!valid(item?.score) || !Number.isInteger(item.seq)) continue;
      let skill = group.skills.find(s => s.label === label);
      if (!skill) {
        skill = { label, sum: 0, count: 0 };
        group.skills.push(skill);
      }
      if (sources && evidenceId && !skill.latest) skill.latest={id:evidenceId,at:completedAt,score:item.score};
      skill.sum += item.score;
      skill.count++;
    }
  }
  let streak = 0;
  while (days.has(new Date(Date.now() - streak * 86400000).toISOString().slice(0, 10))) streak++;
  const series = Array.from(groups.values(), ({ sum, skills, ...group }) => ({
    ...group, average: mean(sum, group.count),
    skills: skills.map(({ label, sum, count, latest }) => ({ ...(sources && {latest}), label, count, average: mean(sum, count) }))
      .sort((a, b) => a.average - b.average),
  }));
  return { total, interviews, streak, series, difficultyCounts, uniqueRoles: roles.size,
    topRoles: [...roles].sort((a, b) => b[1] - a[1]).slice(0, 4) };
}

function summary(user, sources=false) {
  return aggregate(Session.find({ user, completedAt: { $type: 'date' }, kind: { $in: ['voice', 'mcq'] } })
    .select('kind type topic source untimed durationMinutes count role company difficulty completedAt overallScore interviewContext.mode interviewContext.topic ' +
      'interview.level interview.state interview.report.partial interview.report.mode interview.report.rubricVersion ' +
      'interview.report.overallScore interview.report.skills.label interview.report.skills.score interview.report.skills.seq')
    .sort('-completedAt -_id').lean().cursor({ batchSize: 100 }), sources);
}

module.exports = { summary };
