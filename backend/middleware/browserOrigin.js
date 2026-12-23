const { CORS_ORIGINS, NODE_ENV } = require('../utils/constants').APP_CONSTANTS;
const origins = CORS_ORIGINS === '*' ?
  (NODE_ENV === 'production' ? [] : ['http://localhost:3000']) :
  CORS_ORIGINS.filter(origin => /^https?:\/\//.test(origin));

function browserOrigin(req, res, next) {
  const origin = req.get('Origin');
  if ((origin && !origins.includes(origin)) ||
      (/^\/(refresh|logout)\/?$/i.test(req.path) && !origin)) {
    return res.status(403).json({ success: false, message: 'Untrusted browser origin.' });
  }
  next();
}
module.exports = { origins, browserOrigin };
