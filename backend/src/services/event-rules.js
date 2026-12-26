// The rules of Get Set Type as pure functions, so they can be tested without a server.
// The review limits here are only wide defaults; the organiser sets the real ones in the admin page.
const ist = (value) => new Date(`${value}+05:30`).toISOString();
const DEFAULTS = Object.freeze({
  registrationOpen: ist('2026-12-27T00:00:00'), registrationClose: ist('2026-12-31T23:59:59'),
  practiceStart: ist('2026-12-30T20:00:00'), practiceMinutes: 5,
  qualifyStart: ist('2027-01-01T10:00:00'), qualifyEnd: ist('2027-01-01T18:00:00'), qualifyMinutes: 5, attempts: 3,
  finalStart: ist('2027-01-01T20:00:00'), finalMinutes: 10,
  minAccuracy: 90, finalistsPerDevice: 10,
  // The first words of 2027: a shared message that anyone can help type, one small piece at a time.
  wordsOpen: ist('2027-01-01T00:00:00'),
  words: 'Hello 2027. We begin this year together. May we learn something new, finish what we start, be kind to each other, and keep going when it gets hard. Get set, and become what you hope to be.',
  finalistsLocked: false, resultsPublished: false, whatsapp: '',
  // Speeds that score 100 and 200 in the final, for each device. Set from qualifying when finalists are chosen.
  markers: { phone: { mid: 35, fast: 55 }, keyboard: { mid: 45, fast: 75 }, source: 'default' },
  limits: { phoneWpm: 110, keyboardWpm: 160, burstWpm: 220, leftPage: 3, blocked: 10, steadiness: 0.12 },
});
const settings = (saved = {}) => ({ ...DEFAULTS, ...saved, markers: { ...DEFAULTS.markers, ...saved.markers }, limits: { ...DEFAULTS.limits, ...saved.limits } });
const one = (value) => Math.round(value * 10) / 10;

/** Only letters, marks, digits and simple separators; at most 20 characters. */
function cleanName(value) {
  const name = String(value ?? '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim();
  return [...name].slice(0, 20).join('').trim();
}
const cleanText = (value) => String(value ?? '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();

/** Joins shuffled paragraphs until there is more than anyone could type in the time. */
function buildText(bodies, minutes, random = Math.random) {
  const pool = [...bodies];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const need = minutes * 200 * 5;
  const parts = [];
  let length = 0;
  for (let i = 0; pool.length && length < need; i++) { parts.push(pool[i % pool.length]); length += pool[i % pool.length].length + 1; }
  return parts.join(' ');
}

/**
 * Speed is the letters in correct words (with the space after each), five to a word, over the full time.
 * A wrong word earns nothing and lowers accuracy. The word being typed when time ends counts up to its first mistake.
 */
function score(text, typed, minutes) {
  const target = text.split(' ');
  const got = String(typed || '').split(' ');
  const last = got.pop();
  let correct = 0, total = 0;
  got.forEach((word, i) => {
    if (i >= target.length) return;
    total += Math.max(word.length, target[i].length) + 1;
    if (word === target[i]) correct += word.length + 1;
  });
  const next = target[got.length] || '';
  let same = 0;
  while (same < last.length && last[same] === next[same]) same++;
  correct += same; total += last.length;
  return { wpm: one(correct / 5 / minutes), accuracy: total ? Math.floor((correct / total) * 1000) / 10 : 0, words: got.length };
}

/** Reasons for a person to look at an attempt. Nothing here removes anyone. */
function review({ device, typed, samples = [], signals = {}, wpm, minutes, started }, limits) {
  const flags = [];
  const count = (key) => Number(signals[key]) || 0;
  if (wpm > (device === 'phone' ? limits.phoneWpm : limits.keyboardWpm)) flags.push('very fast');
  let before = { t: 0, n: 0 };
  for (const now of samples) {
    const time = now.t - before.t;
    if (time >= 8000 && (now.n - before.n) / 5 / (time / 60000) > limits.burstWpm) { flags.push('sudden burst'); break; }
    if (time >= 8000) before = now;
  }
  if (count('paste')) flags.push('tried to paste');
  if (count('blocked') > limits.blocked) flags.push('suggestions or voice blocked');
  if (count('left') > limits.leftPage) flags.push('left the page');
  if (count('script')) flags.push('typed by a script');
  if (count('gaps') > 150 && count('gapSpread') < limits.steadiness) flags.push('machine-like rhythm');
  if (signals.touch === false && device === 'phone') flags.push('phone entry, no touch screen');
  if (count('keys') > 100 && device === 'phone') flags.push('phone entry, physical keyboard');
  if (device === 'keyboard' && typed.length > 200 && count('keys') < typed.length * 0.7) flags.push('keyboard entry, few key presses');
  if (typed.length > 200 && samples.length < (minutes * 60) / 20 / 3) flags.push('few progress updates');
  return flags;
}

/** The middle speed and the speed faster than nine in ten, or null when there are too few people to say. */
function markersFrom(speeds) {
  const list = speeds.filter((n) => n > 0).sort((a, b) => a - b);
  if (list.length < 10) return null;
  const at = (share) => { const x = (list.length - 1) * share, low = Math.floor(x); return list[low] + ((list[low + 1] ?? list[low]) - list[low]) * (x - low); };
  const mid = one(at(0.5)), fast = one(at(0.9));
  return fast - mid >= 5 ? { mid, fast } : null;
}
const finalScore = (wpm, marker) => Math.max(0, one(100 + (100 * (wpm - marker.mid)) / (marker.fast - marker.mid)));

const byBest = (a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy || new Date(a.at || 0) - new Date(b.at || 0);

function phase(config, now) {
  const at = (key) => Date.parse(config[key]);
  return {
    registration: now < at('registrationOpen') ? 'before' : now <= at('registrationClose') ? 'open' : 'closed',
    qualify: now < at('qualifyStart') ? 'before' : now + config.qualifyMinutes * 60000 <= at('qualifyEnd') ? 'open' : 'closed',
  };
}
module.exports = { DEFAULTS, settings, cleanName, cleanText, buildText, score, review, markersFrom, finalScore, byBest, phase };
