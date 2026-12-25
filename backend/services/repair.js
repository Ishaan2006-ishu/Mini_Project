const { CreditReservation } = require('../models/accounting');
const Session = require('../models/Session');
const credits = require('./credits');

async function repair(hold) {
  if (hold.activity === 'full') return require('./fullMock').expire(String(hold.user), hold._id);
  if (hold.activity === 'resume') return require('./resume/analysis').repair(hold);
  const id = hold._id;
  const user = String(hold.user);
  const row = await Session.findOne({ _id: id, user, creditReservationId: id }).lean();
  if (row?.kind === 'mcq') return require('./mcq.service').readOrSubmit(user, id);
  if (row?.kind === 'voice') return require('./interview.service').abandon(row);
  if (!row && hold.activity === 'mcq') {
    // A generation worker may have committed after our first read.
    await credits.atomic(async session => {
      const stale = await CreditReservation.exists({ _id: id, user, state: 'reserved',
        expiresAt: { $lte: new Date() } }).session(session);
      if (stale && !await Session.exists({ _id: id }).session(session)) {
        await credits.transition(user, id, 'released', session);
      }
    });
  }
}

async function schedule() {
  try {
    const holds = await CreditReservation.find({ state: 'reserved', expiresAt: { $lte: new Date() } })
      .sort('expiresAt').limit(50).lean();
    for (const hold of holds) {
      try { await repair(hold); } catch { console.warn('Expired reservation requires retry'); }
    }
  } catch { console.warn('Reservation scan unavailable'); }
  setTimeout(schedule, 60000).unref();
}

module.exports = { repair, schedule };
