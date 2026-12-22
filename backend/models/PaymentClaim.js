const mongoose = require('mongoose');

// The built-in unique _id index claims a payment once, without adding a
// unique index over incomplete or duplicated historical transaction data.
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  user: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  transaction: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
}, { autoCreate: false, autoIndex: false, versionKey: false });

module.exports = mongoose.model('PaymentClaim', schema);
