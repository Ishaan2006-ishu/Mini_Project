const express  = require('express');
const router   = express.Router();
const protect  = require('../middleware/auth.middleware');
const {
  control, startInterview,
  respondToAnswer,
  finishInterview,
} = require('../controllers/interviewController');

router.post('/start',          protect, startInterview);
router.post('/:id/respond',    protect, respondToAnswer);
router.post('/:id/finish',     protect, finishInterview);

for (const action of ['pause', 'resume', 'cancel']) {
  router.post('/:id/' + action, protect, control(action));
}

module.exports = router