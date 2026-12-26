const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { env } = require('../config/env');
const SiteSetting = require('../models/site-setting.model');
const { User } = require('../models');
const { EventEntry, EventAttempt, EventText, EventWord } = require('../models/event.model');
const reminders = require('../services/event-reminders.service');
const email = require('../services/email.service');
const words = require('../services/event-words');
const rules = require('../services/event-rules');
const { AppError, success } = require('../utils/http');

const KEY = 'get-set-type';
const SEND_WINDOW_MS = 20 * 1000; // time for the last words to arrive after the clock stops
const LEAD_MS = 4000; // a live round's text is handed out this long before it starts
const JOIN_MS = 5 * 60 * 1000; // people can take their place in a live round this early, without its text
const ISSUER = 'get-set-type';

async function config() { return rules.settings((await SiteSetting.findOne({ key: KEY }).lean())?.value); }
// Racers and visitors may see settings a few seconds old, so a crowd does not read them from the database again and again.
let recent = { value: null, until: 0 };
async function quickConfig() {
  if (Date.now() >= recent.until) recent = { value: await config(), until: Date.now() + 3000 };
  return recent.value;
}
async function saveConfig(changes, userId) {
  const set = Object.fromEntries(Object.entries(changes).map(([key, value]) => [`value.${key}`, value]));
  const item = await SiteSetting.findOneAndUpdate({ key: KEY }, { $set: { ...set, updatedBy: userId } }, { new: true, upsert: true, setDefaultsOnInsert: true }).lean();
  recent = { value: null, until: 0 };
  return rules.settings(item.value);
}
const publicConfig = ({ limits, markers, words: message, ...rest }) => ({ ...rest, markers: rest.finalistsLocked ? { phone: markers.phone, keyboard: markers.keyboard } : null });
const minutesOf = (cfg, round) => cfg[`${round}Minutes`];
const roundStart = (cfg, round) => Date.parse(cfg[`${round}Start`]);

/* ---- Everyone ---- */
const row = ({ name, avatar, device, best, place }) => ({ name, avatar, device, wpm: best?.wpm, accuracy: best?.accuracy, place });
const boardFilter = (device) => ({ status: 'active', device, 'best.wpm': { $gt: 0 } });
const boardSort = { 'best.wpm': -1, 'best.accuracy': -1, 'best.at': 1 };

const home = async (req, res) => {
  const cfg = await quickConfig();
  const [phone, keyboard, phones, keyboards, finalists] = await Promise.all([
    ...['phone', 'keyboard'].map((device) => EventEntry.find(boardFilter(device)).sort(boardSort).limit(50).lean()),
    ...['phone', 'keyboard'].map((device) => EventEntry.countDocuments({ status: 'active', device })),
    cfg.finalistsLocked ? EventEntry.find({ finalist: true, status: 'active' }).sort(boardSort).lean() : [],
  ]);
  res.set('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=20');
  success(res, { config: publicConfig(cfg), entries: { phone: phones, keyboard: keyboards }, board: { phone: phone.map(row), keyboard: keyboard.map(row) }, finalists: finalists.map(row), now: Date.now() });
};

async function liveRows(round, cfg) {
  const list = await EventAttempt.find({ round, voided: false }).select('entry device live wpm accuracy finishedAt').sort({ 'live.wpm': -1 }).limit(round === 'final' ? 40 : 200).lean();
  const people = new Map((await EventEntry.find({ _id: { $in: list.map((item) => item.entry) }, status: 'active' }).select('name avatar device').lean()).map((item) => [String(item._id), item]));
  return list.filter((item) => people.has(String(item.entry))).map((item) => {
    const { name, avatar, device } = people.get(String(item.entry));
    const wpm = item.finishedAt ? item.wpm : item.live?.wpm || 0, accuracy = item.finishedAt ? item.accuracy : item.live?.accuracy || 0;
    return { entry: item.entry, name, avatar, device, wpm, accuracy, done: Boolean(item.finishedAt), eligible: accuracy >= cfg.minAccuracy, score: rules.finalScore(wpm, cfg.markers[device]) };
  }).sort((a, b) => b.eligible - a.eligible || b.score - a.score || b.accuracy - a.accuracy);
}
const live = async (req, res) => {
  const cfg = await quickConfig();
  const round = req.params.round;
  const start = roundStart(cfg, round), end = start + minutesOf(cfg, round) * 60000;
  const rows = Date.now() >= start ? (await liveRows(round, cfg)).slice(0, 20).map(({ entry, ...rest }) => rest) : [];
  res.set('Cache-Control', 'public, max-age=0, s-maxage=2, stale-while-revalidate=3');
  success(res, { round, start, end, rows, published: cfg.resultsPublished, now: Date.now() });
};

