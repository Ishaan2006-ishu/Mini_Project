const express = require('express');
const protect = require('../middleware/auth.middleware');
const payments = require('../controllers/payment.controller');
const pricing = require('../services/pricing');
const credits = require('../services/credits');
const recovery = require('../services/reconciliation');
const { LedgerEntry } = require('../models/accounting');
const router = express.Router();

router.get('/wallet', protect, payments.endpoint(async req => ({ wallet: await credits.summary(req.user) })));
router.get('/wallet/ledger', protect, payments.endpoint(async req => {
  const filter = { user: req.user.id };
  const { before, key } = req.query;
  if (before || key) {
    const date = new Date(before);
    if (!Number.isFinite(+date) || typeof key !== 'string' || key.length > 200) {
      throw new credits.CreditError('Invalid page.', 400);
    }
    filter.$or = [{ createdAt: { $lt: date } }, { createdAt: date, _id: { $lt: key } }];
  }
  const entries = await LedgerEntry.find(filter).select('type activity createdAt availableDelta reservedDelta available reserved')
    .sort({ createdAt: -1, _id: -1 }).limit(51).lean();
  return { entries: entries.slice(0, 50), more: entries.length > 50 };
}));
router.get('/billing/plans', protect, payments.endpoint(() => ({ plans: pricing.catalogue() })));
router.get('/billing/transactions', protect, payments.getTransactionHistory);
router.post('/billing/orders', protect, payments.createOrder);
router.post('/billing/verify', protect, payments.verifyPayment);
// Only reverse an existing settled activity. No arbitrary balance edits.
router.post('/admin/credits/adjust', protect, protect.requireRole('admin'),
  payments.endpoint(async req => {
    const { userId, reservationId, reason } = req.body || {};
    if (!pricing.enabled() || ![userId, reservationId].every(id =>
      typeof id === 'string' && /^[a-f0-9]{24}$/.test(id))) {
      throw new credits.CreditError('Invalid refund request.', 400);
    }
    await credits.refund(req.user, userId, reservationId, reason);
    return { outcome: 'refunded' };
  }));
router.post('/admin/payments/:id/reconcile', protect, protect.requireRole('admin'),
  payments.endpoint(async req => {
    if (!/^[a-f0-9]{24}$/i.test(req.params.id)) throw new credits.CreditError('Invalid transaction ID.', 400);
    return { outcome: await recovery.reconcile({ _id: req.params.id }, req.user.id) };
  }));
module.exports = router;
