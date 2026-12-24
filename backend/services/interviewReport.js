function text(value, max = 2000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw Error('Invalid text');
  return value.trim();
}

function score(value) {
  if (!Number.isFinite(value) || value < 0 || value > 10) throw Error('Invalid score');
  return value;
}

function list(values) {
  if (!Array.isArray(values) || values.length > 12) throw Error('Invalid feedback');
  return values.map(value => text(value, 1000));
}

const reasoning = {
  technical: 'Technical reasoning', hr: 'Behavioral reasoning', company: 'Role-specific judgment',
  jd: 'Evidence against job requirements', resume: 'Project ownership and evidence',
};

function rubric(mode) {
  return [reasoning[mode], 'Clarity', 'Answer structure'];
}

function validateReport(raw, turns, count, mode) {
  const skills = mode && rubric(mode).map((label, index) => {
    const skill = raw.skills?.[index];
    if (!Array.isArray(raw.skills) || raw.skills.length !== 3 || skill?.label !== label) throw Error('Missing skill');
    const missing = skill.score === null;
    if (missing ? skill.seq != null : !turns.some(turn => turn.seq === skill.seq)) throw Error('Invalid skill reference');
    return { label, score: missing ? null : score(skill.score), reasoning: text(skill.reasoning), seq: skill.seq };
  });
  if (skills && !skills.some(skill => skill.score !== null)) throw Error('Unsupported overall score');
  if (!Array.isArray(raw.questionScores) || raw.questionScores.length !== turns.length) {
    throw Error('Missing evidence');
  }
  const questionScores = turns.map(turn => {
    const item = raw.questionScores.find(entry => entry.seq === turn.seq);
    if (!item) throw Error('Unmatched evidence');
    const evidence = mode ? text(item.evidence, 4000) : undefined;
    if (mode && !turn.answer.includes(evidence)) throw Error('Unverified quote');
    return {
      evidence, seq: turn.seq, score: score(item.score), feedback: text(item.feedback),
      suggestedAnswer: !mode && item.suggestedAnswer == null ? undefined : text(item.suggestedAnswer),
    };
  });
  const improvements = list(raw.improvements);
  if (!improvements.length) throw Error('Missing next steps');
  return {
    overallScore: score(raw.overallScore),
    ...(mode ? { mode, rubricVersion: 'studio-1', skills } : {
      technicalScore: score(raw.technicalScore), communicationScore: score(raw.communicationScore),
    }),
    summary: text(raw.summary, 4000), strengths: list(raw.strengths), weaknesses: list(raw.weaknesses),
    improvements, questionScores, partial: turns.length < count,
    reason: turns.length < count ? 'Only the confirmed answers were evaluated.' : undefined,
  };
}

function unscored(reason) {
  return {
    partial: true, reason, overallScore: null, summary: 'No final score is available.',
    strengths: [], weaknesses: [], improvements: [], questionScores: [],
  };
}

module.exports = { text, rubric, validateReport, unscored };
