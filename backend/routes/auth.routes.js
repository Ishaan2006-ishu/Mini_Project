const express = require('express');
const router  = express.Router();
const {
  register,
  verifyOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
  login,
  getMe,
  updateMe,
} = require('../controllers/auth.controller');
const protect = require('../middleware/auth.middleware');

const limits = require('../middleware/authLimits');
const send = limits('send', 5, 30);
const verify = limits('verify', 10, 60);

router.post('/register', send, register);
router.post('/verify-otp', verify, verifyOtp);
router.post('/resend-otp', send, resendOtp);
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
