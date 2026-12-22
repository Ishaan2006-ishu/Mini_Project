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

function validateReport(raw, turns, count) {
  if (!Array.isArray(raw.questionScores) || raw.questionScores.length !== turns.length) {
    throw Error('Missing evidence');
  }
  const questionScores = turns.map(turn => {
    const item = raw.questionScores.find(entry => entry.seq === turn.seq);
    if (!item) throw Error('Unmatched evidence');
    return {
      seq: turn.seq, score: score(item.score), feedback: text(item.feedback),
      suggestedAnswer: item.suggestedAnswer == null ? undefined : text(item.suggestedAnswer),
    };
  });
  const improvements = list(raw.improvements);
  if (!improvements.length) throw Error('Missing next steps');
  return {
    overallScore: score(raw.overallScore), technicalScore: score(raw.technicalScore),
    communicationScore: score(raw.communicationScore),
    confidenceScore: raw.confidenceScore == null ? undefined : score(raw.confidenceScore),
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

module.exports = { text, validateReport, unscored };
