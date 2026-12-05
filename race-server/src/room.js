// The referee for one race room. Pure functions over a plain object, so it can be
// tested without any server. The server owns the passage, the clock and the finishing order.
import { PASSAGES } from "./passages.js";

export const MAX_RACERS = 5;
export const MIN_RACERS = 2;
export const COUNTDOWN_MS = 3000;
export const RACE_LIMIT_MS = 3 * 60 * 1000;
// A public room starts by itself this long after a second racer arrives.
export const PUBLIC_WAIT_MS = 8000;
// Faster than this is not a person typing.
export const MAX_WPM = 220;

export const newRoom = () => ({ phase: "lobby", racers: [], passage: "", startsAt: 0, round: 0, nextId: 1 });

export function cleanName(value) {
  const name = String(value ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim();
  return [...name].slice(0, 16).join("");
}

const words = (room) => room.passage.split(" ");
const fresh = (racer) => Object.assign(racer, { words: 0, wpm: 0, accuracy: null, errors: null, finishedAt: 0, place: 0 });
export const hostOf = (room) => room.racers.find((racer) => !racer.away);

/** Adds a racer, or hands a returning one (same token) their place back. */
export function join(room, { name, device, token }) {
  const returning = token && room.racers.find((racer) => racer.token === token);
  if (returning) {
    returning.away = false;
    return { racer: returning };
  }
  const clean = cleanName(name);
  if (!clean) return { error: "name" };
  if (room.phase === "countdown" || room.phase === "racing" || (room.public && room.phase === "finished")) return { error: "started" };
  if (room.racers.length >= MAX_RACERS) return { error: "full" };
  const racer = fresh({ id: room.nextId++, token: String(token || ""), name: clean, device: device === "phone" ? "phone" : "keyboard", away: false });
  room.racers.push(racer);
  return { racer };
}

/** A dropped connection frees the seat in the lobby, and only marks the racer away once a race has begun. */
export function leave(room, id, now) {
  const racer = room.racers.find((item) => item.id === id);
  if (!racer) return;
  if (room.phase === "lobby") room.racers = room.racers.filter((item) => item !== racer);
  else racer.away = true;
  finishIfDone(room, now);
}

export function start(room, id, now, random = Math.random) {
  if (hostOf(room)?.id !== id) return false;
  if (room.phase !== "lobby" && room.phase !== "finished") return false;
  const present = room.racers.filter((racer) => !racer.away);
  if (present.length < MIN_RACERS) return false;
  room.racers = present.map(fresh);
  let passage = PASSAGES[Math.floor(random() * PASSAGES.length)];
  if (passage === room.passage) passage = PASSAGES[(PASSAGES.indexOf(passage) + 1) % PASSAGES.length];
  room.passage = passage;
  room.startsAt = now + COUNTDOWN_MS;
  room.phase = "countdown";
  room.round += 1;
  return true;
}

/** Sets or clears the moment a public room will start, as people come and go. */
export function schedule(room, now) {
  const ready = room.public && room.phase === "lobby" && room.racers.length >= MIN_RACERS;
  room.autoAt = ready ? room.autoAt || now + PUBLIC_WAIT_MS : 0;
}

/** One correctly typed word. Anything out of order, too early, wrong or impossibly fast is ignored. */
export function word(room, id, { index, text, round, errors }, now) {
  if (room.phase === "countdown" && now >= room.startsAt) room.phase = "racing";
  if (room.phase !== "racing" || round !== room.round) return false;
  const racer = room.racers.find((item) => item.id === id);
  if (!racer || racer.finishedAt) return false;
  const list = words(room);
  if (index !== racer.words || text !== list[index]) return false;
  const typed = list.slice(0, index + 1).join(" ").length;
  const speed = typed / 5 / (Math.max(now - room.startsAt, 1) / 60000);
  // The first words arrive in bursts, so the limit applies once there is enough to judge.
  if (typed > 25 && speed > MAX_WPM) return false;
  racer.words += 1;
  // Mistakes are counted by the racer's own device; the letters typed correctly are known here.
  if (Number.isInteger(errors) && errors >= 0 && errors <= 9999) {
    racer.errors = errors;
    racer.accuracy = Math.round((typed / (typed + errors)) * 100);
  }
  racer.wpm = Math.round(Math.min(speed, MAX_WPM));
  if (racer.words === list.length) {
    racer.finishedAt = now - room.startsAt;
    racer.place = room.racers.filter((item) => item.finishedAt).length;
    finishIfDone(room, now);
  }
  return true;
}

/**
 * How far into their current word a racer is, so others can watch them type. Only counts are
 * accepted, never text, so nobody can put their own words on another person's screen.
 */
export function at(room, id, { index, chars, wrong, round }, now) {
  if (room.phase === "countdown" && now >= room.startsAt) room.phase = "racing";
  if (room.phase !== "racing" || round !== room.round) return null;
  const racer = room.racers.find((item) => item.id === id);
  if (!racer || racer.finishedAt || index !== racer.words) return null;
  const within = (value, most) => Number.isInteger(value) && value >= 0 && value <= most;
  if (!within(chars, words(room)[index].length) || !within(wrong, 8)) return null;
  return { t: "at", id, index, chars, wrong };
}

function finishIfDone(room, now) {
  if (room.phase !== "racing" && room.phase !== "countdown") return;
  const waiting = room.racers.some((racer) => !racer.away && !racer.finishedAt);
  if (!waiting) end(room, now);
}

/** Ends the race: finishers keep their order, the rest are ranked by how far they got. */
export function end(room) {
  if (room.phase !== "racing" && room.phase !== "countdown") return false;
  let place = room.racers.filter((racer) => racer.finishedAt).length;
  room.racers
    .filter((racer) => !racer.finishedAt)
    .sort((a, b) => b.words - a.words)
    .forEach((racer) => { racer.place = ++place; });
  room.phase = "finished";
  return true;
}

/** What every racer may see. Tokens never leave the server. */
export function view(room, now) {
  if (room.phase === "countdown" && now >= room.startsAt) room.phase = "racing";
  const host = hostOf(room);
  return {
    t: "room",
    phase: room.phase,
    round: room.round,
    passage: room.phase === "lobby" ? "" : room.passage,
    // Time to wait, rather than a clock time, so a wrong device clock does not matter.
    startsIn: Math.max(0, room.startsAt - now),
    public: Boolean(room.public),
    autoIn: room.autoAt ? Math.max(0, room.autoAt - now) : 0,
    host: host?.id ?? 0,
    racers: room.racers.map(({ id, name, device, away, words: done, wpm, accuracy, errors, finishedAt, place }) => ({ id, name, device, away, words: done, wpm, accuracy, errors, finishedAt, place })),
  };
}
