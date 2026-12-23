const express = require('express');
const router  = express.Router();
const {
  register,
  forgotPassword,
  resetPassword,
  login, google, exportMe, deleteRequest,
  getMe,
  updateMe,
} = require('../controllers/auth.controller');
const protect = require('../middleware/auth.middleware');

const limits = require('../middleware/authLimits');
const send = limits('send', 5, 30);
const verify = limits('verify', 10, 60);

const { browserOrigin } = require('../middleware/browserOrigin');
const sessions = require('../services/authSession');
router.use(browserOrigin);
router.post('/google', limits('google', null, 30),
  (req, res, next) => req.body?.link === true ? protect(req, res, next) : next(), google);
router.post('/refresh', sessions.refresh);
router.post('/logout', sessions.logout);
router.post('/me/export', protect, exportMe);
router.post('/me/delete-request', protect, deleteRequest);

router.post('/register', send, register);
router.post('/forgot-password', send, forgotPassword);
router.post('/reset-password', verify, resetPassword);
router.post('/login', limits('login', 10, 60), login);
router.get('/me',          protect, getMe);
router.patch('/me',        protect, updateMe);

// Do not expose provider errors, database queries or duplicate key values.
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === 11000) {
    return res.status(409).json({ success: false, message: 'Request conflict. Please try again.' });
  }
  res.status(500).json({ success: false, message: 'Authentication request failed. Please try again.' });
});

module.exports = router;
