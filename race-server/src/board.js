// Public matchmaking and the weekly leaderboard, as pure functions.
export const BOARD_SIZE = 20;
export const BOARD_ACCURACY = 90;
export const MATCH_WINDOW_MS = 60 * 1000;
const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

/** The Monday (India time) that starts the week containing `now`, as YYYY-MM-DD. */
export function weekKey(now) {
  const local = new Date(now + IST_MS);
  const sinceMonday = (local.getUTCDay() + 6) % 7;
  return new Date(local.getTime() - sinceMonday * DAY).toISOString().slice(0, 10);
}

/** Adds a finished public race: accurate finishers only, one best entry for each device. */
export function record(entries, racers) {
  const best = new Map(entries.map((entry) => [entry.player, entry]));
  for (const racer of racers) {
    if (!racer.token || !racer.finishedAt || !(racer.accuracy >= BOARD_ACCURACY)) continue;
    const old = best.get(racer.token);
    if (!old || racer.wpm > old.wpm) best.set(racer.token, { player: racer.token, name: racer.name, wpm: racer.wpm, accuracy: racer.accuracy });
  }
  return [...best.values()].sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy).slice(0, BOARD_SIZE);
}

/** Device ids stay on the server. */
export const publicBoard = (entries) => entries.map(({ name, wpm, accuracy }) => ({ name, wpm, accuracy }));

/**
 * Sends newcomers to the same open room until it has five, is a minute old,
 * or a newcomer reports that it has already started (`not`).
 */
export function assign(current, now, makeCode, not = "") {
  const open = current && now < current.until && current.count < 5 && current.code !== not;
  const room = open ? current : { code: makeCode(), until: now + MATCH_WINDOW_MS, count: 0 };
  return { ...room, count: room.count + 1 };
}