// Waiting pages ask for this often, so it needs no account and almost never the database.
const clock = async (req, res) => {
  const { practiceStart, finalStart } = await quickConfig();
  res.set('Cache-Control', 'no-store');
  success(res, { practiceStart, finalStart, now: Date.now() });
};
// One shared copy of a live round's text, so a whole crowd can start in the same second.
const liveText = async (req, res) => {
  const cfg = await quickConfig(), round = req.params.round;
  const startsAt = roundStart(cfg, round), minutes = minutesOf(cfg, round);
  res.set('Cache-Control', 'no-store');
  if (Date.now() < startsAt - LEAD_MS) throw new AppError(425, 'TOO_EARLY', 'This round has not started yet.');
  const text = await textFor(round, minutes);
  res.set('Cache-Control', 'public, max-age=0, s-maxage=5');
  success(res, { text, startsAt, endsAt: startsAt + minutes * 60000 });
};

/* ---- The person signed in ---- */
const registerSchema = z.object({ reminders: z.boolean().optional(),
  name: z.string().max(60), device: z.enum(['phone', 'keyboard']), avatar: z.number().int().min(0).max(9),
  ageOk: z.literal(true, { errorMap: () => ({ message: 'Confirm your age to enter.' }) }), rulesOk: z.literal(true, { errorMap: () => ({ message: 'Agree to the rules to enter.' }) }),
}).strict();
const findEntry = (req) => EventEntry.findOne({ user: req.user._id });
const mine = ({ _id, name, device, avatar, status, removedReason, best, finalist, place, createdAt, reminders: wantsMail }) => ({ reminders: wantsMail !== false, id: _id, name, device, avatar, status, removedReason, best: best && { wpm: best.wpm, accuracy: best.accuracy, at: best.at }, finalist, place, createdAt });
const summary = ({ _id, round, number, startsAt, endsAt, finishedAt, wpm, accuracy, voided }) => ({ id: _id, round, number, startsAt, endsAt, finishedAt, wpm, accuracy, voided });

const attemptsOf = (entryId) => EventAttempt.find({ entry: entryId }).select('-text -typed -samples').sort({ startsAt: 1 }).lean();
const isLate = (attempt) => !attempt.finishedAt && attempt.endsAt < Date.now() - SEND_WINDOW_MS;

const me = async (req, res) => {
  const cfg = await quickConfig();
  let fresh = await EventEntry.findOne({ user: req.user._id }).lean();
  let attempts = fresh ? await attemptsOf(fresh._id) : [];
  if (attempts.some(isLate)) {
    await settle({ entry: fresh._id }, cfg);
    [fresh, attempts] = await Promise.all([EventEntry.findById(fresh._id).lean(), attemptsOf(fresh._id)]);
  }
  let rank = null;
  if (fresh?.best?.wpm && fresh.status === 'active') {
    const { wpm, accuracy, at } = fresh.best;
    rank = 1 + await EventEntry.countDocuments({ status: 'active', device: fresh.device, $or: [{ 'best.wpm': { $gt: wpm } }, { 'best.wpm': wpm, 'best.accuracy': { $gt: accuracy } }, { 'best.wpm': wpm, 'best.accuracy': accuracy, 'best.at': { $lt: at } }] });
  }
  success(res, { account: { name: req.user.name, admin: ['ADMIN', 'SUPER_ADMIN'].includes(req.user.role) }, entry: fresh ? { ...mine(fresh), rank } : null, attempts: attempts.map(summary), config: publicConfig(cfg), now: Date.now() });
};

