// The opening picture: a stand full of people who spell things with cards, and a road race you run by typing.
import { FANS, FEET, CX, INK, KITS, MOODS, card, crowd, dots, figure, mix, random, seated, sheet, skinOf, stage, still, text, textWidth, tones } from "./px.js";
import { blocks, floodlight, kerb, pennant, rect, road, sky, sparks, towers, tree } from "./city.js";
export const RIVALS = [["wifi", "Free Wifi", 62], ["bus", "GF Alone at Home", 48], ["bell", "Mummy Calling", 39], ["jog", "1% Battery", 31], ["walk", "Exam Tomorrow", 25], ["chai", "Chai Break", 18], ["nap", "Kal Pakka", 12]];
const STEP = 25, STRIDE = 84, PITCH = 20, ROW = 20, ROWS = 6, ALL = 11, CARD = "#e9f542";
export const ROAD = 78, NEED = ROWS * ROW + 14 + ROAD + 12; // how tall the stand and road are, in pixels
export function hero(canvas, { length, message }) {
  const runner = (id, name, wpm, lane) => ({ id, name, wpm, lane, at: 0, gone: lane * 31, speed: 0, done: 0 });
  const rivals = RIVALS.map((r, i) => runner(...r, i)), you = runner("you", "You", 0, 7), all = [...rivals, you], bits = sparks();
  let chars = length, typed = 0, began = 0, cam = -999, trip = 0, clock = 0, back, W = 0, H = 0, cells = [], cols = 0, cards = [], word = "", party = 0, ride = 0, partying = false, low = false, glow = 0, hand = null, look = 0, hold = 0, turn = 0, hype = 0, ribbon = 0;
  const r = random(23);
  const seat = (w) => { cols = Math.ceil(w / PITCH) + 1; cells = Array.from({ length: cols * ALL }, (_, i) => ({ n: Math.floor(r() * FANS), beat: r(), c: i % cols, row: Math.floor(i / cols), up: 0, call: 0, empty: r() < 0.02 })); word = ""; };
  // One word at a time, drawn by the crowd: every card is one pixel, and on a computer every person holds exactly one.
  const beside = (t) => !began && !partying && W - 208 > textWidth(t) * PITCH; // room to the right of the runners' names?
  const size = (t) => Math.min(!began && !partying && !beside(t) ? 12 : low && !partying ? 16 : PITCH, Math.floor((W - 8) / textWidth(t)));
  const fits = (t) => textWidth(t) > 0 && size(t) >= 5;
  const spell = (raw) => {
    const t = raw.trim(); if (t === word) return; word = t; const was = new Map(cards.map((q) => [`${q.x},${q.y},${q.s}`, q])); for (const q of cards) q.goal = 0; if (!t || !fits(t)) return;
    const s = size(t), above = !began && !partying && !beside(t), v = s === PITCH ? ROW : above ? 12 : Math.min(low && !partying ? 16 : 18, Math.round(s * 1.7)), wide = textWidth(t) * s, room = beside(t) ? 200 : 0, snap = s === PITCH ? PITCH : 1, left = Math.round((room + (W - room - wide) / 2) / snap) * snap, top = s === PITCH ? (partying ? 2 : 0) * ROW + 8 : above ? 0 : low && !partying ? 36 : partying ? 100 - v * 2.5 : Math.max(8, 52 - v * 2.5);
    for (const [a, b] of dots(t)) { const x = left + a * s, y = Math.round(top + b * v), q = was.get(`${x},${y},${s}`); if (q) { q.goal = 1; q.wait = 0; } else cards.push({ x, y, s, v, up: 0, goal: 1, wait: partying ? 0 : 0.04 + a * 0.012, tilt: r() }); }
  };
  const build = (w, h) => {
    W = w; H = h; seat(w); const [c, x] = sheet(w, h); x.drawImage(sky(w, h, ["#8fd0dc", "#bfe3dc", "#ffe0c2", "#ffc2ae"]), 0, 0);
    rect(x, "#fff4d8", w * 0.71, h * 0.13, 22, 22); rect(x, "#fff4d8", w * 0.71 - 3, h * 0.13 + 4, 28, 14); rect(x, "#fff4d8", w * 0.71 + 4, h * 0.13 - 3, 14, 28);
    back = c;
  };
  let far, mid;
  const draw = (x, w, h, dt, now) => {
    if (w !== W || h !== H) { build(w, h); cam = -999; far = towers(Math.max(420, w + 60), 86, { base: "#cdb9cf", lit: "#fff1cf", seed: 11, glow: 0.12 }); mid = towers(Math.max(420, w + 60), 60, { base: "#a793bd", lit: "#ffe3a0", seed: 31, glow: 0.16 }); }
    clock = now; const roadH = ROAD, top0 = h - roadH, stand = top0 - 14 - ROWS * ROW + 4, top = Math.round((top0 + party * (roadH + 84))), end = chars * STEP, busy = began && !you.done, LANE = (roadH - 31) / 7, K = w > 420 ? 1.9 : 1.15;
    // One steady camera move: the road, the runners and the finish gate slide out of view together while more of the stand comes in.
    ride = still ? (partying ? 1 : 0) : Math.max(0, Math.min(1, ride + (partying ? dt / 1.5 : -dt / 0.8))); party = ride * ride * ride * (ride * (ride * 6 - 15) + 10);
    /* move everyone */
    trip = Math.max(0, trip - dt); hype += ((partying ? 0.62 : busy ? Math.min(1, you.speed / 110) : you.done ? 1 : 0.12) - hype) * (still ? 1 : Math.min(1, dt * 3));
    for (const q of all) { const was = q.at; if (q === you) q.at += (typed * STEP + (q.done ? 46 : 0) - q.at) * (still ? 1 : 1 - Math.exp(-dt * 4.5)); else if (began) { const s = (performance.now() - began) / 1000, aim = ((s * q.wpm * 5) / 60 + Math.sin(s * 1.1 + q.wpm) * 0.5) * STEP; if (aim >= end && !q.done) q.done = performance.now(); q.at += (Math.max(0, Math.min(aim, end + 40 + q.lane * 9)) - q.at) * (still ? 1 : 1 - Math.exp(-dt * 5)); } q.at = Math.max(was, q.at); const v = dt ? (q.at - was) / dt : 0, step = Math.floor((q.gone / STRIDE) * 2); if (still) q.speed = busy && !q.done ? 100 : 0; else q.speed += (v - q.speed) * Math.min(1, dt * 9); q.gone += q.at - was; q.step = Math.floor((q.gone / STRIDE) * 2) !== step && q.speed > 14; }
    const goal = Math.max(-w * 0.12, Math.min(end - w * 0.62, you.at - w * 0.36)); cam = still || cam === -999 ? goal : cam + (goal - cam) * 0.16; const c = Math.round(cam);
    /* sky and city */
    x.drawImage(back, 0, 0); const slide = (img, y, k) => { let a = -((Math.round(c * k) % img.width) + img.width) % img.width; for (; a < w; a += img.width) x.drawImage(img, a, y); };
    slide(far, stand - 76, 0.04); slide(mid, stand - 46, 0.09);
    for (let i = 0; i < w / 70 + 1; i++) { const a = i * 74 - (((c * 0.16) % 74) + 74) % 74; x.drawImage(tree(i % 3), a, stand - 44); }
    if (w > 440) for (const a of w > 680 ? [18, w * 0.54, w - 18] : [w * 0.55]) floodlight(x, a, stand - 74, false, 90);
    for (let i = 0; i < w / 44; i++) pennant(x, i * 44 + 12, stand - 20, ["#ff6a2b", "#ffffff", "#28b5a4"][i % 3], still ? 0 : now + i);
    /* the stand */
    rect(x, "#3b2f66", 0, stand + 2, w, h); hold -= dt; if (hold <= 0 && !began && !partying) { const m = message(fits); turn = (turn + 1) % (m.length + 1); spell(m[turn] || ""); hold = m[turn] ? 3.6 : 3; }
    const wave = !word && !began ? ((now * 22) % (cols + 26)) - 8 : -99;
    for (const q of cards) { q.wait -= dt; if (still) q.up = q.goal; else if (q.wait < 0 || !q.goal) q.up += (q.goal - q.up) * Math.min(1, dt * 13); } cards = cards.filter((q) => q.goal || q.up > 0.03);
    const seats = new Map(); for (const q of cards) if (q.s === PITCH && q.up > 0.25) seats.set(((q.y - 8) / ROW) * cols + q.x / PITCH, q); const under = (q) => Math.max(0, Math.min(ALL - 1, Math.floor((q.y + q.v / 2) / ROW))) * cols + Math.max(0, Math.min(cols - 1, Math.floor((q.x + q.s / 2) / PITCH))), behind = new Set(cards.filter((q) => q.s !== PITCH && q.up > 0.25).map(under)); const show = party > 0.01 ? ALL : ROWS, holders = []; glow += ((word ? 1 : 0) - glow) * Math.min(1, still ? 1 : dt * 7);
    for (const s of cells) {
      if (s.row >= show) break;
      const y0 = stand + s.row * ROW;
      if (s.c === 0) { rect(x, s.row % 2 ? "#4a3b78" : "#554588", 0, y0 + 13, w, ROW + 4); rect(x, "#8573b5", 0, y0 + 13, w, 1); for (let q = 0; q < w; q += PITCH) rect(x, "#4a3b78", q + (s.row % 2 ? 4 : 14), y0 + 16, 1, ROW); }
      const mine = seats.get(s.row * cols + s.c), a = s.c * PITCH + 10 + (mine ? 0 : Math.round((s.beat - 0.5) * 5)); if (mine) holders.push([s, a, y0]); if (s.empty && !mine) continue;
      const beat = still ? 0 : Math.sin(now * (3 + hype * 5) + s.beat * 6.3), close = hand ? Math.max(0, 1 - Math.hypot(hand[0] - a, hand[1] - y0) / 62) : 0; s.call += ((close > 0.08 ? 1 : 0) - s.call) * Math.min(1, dt * (close ? 14 : 1.6));
      const near = Math.max(0, 1 - Math.abs(s.c - wave) / 2.6), keen = s.call > 0.3 || near > 0.3, near2 = mine || behind.has(s.row * cols + s.c), jump = near2 && s.call <= 0.3 && near <= 0.05 ? hype * 1.4 * Math.max(0, beat) : s.call > 0.3 ? Math.abs(Math.sin(now * 7 + s.beat * 6)) * 4 : near > 0.05 ? near * 5 : hype * 2.4 * s.beat * Math.max(0, beat);
      const swing = 4 + Math.round(1.5 + 1.5 * Math.sin(now * (keen ? 9 : 6.5) + s.beat * 6.3)), blink = !still && (now * 0.31 + s.beat * 7) % 1 < 0.035, busy2 = partying && !word ? 0.4 : partying ? 0.12 : 0.26;
      s.dy = -Math.round(jump); s.dx = still || s.call <= 0.3 ? 0 : Math.round(Math.sin(now * 8 + s.beat * 6) * 1.6 * s.call); const mood = mine ? 9 : near2 ? (blink ? 10 : 0) : keen ? swing : hype > 0.5 ? (s.beat < busy2 ? swing : s.beat < busy2 + 0.08 ? 8 : s.beat < busy2 + 0.16 ? 11 : beat > 0 ? 2 : 3) : blink ? 10 : s.beat < 0.07 ? 8 : s.beat < 0.17 ? (beat > 0 ? 2 : 3) : Math.sin(now * 0.9 + s.beat * 40) > 0.72 && beat > 0 ? 1 : 0;
      seated(x, s.n, mood, a, y0 + 5 - jump);
    }
    // Everyone else falls into shade for a moment, so the cards and the faces above them stand out.
    if (glow > 0.02) { x.fillStyle = `rgba(36,26,61,${(0.34 * glow).toFixed(3)})`; x.fillRect(0, stand - 3, w, h - stand + 3); }
    for (const [s, a, y0] of holders) seated(x, s.n, 9, a + s.dx, y0 + 5 + s.dy);
    // Each card turns over as it goes up: red back, yellow front.
    for (const q of cards) if (q.up > 0.08) {
      const holder = cells[under(q)] || {}, big = q.s === PITCH, wide = big ? 14 : q.s - 1, tall = big ? 13 : q.v - 2, cw = Math.max(1, Math.round(wide * Math.min(1, q.up * 1.08))), seat = big && cells[((q.y - 8) / ROW) * cols + q.x / PITCH], face = q.up < 0.5 ? "#e8364f" : ["#e9f542", "#eef75c", "#e1ee3c"][Math.floor(q.tilt * 3)];
      card(x, q.x + (big ? 3 : 0) + ((wide - cw) >> 1) + (holder.dx || 0), stand + q.y + (big ? 2 : 0) + (holder.dy || 0), cw, tall, face, skinOf(seat ? seat.n : Math.floor(q.tilt * 12)), q.up > 0.8);
    }
    if (party > 0.999) { bits.step(dt); bits.draw(x, c); rect(x, INK, 0, h - 3, w, 3); return; }
    /* road blocks with boards, then the road */
    blocks(x, 0, top - 14, w, c, 13); for (let i = Math.floor(c / 288); i * 288 < c + w; i++) { const a = i * 288 - c + 96; rect(x, INK, a - 1, top - 15, 62, 15); rect(x, "#ff5c6c", a, top - 14, 60, 13); rect(x, "#ff97a0", a, top - 14, 60, 1); text(x, "GET SET TYPE", a + 5, top - 10, "#ffffff"); }
    road(x, 0, top, w, roadH, c); kerb(x, 0, top + roadH - 4, w, c); if (top + roadH < h) rect(x, INK, 0, top + roadH, w, h);
    const slant = (lane) => Math.round((7 - lane) * LANE * K), foot = (lane) => Math.round(top + 25 + lane * LANE);
    for (let i = 0; i < roadH - 8; i++) { const a = -c + 12 + Math.round((roadH - 8 - i) * K); rect(x, "#ffffff", a, top + 3 + i, 3, 1); }
    const fin = Math.round(end - c + 14); for (let i = 0; i < (roadH - 8) / 3; i++) for (let j = 0; j < 4; j++) rect(x, (i + j) % 2 ? "#ffffff" : INK, fin + Math.round((roadH - 8 - i * 3) * K) + j * 3, top + 3 + i * 3, 3, 3);
    const gate = fin + Math.round((roadH - 8) * K), arch = (a, b, front) => { rect(x, INK, a - 1, b - 72, 7, 74); rect(x, front ? "#ff5c6c" : "#d9455c", a, b - 71, 5, 72); rect(x, "#ff97a0", a, b - 71, 1, 72); };
    if (gate < w + 90 && gate > -140) arch(gate, top + 5, false);
    /* runners, far lane first */
    for (const q of all) {
      const a = Math.round(q.at - c) + slant(q.lane), b = foot(q.lane), moving = q.speed > 10; if (a < -50 || a > w + 50) continue; if (q.step && !still) bits.dust(a + c - 6, b - 1);
      const pic = moving ? figure(q.id, "run", still ? 0.86 : q.gone / STRIDE) : q.done ? figure(q.id, "cheer", still ? 0.2 : now * 1.5 + q.lane * 0.2) : figure(q.id, "wait", still ? 0 : now * 0.55 + q.lane * 0.37);
      x.fillStyle = "rgba(36,26,61,.38)"; x.fillRect(a - 11, b - 2, 24, 3); x.fillRect(a - 7, b - 3, 16, 5); x.drawImage(pic, a - CX + (q === you && trip > 0 && !still ? Math.round(Math.sin(trip * 60)) : 0), b - FEET);
    }
    if (gate < w + 90 && gate > -140) { const a = fin + 2, b = top + roadH - 6; arch(a, b, true); for (let i = 0; i < 15; i++) { const y = -70 + i; for (let q = 0, n = gate - a + 5; q < n; q++) { const k = Math.round((q / n) * (top + 5 - b)); if (q % 1 === 0) rect(x, i === 0 || i === 14 ? INK : CARD, a + q, b + y + k, 1, 1); } } if (!you.done) { x.globalAlpha = 0.9; for (let q = 0, n = gate - a; q < n; q++) rect(x, "#ff5c6c", a + 4 + q, b - 30 + Math.round((q / n) * (top + 5 - b)) + (still ? 0 : Math.round(Math.sin(now * 4 + q * 0.2))), 1, 3); x.globalAlpha = 1; } }
    if (you.done && !ribbon) { ribbon = 1; bits.burst(you.at + 20, top - 10, 90, 150); } else if (you.done && !still && Math.random() < dt * 1.4 && now % 9 < 6) bits.burst(c + Math.random() * w, stand + 20, 24, 90);
    if (gate < w + 90 && gate > -140) { const a = fin + 2, b = top + roadH - 6, n = gate - a + 5, rise = top + 5 - b, k = n > 92 ? 3 : 2, wide = textWidth("FINISH") * k, from = Math.round((n - wide) / 2); for (const [q, u] of dots("FINISH")) for (let i = 0; i < k; i++) { const m = from + q * k + i; rect(x, INK, a + m, b - 70 + (k === 3 ? 0 : 3) + u * k + Math.round((m / n) * rise), 1, k); } }
    bits.step(dt); bits.draw(x, c);
    /* Names in comment boxes, each with its point just above its own runner's head. A box never covers another:
       it looks for a free place, and in a tight bunch the names that do not fit wait and take their turn. */
    if (party > 0.4) return; x.globalAlpha = Math.max(0, 1 - party * 2.6); const tags = [];
    const from = fin + 2, order = all.filter((q) => { const m = Math.round(q.at - c) + slant(q.lane); q.wait = q.shown ? 0 : (q.wait || 0) + dt; q.since = q.shown ? (q.since || 0) + dt : 0; q.m = m; return m > 6 && m < w - 6; })
      .sort((p, q) => (q === you) - (p === you) || (q.wait > 2.2) - (p.wait > 2.2) || (q.shown && q.since < 2.2) - (p.shown && p.since < 2.2) || q.wait - p.wait || q.lane - p.lane);
    for (const q of all) q.show = null;
    for (const q of order) {
      const me = q === you, n = me ? "YOU" : q.name.toUpperCase(), wide = textWidth(n) + 7, end = foot(q.lane) - 67; let best = null;
      const tries = q.shown ? [q.shown] : []; for (const lift of [0, 6, 12, 18, 24]) for (const part of [0.5, 0.75, 0.25, 0.92, 0.08]) tries.push([part, lift]);
      for (const [part, lift] of tries) {
        const l = Math.max(1, Math.min(w - wide - 1, Math.round(q.m - wide * part))), y = end - 16 - lift; if (q.m < l + 5 || q.m > l + wide - 6 || y < 1) continue;
        const t = (Math.max(from, Math.min(gate, l + wide / 2)) - from) / (gate - from), band = top + roadH - 76 + t * (11 - roadH); if (l + wide > from - 2 && l < gate + 6 && end > band - 10 && y < band + 25) continue;
        const hit = tags.some((g) => (l < g.l + g.wide + 1 && l + wide + 1 > g.l && y < g.y + 12 && y + 12 > g.y) || (q.m + 4 > g.l && q.m - 4 < g.l + g.wide && end > g.y && y + 11 < g.y + 11) || (g.m + 4 > l && g.m - 4 < l + wide && g.end > y && g.y + 11 < y + 11) || (Math.abs(g.m - q.m) < 6 && y < g.end && end > g.y));
        if (!hit) { best = { l, y, wide, n, me, m: q.m, end }; q.show = [part, lift]; break; }
      }
      if (best) tags.push(best);
    }
    for (const q of all) q.shown = q.show;
    for (const g of tags.reverse()) {
      const k = g.me ? CARD : "#ffffff", deep = g.end - g.y - 10, half = (i) => Math.max(0, Math.round(3 * (1 - i / (deep - 1))));
      rect(x, INK, g.l + 1, g.y, g.wide - 2, 11); rect(x, INK, g.l, g.y + 1, g.wide, 9);
      for (let i = 0; i < deep; i++) rect(x, INK, g.m - half(i) - 1, g.y + 10 + i, half(i) * 2 + 3, 1); rect(x, INK, g.m, g.end, 1, 1);
      rect(x, k, g.l + 1, g.y + 1, g.wide - 2, 9); for (let i = 0; i < deep; i++) rect(x, k, g.m - half(i), g.y + 10 + i, half(i) * 2 + 1, 1);
      text(x, g.n, g.l + 4, g.y + 3, INK);
    }
    x.globalAlpha = 1;
  };
  // Draw everyone ahead of time, a few in each quiet moment, so the full stand never makes the page wait.
  { const jobs = []; for (const q of all) { for (let i = 0; i < 20; i++) jobs.push(() => figure(q.id, "run", i / 20 + 0.001)); for (let i = 0; i < 8; i++) jobs.push(() => figure(q.id, "wait", i / 8 + 0.001)); } for (let m = MOODS; m--;) for (let n = 0; n < FANS; n++) jobs.push(() => crowd(n, m)); for (let i = 0; i < 8; i++) jobs.push(() => figure("you", "cheer", i / 8 + 0.001)); let i = 0; const later = self.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 6 }), 40)), warm = (d) => { do jobs[i++]?.(); while (i < jobs.length && d.timeRemaining() > 4); if (i < jobs.length) later(warm); }; later(warm); }
  const s = stage(canvas, draw, { fps: 60 });
  const at = (e) => { const b = canvas.getBoundingClientRect(); hand = [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H]; };
  canvas.addEventListener("pointermove", at); canvas.addEventListener("pointerdown", at); canvas.addEventListener("pointerleave", () => { hand = null; }); canvas.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") setTimeout(() => { hand = null; }, 1400); });
  const place = () => 1 + rivals.filter((q) => (you.done ? q.done && q.done < you.done : q.at > typed * STEP)).length;
  return { place, fits: (t) => fits(t), party(on) { partying = on; if (on) { cards = []; word = ""; hand = null; } if (still) s.redraw(); }, low(on) { low = on; }, longest: () => Math.floor((W - 8) / 26), spell: (t) => { spell(t.toUpperCase()); hold = 4; if (still) s.redraw(); }, standTop: () => { return ((H - ROAD - 14 - ROWS * ROW - 10) / H) * canvas.clientHeight; }, move(count, wrong) { if (!began && count) began = performance.now(); typed = count; if (wrong) trip = 0.25; if (count >= chars && !you.done) you.done = performance.now(); if (still) s.redraw(); }, reset(n) { chars = n; typed = began = ribbon = 0; cam = -999; hold = 0; partying = false; spell(""); bits.all.length = 0; for (const q of all) Object.assign(q, { at: 0, speed: 0, done: 0 }); if (still) s.redraw(); }, wait: (id, t) => figure(id, "wait", t), KITS, tones };
}
