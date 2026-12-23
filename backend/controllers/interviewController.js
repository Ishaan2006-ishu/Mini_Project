const { CreditError } = require('../services/credits');
const interviews = require('../services/interview.service');

const endpoint = action => async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    const row = await action(req);
    const session = interviews.view(row);
    res.status(200).json({ success: true, session, sessionId: row._id,
      firstQuestion: session.turns[0]?.question, evaluation: session.report });
  } catch (error) {
    if (error instanceof CreditError || error instanceof interviews.InterviewError) {
      return res.status(error.status).json({ success: false, message: error.message, sessionId: error.sessionId });
    }
    res.status(503).json({ success: false, message: 'Interview unavailable. Reload saved progress before retrying.' });
  }
};

exports.startInterview = endpoint(req => interviews.start(req.user.id, req.body));
exports.respondToAnswer = endpoint(req => interviews.respond(req.user.id, req.params.id, req.body));
exports.finishInterview = endpoint(req => interviews.finish(req.user.id, req.params.id, req.body));