const register = async (req, res) => {
  const cfg = await config();
  const name = rules.cleanName(req.body.name);
  if ([...name].length < 2) throw new AppError(400, 'NAME', 'Write a name with at least 2 letters.');
  const existing = await findEntry(req);
  if (existing) {
    if (existing.status !== 'active') throw new AppError(403, 'REMOVED', 'This entry was removed by the organiser.');
    if (existing.finalist || cfg.finalistsLocked) throw new AppError(409, 'LOCKED', 'Entries can no longer be changed.');
    if (existing.device !== req.body.device && await EventAttempt.exists({ entry: existing._id, round: 'qualify' })) throw new AppError(409, 'DEVICE_LOCKED', 'You have already raced, so phone or keyboard can no longer be changed.');
    Object.assign(existing, { name, device: req.body.device, avatar: req.body.avatar });
    if (req.body.reminders !== undefined) existing.reminders = req.body.reminders;
    await existing.save();
    return success(res, { entry: mine(existing) });
  }
  const open = rules.phase(cfg, Date.now()).registration;
  if (open !== 'open') throw new AppError(403, 'REGISTRATION_CLOSED', open === 'before' ? 'Registration has not opened yet.' : 'Registration is closed.');
  const entry = await EventEntry.create({ user: req.user._id, name, device: req.body.device, avatar: req.body.avatar, reminders: req.body.reminders !== false, agreedAt: new Date() });
  success(res, { entry: mine(entry) }, 201);
};

/* ---- Racing ---- */
const attemptToken = (attempt) => jwt.sign({ sub: String(attempt._id), round: attempt.round, start: attempt.startsAt.getTime() }, env.jwtSecret, { issuer: ISSUER, expiresIn: '30m' });
const hidden = (attempt) => attempt.round !== 'qualify' && Date.now() < attempt.startsAt.getTime() - LEAD_MS;
const running = (attempt) => ({ id: attempt._id, round: attempt.round, number: attempt.number, text: hidden(attempt) ? null : attempt.text, typed: attempt.typed, startsAt: attempt.startsAt.getTime(), endsAt: attempt.endsAt.getTime(), now: Date.now(), token: attemptToken(attempt) });

const pools = new Map();
async function paragraphs(pool) {
  const kept = pools.get(pool);
  if (kept && Date.now() < kept.until) return kept.bodies;
  const bodies = (await EventText.find({ pool }).sort({ _id: 1 }).lean()).map((item) => item.body);
  if (bodies.length) pools.set(pool, { bodies, until: Date.now() + 10000 });
  return bodies;
}
async function textFor(round, minutes) {
  // Everyone in a live round types the same text: the paragraphs always come in the same order.
  const bodies = await paragraphs(round);
  if (!bodies.length) throw new AppError(503, 'NO_TEXTS', 'This round is not ready yet. Please tell the organiser.');
  if (round === 'qualify') return rules.buildText(bodies, minutes, () => crypto.randomInt(2 ** 32) / 2 ** 32);
  return rules.buildText(bodies, minutes, () => 0.999999);
}

const start = async (req, res) => {
  const asked = Date.now();
  const round = req.params.round;
  const cfg = await quickConfig();
  const entry = await findEntry(req);
  if (!entry) throw new AppError(403, 'NOT_REGISTERED', 'Register first.');
  if (entry.status !== 'active') throw new AppError(403, 'REMOVED', 'This entry was removed by the organiser.');
  const all = await attemptsOf(entry._id);
  if (all.some(isLate)) await settle({ entry: entry._id }, cfg);
  const now = Date.now();
  const before = all.filter((item) => item.round === round);
  const open = before.find((item) => !item.finishedAt && item.endsAt > now);
  if (open) return success(res, running(await EventAttempt.findById(open._id)));
  const minutes = minutesOf(cfg, round);
  const number = before.length + 1;
  let startsAt;
  if (round === 'qualify') {
    const state = rules.phase(cfg, now).qualify;
    if (state !== 'open') throw new AppError(403, 'ROUND_CLOSED', state === 'before' ? 'Qualifying has not started yet.' : 'Qualifying is over.');
    if (number > cfg.attempts) throw new AppError(403, 'NO_ATTEMPTS', 'You have used all your attempts.');
    // Time to open the phone keyboard. When the database is slow, saving is slow too, so that wait is added.
    startsAt = now + 6000 + Math.min(now - asked, 20000);
  } else {
    if (round === 'final' && !entry.finalist) throw new AppError(403, 'NOT_FINALIST', 'Only the finalists race in this round.');
    startsAt = roundStart(cfg, round);
    if (now < startsAt - JOIN_MS) throw new AppError(425, 'TOO_EARLY', 'This round has not started yet.');
    if (now >= startsAt + minutes * 60000) throw new AppError(403, 'ROUND_CLOSED', 'This round is over.');
    if (before.length) throw new AppError(403, 'NO_ATTEMPTS', 'You have already raced in this round.');
  }
  const text = await textFor(round, minutes);
  try {
    success(res, running(await EventAttempt.create({ entry: entry._id, round, number, device: entry.device, text, startsAt: new Date(startsAt), endsAt: new Date(startsAt + minutes * 60000) })), 201);
  } catch (error) {
    // Two taps at once: both get the one attempt that was made.
    const same = error.code === 11000 && await EventAttempt.findOne({ entry: entry._id, round, number });
    if (!same) throw error;
    success(res, running(same));
  }
};

