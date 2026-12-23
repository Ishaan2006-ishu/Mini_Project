const payments = require('../services/payment.service');
const Transaction = require('../models/Transaction');

function historyItem(row) {
  const { _id, planId, planName, planPrice, planPeriod, amount, currency, status,
    razorpayOrderId, razorpayPaymentId, reviewRequired, createdAt } = row;
  return { _id, planId, planName, planPrice, planPeriod, amount, currency, status,
    razorpayOrderId, razorpayPaymentId, reviewRequired, createdAt };
}

// The global handler logs stacks. Never forward provider or database payloads.
const endpoint = handler => async (req, res) => {
  try {
    const data = await handler(req);
    res.status(200).json({ success: true, ...data });
  } catch (error) {
    if (error instanceof payments.PaymentError || error instanceof require('../services/credits').CreditError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'Payment reference already recorded.' });
    }
    res.status(503).json({
      success: false, message: 'Payment service unavailable. Check your history before retrying.',
    });
  }
};

exports.endpoint = endpoint;
exports.createOrder = endpoint(req => payments.createOrder(req.user.id, req.body?.planId, req.body?.version, req.body?.requestKey));
exports.verifyPayment = endpoint(req => payments.verify(req.user, req.body));
exports.getTransactionHistory = endpoint(async req => {
  const rows = await Transaction.find({ user: req.user.id })
    .select('planId planName planPrice planPeriod amount currency status razorpayOrderId razorpayPaymentId reviewRequired createdAt')
    .sort('-createdAt').limit(50).lean();
  return { transactions: rows.map(historyItem) };
});
exports.cancelTransaction = endpoint(async req => {
  const row = await payments.cancel(req.user.id, req.params.transactionId);
  return { message: 'Transaction cancelled successfully', transaction: historyItem(row) };
});
