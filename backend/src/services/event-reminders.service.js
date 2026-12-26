// Two short emails for people who registered: one on the day of the live practice, one on race day.
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const SiteSetting = require('../models/site-setting.model');
const { EventEntry } = require('../models/event.model');
const email = require('./email.service');
const rules = require('./event-rules');

const KINDS = ['practice', 'race'];
const BUDGET_MS = 4 * 60 * 1000; // stop well inside the server's time limit; the next run carries on
const indiaDay = (value) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const indiaTime = (value) => new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
const site = () => env.eventOrigin || 'https://events.setbget.in';

/** Which reminder belongs to this day, if any. */
const due = (cfg, now = Date.now()) => (indiaDay(now) === indiaDay(cfg.practiceStart) ? 'practice' : indiaDay(now) === indiaDay(cfg.qualifyStart) ? 'race' : null);

const unsubscribeToken = (id) => jwt.sign({ sub: String(id), use: 'unsubscribe' }, env.jwtSecret, { issuer: 'get-set-type', expiresIn: '30d' });
function entryFromToken(token) {
  try {
    const data = jwt.verify(token, env.jwtSecret, { issuer: 'get-set-type' });
    return data.use === 'unsubscribe' ? data.sub : null;
  } catch { return null; }
}

function message(kind, cfg, entry) {
  const stop = `${site()}/unsubscribe?t=${encodeURIComponent(unsubscribeToken(entry._id))}`;
  const body = kind === 'practice'
    ? [`Live practice is today at ${indiaTime(cfg.practiceStart)} (India time).`, `It lasts ${cfg.practiceMinutes} minutes and does not count. Open this a few minutes early: ${site()}/type/practice`]
    : [`Race day is here. Qualifying is open from ${indiaTime(cfg.qualifyStart)} to ${indiaTime(cfg.qualifyEnd)} (India time).`, `You have ${cfg.attempts} attempts of ${cfg.qualifyMinutes} minutes, and your best one counts: ${site()}/race`];
  return {
    subject: kind === 'practice' ? 'Get Set Type: live practice is today' : 'Get Set Type: qualifying is today',
    text: [`Hi ${entry.name},`, '', ...body, '', 'Set Become Get', '', `To stop these reminders: ${stop}`].join('\n'),
  };
}

async function deliver(kind, { cfg, send = email.sendMail, now = () => Date.now() } = {}) {
  const config = cfg || rules.settings((await SiteSetting.findOne({ key: 'get-set-type' }).lean())?.value);
  const which = kind || due(config, now());
  if (!KINDS.includes(which)) return { kind: null, sent: 0 };
  if (!email.configured()) return { kind: which, sent: 0, reason: 'email-not-configured' };
  const list = await EventEntry.find({ status: 'active', reminders: { $ne: false }, reminded: { $ne: which } }).select('name user').populate('user', 'email').lean();
  const began = now();
  let sent = 0, failed = 0;
  for (let i = 0; i < list.length && now() - began < BUDGET_MS && !(failed >= 5 && !sent); i += 5) {
    await Promise.all(list.slice(i, i + 5).map(async (entry) => {
      if (!entry.user?.email) return;
      // Claim first: a second run at the same moment then skips this person.
      const claim = await EventEntry.updateOne({ _id: entry._id, reminded: { $ne: which } }, { $addToSet: { reminded: which } });
      if (!claim.modifiedCount) return;
      try { await send({ to: entry.user.email, ...message(which, config, entry) }); sent += 1; }
      catch { failed += 1; await EventEntry.updateOne({ _id: entry._id }, { $pull: { reminded: which } }); }
    }));
  }
  return { kind: which, sent, failed, waiting: list.length - sent - failed };
}

module.exports = { due, deliver, message, unsubscribeToken, entryFromToken };
