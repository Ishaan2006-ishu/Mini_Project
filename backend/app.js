const express   = require('express');
const cors      = require('cors');
const { APP_CONSTANTS } = require('./utils/constants');

const app = express();
app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const corsOrigins = APP_CONSTANTS.CORS_ORIGINS;
app.use(cors({
  origin: corsOrigins,
  credentials: corsOrigins !== '*',
}));
app.use(express.json());

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/sessions', require('./routes/session.routes'));
app.use('/api/plans', require('./routes/plan.routes'));
app.use('/api/companies', require('./routes/company.routes'));
app.use('/api/payments', require('./routes/payment.routes'));
app.use('/api/interview',require('./routes/interview.routes'));

app.get('/', (req, res) =>
  res.json({ message: 'MockMate Pro API ✅' })
);
app.use(require('./middleware/error.middleware'));
module.exports = app;
