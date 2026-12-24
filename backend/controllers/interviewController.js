const { CreditError } = require('../services/credits');
const interviews = require('../services/interview.service');

const endpoint = action => async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    const row = await action(req);
    const session = interviews.view(row);
    const pending = session.jobState === 'running';
    res.status(pending ? 202 : 200).json({ success: true, ...(pending && { jobId: session.jobId }), session, sessionId: row._id,
      firstQuestion: session.turns[0]?.question, evaluation: session.report });
  } catch (error) {
    if (error instanceof CreditError || error instanceof interviews.InterviewError) {
      return res.status(error.status).json({ success: false, message: error.message, sessionId: error.sessionId });
    }
    res.status(503).json({ success: false, message: 'Interview unavailable. Reload saved progress before retrying.' });
  }
};

function payload(req) {
  const key = req.get('Idempotency-Key');
  if (!key) return req.body;
  if (req.body?.requestKey && req.body.requestKey !== key) {
    throw new interviews.InterviewError(400, 'Conflicting request keys.');
  }
  return { ...req.body, requestKey: key };
}

exports.startInterview = endpoint(req => interviews.start(req.user.id, payload(req), req.user));
exports.respondToAnswer = endpoint(req => interviews.respond(req.user.id, req.params.id, payload(req)));
exports.finishInterview = endpoint(req => interviews.finish(req.user.id, req.params.id, req.body));

exports.control = action => endpoint(req => interviews.control(req.user.id, req.params.id, req.body, action));
