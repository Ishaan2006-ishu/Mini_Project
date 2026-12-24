const router = require('express').Router();
const protect = require('../middleware/auth.middleware');
const reports = require('../services/reports');
const mcq = require('../services/mcq.service');

function endpoint(action) {
  return async (req, res) => {
    try {
      res.json(await action(req.user.id, req));
    } catch (error) {
      if (error instanceof mcq.AttemptError) return res.status(error.status).json({ message: error.message });
      res.status(503).json({ message: 'Report unavailable. Please retry.' });
    }
  };
}

router.get('/reports', protect, endpoint((user, req) => mcq.history(user, req.query, true)));
router.get('/reports/:id', protect, endpoint((user, req) => reports.read(user, req.params.id)));
router.get('/reports/:id/export', protect, endpoint(async (user, req) =>
  ({ text: reports.format(await reports.read(user, req.params.id)) })));
router.post('/reports/:id/retry', protect, endpoint((user, req) => reports.retry(user, req.params.id, req.body)));
router.get('/analytics/summary', protect, endpoint(require('../services/analytics').summary));

module.exports = router;
