const jwt  = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  // Expect: Authorization: Bearer <token>
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized — no token provided',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (decoded.kind && decoded.kind !== 'access') return res.status(401).json({ message: 'Access token required.' });
    // Support old and new token payload formats: { id }, { userId }, { _id }
    const userId = decoded?.id || decoded?.userId || decoded?._id;

    if (typeof userId !== 'string' || !/^[a-f0-9]{24}$/i.test(userId)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token payload',
      });
    }

    req.user = await User.findById(userId).select('-password');

    if (!req.user || (decoded.version ?? 0) !== (req.user.tokenVersion ?? 0)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token',
      });
    }
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
    });
  }
};

module.exports = protect;
module.exports.requireRole = role => (req, res, next) => {
  if (req.user?.role !== role) return res.status(403).json({ message: 'Insufficient permissions.' });
  next();
};
