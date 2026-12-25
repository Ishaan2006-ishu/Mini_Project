const express   = require('express');
const cors      = require('cors');
const protect = require('./middleware/auth.middleware');
const requestContext = require('./middleware/requestContext');
const apiRateLimit = require('./middleware/apiRateLimit');
const mongoose = require('mongoose');

const app = express();
app.disable('x-powered-by');
if (/^\d+$/.test(process.env.TRUST_PROXY || '') && Number(process.env.TRUST_PROXY) > 0) {
  app.set('trust proxy', Number(process.env.TRUST_PROXY));
}
app.use(requestContext);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(self)',
  });
  next();
});
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
app.use('/api', apiRateLimit());

const corsOrigins = require('./middleware/browserOrigin').origins;
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));
app.get('/api/health/live', (req, res) => res.status(200).json({
  success: true, status: 'live', requestId: req.requestId,
}));
app.get('/api/health/ready', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ success: false, status: 'not-ready', requestId: req.requestId });
  }
  try {
    await mongoose.connection.db.admin().ping();
    return res.status(200).json({ success: true, status: 'ready', requestId: req.requestId });
  } catch {
    return res.status(503).json({ success: false, status: 'not-ready', requestId: req.requestId });
  }
});
app.post('/api/billing/webhooks/razorpay', express.raw({ type: 'application/json', limit: '128kb', inflate: false }),
  require('./controllers/payment.controller').endpoint(req => require('./services/reconciliation').webhook(
    req.body, req.get('x-razorpay-signature'), req.get('x-razorpay-event-id'))));
app.use('/api/resumes', require('./routes/resume.routes'));
app.use(express.json());
app.use('/api', require('./routes/coach.routes'));
app.use('/api/lab', require('./routes/lab.routes'));
app.use('/api', require('./routes/billing.routes'));

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api', require('./routes/practice.routes'));
app.use('/api', require('./routes/report.routes'));
app.use('/api/sessions', require('./routes/session.routes'));
app.use('/api/plans', require('./routes/plan.routes'));
app.use('/api', require('./routes/company.routes'));
app.use('/api/payments', require('./routes/payment.routes'));
app.use('/api/interview',require('./routes/interview.routes'));

app.get('/api/admin/users/:id', protect, protect.requireRole('admin'), async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.sendStatus(400);
  const user = await require('./models/User').findById(req.params.id);
  if (!user) return res.sendStatus(404);
  res.json({ id: user.id, role: user.role, deletionRequestedAt: user.deletionRequestedAt || null });
});

app.get('/api/admin/metrics', protect, protect.requireRole('admin'), (req, res) => {
  const memory = process.memoryUsage();
  res.json({
    uptimeSeconds: Math.round(process.uptime()),
    databaseReadyState: mongoose.connection.readyState,
    node: process.version,
    memory: {
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      externalBytes: memory.external,
    },
  });
});

app.get('/', (req, res) =>
  res.json({ message: 'MockMate Pro API ✅' })
);
app.use(require('./middleware/error.middleware'));
module.exports = app;
