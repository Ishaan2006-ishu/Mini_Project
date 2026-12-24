const mongoose = require('mongoose');

// Deterministic primary keys provide uniqueness without startup index changes.
const options = { autoCreate: false, autoIndex: false, versionKey: false, strict: 'throw' };
const id = { type: String, required: true };
const units = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const user = { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true };
const createdAt = { type: Date, default: Date.now, immutable: true };
function model(name, fields) {
  return mongoose.model(name, new mongoose.Schema({ _id: id, ...fields }, options));
}

const Wallet = model('Wallet', { available: units, reserved: units });
const ledger = new mongoose.Schema({
  _id: id, user, createdAt, referenceId: id, actor: id, type: id, activity: String,
  availableDelta: Number, reservedDelta: Number, available: units, reserved: units,
}, options);
ledger.pre(['updateOne', 'updateMany', 'replaceOne', 'findOneAndReplace', 'findOneAndUpdate',
  'findOneAndDelete', 'deleteOne', 'deleteMany', 'bulkWrite'], () => { throw Error('Append-only ledger'); });
ledger.pre('save', function () { if (!this.isNew) throw Error('Append-only ledger'); });
const LedgerEntry = mongoose.model('LedgerEntry', ledger);
const CreditReservation = model('CreditReservation', {
  user, createdAt, pricingVersion: id, activity: id, fingerprint: id, amount: units,
  entitlement: String, untimed: Boolean,
  expiresAt: { type: Date, required() { return !(this.activity === 'mcq' && this.untimed); } },
  state: { type: String, enum: ['reserved', 'settled', 'released', 'refunded'], required: true },
});
const Entitlement = model('Entitlement', {
  user, planId: id, activity: id, startsAt: Date, expiresAt: Date,
  limit: units, used: units, status: { type: String, enum: ['active', 'revoked'] },
});
const WebhookEvent = model('WebhookEvent', { createdAt, digest: id, orderId: id, outcome: id });
module.exports = { Wallet, LedgerEntry, CreditReservation, Entitlement, WebhookEvent };