const signalsSchema = z.object({ paste: z.number(), blocked: z.number(), left: z.number(), script: z.number(), keys: z.number(), gaps: z.number(), gapSpread: z.number(), touch: z.boolean() }).partial().strict();
const progressSchema = z.object({ token: z.string().max(600), typed: z.string().max(20000), signals: signalsSchema.optional() }).strict();
function attemptId(token) {
  try { return jwt.verify(token, env.jwtSecret, { issuer: ISSUER }); } catch { throw new AppError(401, 'ATTEMPT', 'This attempt has ended.'); }
}
const sample = (startsAt, typed, now) => ({ t: now - startsAt, n: typed.length });
// Saves what has been typed so far, in one database step. No account lookup: the attempt's own signed token is enough.
const progress = async (req, res) => {
  const now = Date.now();
  const { sub, round, start: began } = attemptId(req.body.token);
  const { typed, signals } = req.body;
  const set = { typed, ...(signals ? { signals } : {}) };
  let startsAt = began;
  if (round !== 'qualify') {
    const cfg = await quickConfig(), minutes = minutesOf(cfg, round);
    startsAt = roundStart(cfg, round);
    set.live = rules.score(await textFor(round, minutes), typed, Math.min(minutes, Math.max(now - startsAt, 5000) / 60000));
  }
  const saved = await EventAttempt.updateOne(
    { _id: sub, finishedAt: null, startsAt: { $lte: new Date(now + 500) }, endsAt: { $gt: new Date(now - SEND_WINDOW_MS) } },
    { $set: set, $push: { samples: { $each: [sample(startsAt, typed, now)], $slice: -300 } } },
  );
  if (!saved.matchedCount) throw new AppError(409, 'ATTEMPT_OVER', 'This attempt has ended.');
  success(res, { saved: true });
};

async function close(attempt, cfg, last = {}) {
  const minutes = (attempt.endsAt - attempt.startsAt) / 60000;
  const result = rules.score(attempt.text, attempt.typed, minutes);
  const flags = rules.review({ device: attempt.device, typed: attempt.typed, samples: attempt.samples, signals: attempt.signals || {}, wpm: result.wpm, minutes }, cfg.limits);
  const closed = await EventAttempt.findOneAndUpdate({ _id: attempt._id, finishedAt: null }, { $set: { ...last, finishedAt: new Date(), wpm: result.wpm, accuracy: result.accuracy, flags } }, { new: true });
  if (closed && closed.round === 'qualify') await refreshBest(closed.entry, cfg);
  return closed || EventAttempt.findById(attempt._id);
}
async function refreshBest(entryId, cfg) {
  const list = await EventAttempt.find({ entry: entryId, round: 'qualify', voided: false, finishedAt: { $ne: null }, accuracy: { $gte: cfg.minAccuracy }, wpm: { $gt: 0 } }).select('wpm accuracy endsAt flags').lean();
  const top = list.map((item) => ({ wpm: item.wpm, accuracy: item.accuracy, at: item.endsAt, attempt: item._id, flagged: item.flags.length > 0 })).sort(rules.byBest)[0];
  await EventEntry.updateOne({ _id: entryId }, top ? { $set: { best: top } } : { $unset: { best: 1 } });
}
// Attempts whose page was closed are scored from the last words that reached us.
async function settle(filter, cfg) {
  const late = await EventAttempt.find({ ...filter, finishedAt: null, endsAt: { $lt: new Date(Date.now() - SEND_WINDOW_MS) } });
  for (const attempt of late) await close(attempt, cfg);
  return late.length;
}
const finish = async (req, res) => {
  const now = Date.now();
  const { sub } = attemptId(req.body.token);
  const cfg = await quickConfig();
  let attempt = await EventAttempt.findById(sub).lean();
  if (!attempt) throw new AppError(404, 'ATTEMPT', 'This attempt was not found.');
  // The clock decides when an attempt ends, never the browser.
  if (!attempt.finishedAt && now < attempt.endsAt.getTime() - 500) throw new AppError(425, 'STILL_RUNNING', 'The clock is still running.');
  if (!attempt.finishedAt) {
    let last = {};
    if (now < attempt.endsAt.getTime() + SEND_WINDOW_MS) {
      const { typed, signals = attempt.signals } = req.body;
      last = { typed, samples: [...attempt.samples, sample(attempt.startsAt.getTime(), typed, now)].slice(-300), ...(signals ? { signals } : {}) };
    }
    attempt = await close({ ...attempt, ...last }, cfg, last);
  }
  success(res, { ...summary(attempt), counted: attempt.accuracy >= cfg.minAccuracy, minAccuracy: cfg.minAccuracy });
};

