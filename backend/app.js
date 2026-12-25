const express   = require('express');
const cors      = require('cors');
const protect = require('./middleware/auth.middleware');

const app = express();
app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const corsOrigins = require('./middleware/browserOrigin').origins;
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));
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

app.get('/', (req, res) =>
  res.json({ message: 'MockMate Pro API ✅' })
);
app.use(require('./middleware/error.middleware'));
module.exports = app;