/* ---- Organiser ---- */
const time = z.string().datetime({ offset: true });
const wpm = z.number().min(1).max(400);
const marker = z.object({ mid: wpm, fast: wpm }).strict().refine((m) => m.fast > m.mid, 'The fast speed must be above the middle speed.');
const settingsSchema = z.object({
  registrationOpen: time, registrationClose: time, practiceStart: time, qualifyStart: time, qualifyEnd: time, finalStart: time,
  wordsOpen: time, words: z.string().trim().min(20).max(1200).regex(/^[\x20-\x7e\s]+$/, 'Use plain English keys only.'),
  whatsapp: z.string().max(200).refine((v) => v === '' || /^https:\/\/(www\.)?(whatsapp\.com|chat\.whatsapp\.com|wa\.me)\//.test(v), 'Use a WhatsApp link.'),
  markers: z.object({ phone: marker, keyboard: marker }).strict(),
  limits: z.object({ phoneWpm: wpm, keyboardWpm: wpm, burstWpm: wpm, leftPage: z.number().min(0), blocked: z.number().min(0), steadiness: z.number().min(0).max(1) }).strict(),
}).partial().strict();

const overview = async (req, res) => {
  const cfg = await config();
  const [pools, registered, attempts, open] = await Promise.all([
    EventText.aggregate([{ $group: { _id: '$pool', paragraphs: { $sum: 1 }, letters: { $sum: { $strLenCP: '$body' } } } }]),
    EventEntry.countDocuments(), EventAttempt.countDocuments({ round: 'qualify' }), EventAttempt.countDocuments({ finishedAt: null }),
  ]);
  success(res, { config: cfg, pools, registered, attempts, open, email: email.configured(), now: Date.now() });
};
const updateSettings = async (req, res) => {
  const changes = { ...req.body };
  if (changes.markers) changes.markers = { ...changes.markers, source: 'organiser' };
  const cfg = await saveConfig(changes, req.user._id);
  // People who already took their place move with the new time.
  for (const round of ['practice', 'final']) {
    const startsAt = roundStart(cfg, round);
    if (changes[`${round}Start`]) await EventAttempt.updateMany({ round, finishedAt: null, startsAt: { $gt: new Date() } }, { $set: { startsAt: new Date(startsAt), endsAt: new Date(startsAt + minutesOf(cfg, round) * 60000) } });
  }
  success(res, cfg);
};
const textsSchema = z.object({ pool: z.enum(['qualify', 'practice', 'final']), text: z.string().min(20).max(200000) }).strict();
const replaceTexts = async (req, res) => {
  const { pool } = req.body;
  if (await EventAttempt.exists({ round: pool, finishedAt: null })) throw new AppError(409, 'RUNNING', 'Someone is typing in this round now.');
  const bodies = req.body.text.split(/\n\s*\n/).map(rules.cleanText).filter(Boolean);
  const bad = bodies.find((body) => !/^[\x20-\x7e]+$/.test(body) || body.length > 2000);
  if (bad) throw new AppError(400, 'TEXT', `Use only keys found on an English keyboard, up to 2000 letters a paragraph. Check: "${bad.slice(0, 60)}"`);
  const old = await EventText.find({ pool }).select('_id').lean();
  await EventText.insertMany(bodies.map((body) => ({ pool, body, addedBy: req.user._id })));
  await EventText.deleteMany({ _id: { $in: old.map((item) => item._id) } });
  pools.delete(pool);
  success(res, { pool, paragraphs: bodies.length });
};
const people = async (req, res) => {
  const cfg = await config();
  await settle({}, cfg);
  const filter = {};
  if (['phone', 'keyboard'].includes(req.query.device)) filter.device = req.query.device;
  if (req.query.show === 'flagged') filter['best.flagged'] = true;
  if (req.query.show === 'finalists') filter.finalist = true;
  if (req.query.show === 'removed') filter.status = 'removed';
  if (req.query.q) filter.name = new RegExp(String(req.query.q).slice(0, 40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const entries = await EventEntry.find(filter).sort({ 'best.wpm': -1, createdAt: 1 }).limit(200).lean();
  const [users, attempts] = await Promise.all([
    User.find({ _id: { $in: entries.map((item) => item.user) } }).select('email name').lean(),
    EventAttempt.find({ entry: { $in: entries.map((item) => item._id) }, round: { $ne: 'practice' } }).select('-text -typed').sort({ startsAt: 1 }).lean(),
  ]);
  const accounts = new Map(users.map((item) => [String(item._id), item]));
  success(res, entries.map((item) => ({ ...item, id: item._id, email: accounts.get(String(item.user))?.email, account: accounts.get(String(item.user))?.name, attempts: attempts.filter((a) => String(a.entry) === String(item._id)).map((a) => ({ ...summary(a), flags: a.flags, signals: a.signals, samples: a.samples.length })) })));
};
const personSchema = z.object({ action: z.enum(['remove', 'restore', 'rename']), reason: z.string().max(200).optional(), name: z.string().max(60).optional() }).strict();
const updatePerson = async (req, res) => {
  const { action, reason, name } = req.body;
  const change = action === 'rename' ? { name: rules.cleanName(name) } : action === 'remove' ? { status: 'removed', removedReason: reason || '' } : { status: 'active', removedReason: '' };
  if (action === 'rename' && !change.name) throw new AppError(400, 'NAME', 'Write a name.');
  const entry = await EventEntry.findByIdAndUpdate(req.params.id, { $set: change }, { new: true }).lean();
  if (!entry) throw new AppError(404, 'NOT_FOUND', 'Entry not found.');
  success(res, mine(entry));
};
const voidAttempt = async (req, res) => {
  const attempt = await EventAttempt.findByIdAndUpdate(req.params.id, { $set: { voided: req.body.voided } }, { new: true });
  if (!attempt) throw new AppError(404, 'NOT_FOUND', 'Attempt not found.');
  if (attempt.round === 'qualify') await refreshBest(attempt.entry, await config());
  success(res, summary(attempt));
};
// Takes the best of each device and fixes the two speeds the final is scored with.
const lockFinalists = async (req, res) => {
  const cfg = await config();
  if (Date.now() < Date.parse(cfg.qualifyEnd)) throw new AppError(409, 'TOO_EARLY', 'Qualifying is still open.');
  if (Date.now() >= roundStart(cfg, 'final')) throw new AppError(409, 'TOO_LATE', 'The final has already started.');
  await settle({ round: 'qualify' }, cfg);
  const markers = { source: 'qualifying' }, chosen = [], fallback = [];
  for (const device of ['phone', 'keyboard']) {
    const list = await EventEntry.find(boardFilter(device)).sort(boardSort).select('best').lean();
    chosen.push(...list.slice(0, cfg.finalistsPerDevice).map((item) => item._id));
    const found = rules.markersFrom(list.map((item) => item.best.wpm));
    if (!found) fallback.push(device);
    markers[device] = found || { mid: cfg.markers[device].mid, fast: cfg.markers[device].fast };
  }
  await EventEntry.updateMany({ finalist: true, _id: { $nin: chosen } }, { $set: { finalist: false } });
  await EventEntry.updateMany({ _id: { $in: chosen } }, { $set: { finalist: true } });
  await EventAttempt.deleteMany({ round: 'final', entry: { $nin: chosen } }); // places taken before the list changed
  await saveConfig({ finalistsLocked: true, markers }, req.user._id);
  success(res, { finalists: chosen.length, markers, fallback });
};
const unlockFinalists = async (req, res) => {
  if (await EventAttempt.exists({ round: 'final', startsAt: { $lte: new Date() } })) throw new AppError(409, 'TOO_LATE', 'The final has already started.');
  await EventEntry.updateMany({ finalist: true }, { $set: { finalist: false } });
  await saveConfig({ finalistsLocked: false }, req.user._id);
  success(res, { finalists: 0 });
};
const publish = async (req, res) => {
  const cfg = await config();
  if (req.body.published) {
    if (Date.now() < roundStart(cfg, 'final') + cfg.finalMinutes * 60000 + SEND_WINDOW_MS) throw new AppError(409, 'TOO_EARLY', 'The final is not over yet.');
    await settle({ round: 'final' }, cfg);
    const rows = (await liveRows('final', cfg)).filter((item) => item.eligible);
    await EventEntry.updateMany({ place: { $ne: null } }, { $unset: { place: 1 } });
    for (const [index, item] of rows.entries()) await EventEntry.updateOne({ _id: item.entry }, { $set: { place: index + 1 } });
  }
  success(res, publicConfig(await saveConfig({ resultsPublished: req.body.published }, req.user._id)));
};

/* ---- The first words of 2027 ---- */
async function wall(cfg) {
  const all = words.pieces(cfg.words), message = words.messageId(cfg.words);
  const done = new Set((await EventWord.find({ message }).select('i').lean()).map((item) => item.i));
  return { all, message, done };
}
const wordsState = async (req, res) => {
  const cfg = await quickConfig(), open = Date.now() >= Date.parse(cfg.wordsOpen);
  const { all, done } = await wall(cfg);
  res.set('Cache-Control', 'public, max-age=0, s-maxage=3, stale-while-revalidate=5');
  // Only typed pieces show their words; the rest stay a surprise.
  success(res, { opens: cfg.wordsOpen, open, total: all.length, done: done.size, pieces: all.map((text, i) => (done.has(i) ? text : null)), now: Date.now() });
};
const wordNext = async (req, res) => {
  const cfg = await quickConfig();
  if (Date.now() < Date.parse(cfg.wordsOpen)) throw new AppError(425, 'TOO_EARLY', 'The message opens at midnight.');
  const { all, done } = await wall(cfg);
  const left = all.map((text, i) => i).filter((i) => !done.has(i));
  const i = left[crypto.randomInt(left.length || 1)];
  res.set('Cache-Control', 'no-store');
  success(res, { piece: left.length ? { i, text: all[i] } : null });
};
const wordSchema = z.object({ i: z.number().int().min(0).max(600), typed: z.string().max(60) }).strict();
const wordTyped = async (req, res) => {
  const cfg = await quickConfig();
  if (Date.now() < Date.parse(cfg.wordsOpen)) throw new AppError(425, 'TOO_EARLY', 'The message opens at midnight.');
  const all = words.pieces(cfg.words);
  if (req.body.typed.trim() !== all[req.body.i]) throw new AppError(400, 'NOT_THE_SAME', 'Type it exactly as shown, with the same capitals and marks.');
  let first = true;
  try { await EventWord.create({ message: words.messageId(cfg.words), i: req.body.i }); }
  catch (error) { if (error.code !== 11000) throw error; first = false; }
  success(res, { first });
};

/* ---- Reminder emails ---- */
const unsubscribe = async (req, res) => {
  const id = reminders.entryFromToken(req.body.token);
  if (!id) throw new AppError(400, 'LINK', 'This link is no longer valid. Write to the organiser to stop the emails.');
  await EventEntry.updateOne({ _id: id }, { $set: { reminders: false } });
  success(res, { stopped: true });
};
const mailSchema = z.object({ kind: z.enum(['test', 'practice', 'race']) }).strict();
const sendReminders = async (req, res) => {
  if (!email.configured()) throw new AppError(503, 'EMAIL_NOT_CONFIGURED', 'Email is not set up on the server.');
  const cfg = await config();
  if (req.body.kind === 'test') {
    await email.sendMail({ to: req.user.email, ...reminders.message('race', cfg, { _id: req.user._id, name: req.user.name }) });
    return success(res, { sent: 1 });
  }
  success(res, await reminders.deliver(req.body.kind, { cfg }));
};

module.exports = { wordsState, wordNext, wordTyped, wordSchema, unsubscribe, sendReminders, mailSchema, home, live, clock, liveText, me, register, registerSchema, start, progress, progressSchema, finish, overview, updateSettings, settingsSchema, replaceTexts, textsSchema, people, updatePerson, personSchema, voidAttempt, lockFinalists, unlockFinalists, publish };
