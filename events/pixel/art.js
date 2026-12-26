// The picture instructions: five moments of race day, the prizes, what is not allowed, and the street at night.
import { CX, FEET, INK, KITS, card, figure, mix, random, seated, skinOf, solid, stage, still, text, textWidth } from "./px.js";
import { blocks, floodlight, kerb, lamp, pennant, rect as R, road, seaLink, sign, sky, sparks, towers, tree } from "./city.js";
KITS.late = { ...KITS.guest, bib: 0 }; // before the number is pinned on
const put = (x, id, kind, turn, a, b, flip) => { x.fillStyle = "rgba(36,26,61,.34)"; x.fillRect(Math.round(a) - 10, b - 2, 22, 3); const c = figure(id, kind, turn); if (!flip) return x.drawImage(c, Math.round(a) - CX, b - FEET); x.save(); x.translate(Math.round(a) + CX, 0); x.scale(-1, 1); x.drawImage(c, 0, b - FEET); x.restore(); };
const keep = (make) => { let c, w0, h0; return (w, h) => { if (w !== w0 || h !== h0) { c = make(w, h); w0 = w; h0 = h; } return c; }; };

/* ---- Race day in five pictures: the same stadium as the top of the page, at five moments ---- */
const LIGHT = {
  day: { sky: ["#8fd0dc", "#bfe3dc", "#ffe0c2", "#ffc2ae"], far: ["#cdb9cf", "#fff1cf", 0.12], near: ["#a793bd", "#ffe3a0", 0.16], tree: 0, shade: 0 },
  dusk: { sky: ["#54468c", "#8f6fae", "#e79aa6", "#ffc2ae"], far: ["#a585b4", "#ffe3a0", 0.3], near: ["#77609c", "#ffe3a0", 0.4], tree: 0.25, shade: 0.16, lights: true },
  night: { sky: ["#1b1333", "#2b1f52", "#573a80"], far: ["#4d3d7d", "#ffd98a", 0.4], near: ["#3a2b63", "#ffd98a", 0.45], tree: 0.45, shade: 0, lights: true, stars: true },
};
const FLAGS = ["#ff6a2b", "#ffffff", "#28b5a4"], YELLOW = "#e9f542", ROAD = 38, ROW = 20;
// Paints sky, city, trees, stand, crowd, blocks and road. `seat(i)` says who sits where; it returns a mood, "card", or null for an empty seat.
const stadium = (light, { rows = 2, seat = () => 0, boards = true, seed = 17 } = {}) => {
  const L = LIGHT[light], r = random(seed * 7919), who = Array.from({ length: 120 }, () => [Math.floor(r() * 48), r()]);
  const back = keep((w, h) => {
    const c = sky(w, h, L.sky), x = c.getContext("2d"), top = h - ROAD, stand = top - 10 - rows * ROW, q = random(9);
    if (L.stars) for (let i = 0; i < 40; i++) R(x, q() < 0.4 ? "#ffffff" : "#a98bf0", Math.floor(q() * w), Math.floor(q() * h * 0.45), 1, 1);
    x.drawImage(towers(w + 60, 86, { base: L.far[0], lit: L.far[1], seed: seed + 3, glow: L.far[2] }), -20, stand - 72); x.drawImage(towers(w + 60, 60, { base: L.near[0], lit: L.near[1], seed: seed + 31, glow: L.near[2] }), -8, stand - 42);
    for (let i = 0; i < w / 74 + 1; i++) x.drawImage(tree((i + seed) % 3, L.tree), i * 74 - 18 - ((seed * 13) % 40), stand - 40);
    return c;
  });
  return (x, w, h, t, shift = 0) => {
    const top = h - ROAD, stand = top - 10 - rows * ROW; x.drawImage(back(w, h), 0, 0);
    if (L.lights) for (const a of [18, w - 20]) floodlight(x, a, stand - 40, true, 60);
    for (let i = 0; i < w / 44; i++) pennant(x, i * 44 + 12, stand - 16, FLAGS[i % 3], still ? 0 : t + i);
    if (rows) R(x, "#3b2f66", 0, stand + 6, w, top - stand);
    const cards = [];
    for (let row = 0; row < rows; row++) {
      const y = stand + row * ROW + 4; R(x, row % 2 ? "#4a3b78" : "#554588", 0, y + 10, w, ROW + 4); R(x, "#8573b5", 0, y + 10, w, 1);
      for (let i = 0; i < Math.ceil(w / 20); i++) { const [n, b] = who[(row * 31 + i) % 120], mood = seat(b, t, row, i); if (mood === null) continue; const hold = mood === "card", a = i * 20 + 10 + (hold ? 0 : Math.round((b - 0.5) * 5)); seated(x, n, hold ? 9 : mood, a, y + 4); if (hold) cards.push([n, a, y]); }
    }
    for (const [n, a, y] of cards) { seated(x, n, 9, a, y + 4); card(x, a - 7, y + 9, 14, 13, YELLOW, skinOf(n)); }
    if (L.shade) { x.fillStyle = `rgba(36,26,61,${L.shade})`; x.fillRect(0, stand + 6, w, top - stand); }
    blocks(x, 0, top - 14, w, shift, 13); if (boards) for (let i = Math.floor(shift / 168); i * 168 < shift + w; i++) { const a = Math.round(i * 168 - shift + 62); R(x, INK, a - 1, top - 15, 62, 15); R(x, "#ff5c6c", a, top - 14, 60, 13); R(x, "#ff97a0", a, top - 14, 60, 1); text(x, "GET SET TYPE", a + 5, top - 10, "#ffffff"); }
    road(x, 0, top, w, ROAD, shift, L.shade || L.stars ? { ground: "#5c5380" } : {}); kerb(x, 0, h - 4, w, shift);
  };
};
const named = (x, s, a, b, me) => { const w = textWidth(s) + 7, m = Math.round(a), l = Math.round(m - w / 2), k = me ? YELLOW : "#ffffff"; b -= 7; R(x, INK, l + 1, b, w - 2, 11); R(x, INK, l, b + 1, w, 9); for (let i = 0; i < 5; i++) R(x, INK, m - Math.max(0, 3 - i) - 1, b + 10 + i, Math.max(0, 3 - i) * 2 + 3, 1); R(x, INK, m, b + 15, 1, 1); R(x, k, l + 1, b + 1, w - 2, 9); for (let i = 0; i < 4; i++) R(x, k, m - 3 + i, b + 10 + i, 7 - i * 2, 1); text(x, s, l + 4, b + 3, INK); };
const cheer = (b, t, wild = 0.5) => { const beat = still ? 0 : Math.sin(t * 7 + b * 6.3); return b < wild ? 4 + (still ? 1 : Math.round(1.5 + 1.5 * Math.sin(t * 6.5 + b * 6.3))) : b < wild + 0.1 ? 8 : beat > 0 ? 2 : 3; };
export const DAY = {
  // The desk by the track: a runner walks up, gets number 27 and runs off.
  signup() {
    const place = stadium("day", { rows: 0, boards: false, seed: 5 });
    return (x, w, h, dt, t) => {
      place(x, w, h, t); const g = h - 11, L = w - 70, q = still ? 3 : t % 7;
      R(x, INK, L + 1, h - 88, 2, 60); R(x, INK, L + 57, h - 88, 2, 60); R(x, "#3b2f66", L + 3, h - 78, 54, 50);
      seated(x, 5, q > 2 && q < 3.6 ? 5 : 0, L + 17, h - 59); seated(x, 14, q > 3.6 ? 2 : 0, L + 42, h - 59);
      R(x, INK, L - 3, h - 44, 66, 20); R(x, "#ff5c6c", L - 2, h - 43, 64, 18); R(x, "#ff97a0", L - 2, h - 43, 64, 1); R(x, "#d9455c", L - 2, h - 27, 64, 2); text(x, "SIGN UP", L + 14, h - 37, "#ffffff");
      for (let i = 0; i < 6; i++) { const k = i % 2 ? "#ffffff" : "#ff5c6c"; R(x, INK, L - 4 + i * 11, h - 95, 12, 17); R(x, k, L - 3 + i * 11, h - 94, 11, 13); R(x, mix(k, "#4b2466", 0.25), L - 3 + i * 11, h - 84, 11, 3); R(x, k, L - 2 + i * 11, h - 81, 9, 2); }
      const spot = L - 22; if (q < 2) put(x, "late", "walk", t * 0.95, -20 + ((spot + 20) * q) / 2, g); else if (q < 3.7) { const u = Math.min(1, (q - 2) / 0.8); put(x, u < 1 ? "late" : "guest", u < 1 ? "walk" : "cheer", u < 1 ? 0 : t * 1.4, spot, g); if (u < 1) { const a = Math.round(L + 4 + (spot - L - 4) * u), b = Math.round(h - 50 - Math.sin(u * 3.1) * 22); R(x, INK, a - 1, b - 1, 14, 12); R(x, "#ffffff", a, b, 12, 10); R(x, "#e8364f", a, b, 12, 3); text(x, "27", a + 2, b + 4, INK); } } else put(x, "guest", "run", (q - 3.7) * 1.35, spot + (q - 3.7) * 74, g);
    };
  },
  // The practice evening: lights on, seats half empty.
  warm() {
    const place = stadium("night", { seed: 23, seat: (b, t) => (b < 0.55 ? null : b > 0.9 ? 8 : Math.sin(t * 0.9 + b * 40) > 0.6 ? 1 : 0) });
    return (x, w, h, dt, t) => { place(x, w, h, t); put(x, "jog", "stretch", t * 0.4, w * 0.3, h - 20); put(x, "chai", "run", t * 1.05, w * 0.7, h - 9); };
  },
  // Qualifying: the race from the top of the page, up close.
  race() {
    const place = stadium("dusk", { seed: 42, seat: (b, t) => cheer(b, t, 0.3) });
    return (x, w, h, dt, t) => { const s = still ? 0 : t * 66; place(x, w, h, t, s); [["bell", 0.22, 0.3, 24], ["walk", 0.8, 0.1, 17], ["you", 0.5, 0.65, 8]].forEach(([id, at, off, up]) => { const a = w * at + (still ? 0 : Math.sin(t * 0.7 + off * 9) * 7); put(x, id, "run", still ? off : s / 84 + off, a, h - up); if (id === "you") named(x, "YOU", a, h - up - 82 + 6, true); }); };
  },
  // The final: night, full stand, cards up.
  final() {
    const place = stadium("night", { seed: 58, seat: (b, t, row, i) => (row === 0 && i % 3 === 1 ? "card" : cheer(b, t, 0.7)) });
    return (x, w, h, dt, t) => {
      const s = still ? 0 : t * 104; place(x, w, h, t, s);
      put(x, "wifi", "run", s / 84 + 0.4, w * 0.66 + (still ? 0 : Math.sin(t * 0.9) * 9), h - 20); put(x, "bus", "run", s / 84, w * 0.36 - (still ? 0 : Math.sin(t * 0.9) * 9), h - 9);
    };
  },
  // The podium, in front of the same crowd.
  win() {
    const place = stadium("day", { seed: 76, seat: (b, t) => cheer(b, t, 0.6), boards: false }), bits = sparks();
    return (x, w, h, dt, t) => {
      place(x, w, h, t); const m = Math.round(w / 2), floor = h - 8;
      for (const [a, tall, n, k, id, off] of [[m - 59, 20, "2", "#7d5fd6", "jog", 0.3], [m + 20, 13, "3", "#28a596", "bus", 0.6], [m - 20, 30, "1", "#ff5c6c", "you", 0]]) { const y = floor - tall; R(x, INK, a - 1, y - 1, 42, tall + 2); R(x, k, a, y, 40, tall); R(x, mix(k, "#ffffff", 0.45), a, y, 40, 2); R(x, mix(k, "#4b2466", 0.35), a, floor - 2, 40, 2); if (tall > 14) text(x, n, a + 16, y + 6, "#ffffff", 2); else text(x, n, a + 18, y + 5, "#ffffff"); put(x, id, "cheer", still ? 0.2 : t * 1.2 + off, a + 20, y + 1); }
      if (!still && Math.random() < dt * 2) bits.burst(Math.random() * w, 14, 12, 50); bits.step(dt); bits.draw(x);
    };
  },
};

/* ---- Prizes, drawn from photographs of the real things, with no maker's name on them ---- */
const cap = (a, b, ra, rb, color, more) => ({ a, b, ra, rb, color, ...more });
const pad = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
// A flat shape with hard pixel edges.
const poly = (x, pts, k, alpha = 1) => { x.fillStyle = k; x.globalAlpha = alpha; const ys = pts.map((p) => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) { const m = y + 0.5, at = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (p[1] <= m !== q[1] <= m) at.push(p[0] + ((m - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); }); at.sort((p, q) => p - q); for (let i = 0; i + 1 < at.length; i += 2) { const l = Math.round(at[i]), r = Math.round(at[i + 1]); if (r > l) x.fillRect(l, y, r - l, 1); } } x.globalAlpha = 1; };
const line = (x, a, b, k, w = 1, alpha = 1) => { x.fillStyle = k; x.globalAlpha = alpha; const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1); for (let i = 0; i <= n; i++) x.fillRect(Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n), w, w); x.globalAlpha = 1; };
const wire = (pts, r, color, more) => { const out = [], n = pts.length; more = { flat: true, group: pts, ...more }; for (let i = 0; i < n - 1; i++) { const p = (j) => pts[Math.max(0, Math.min(n - 1, j))], f = (t, d) => 0.5 * (2 * p(i)[d] + (p(i + 1)[d] - p(i - 1)[d]) * t + (2 * p(i - 1)[d] - 5 * p(i)[d] + 4 * p(i + 1)[d] - p(i + 2)[d]) * t * t + (3 * p(i)[d] - p(i - 1)[d] - 3 * p(i + 1)[d] + p(i + 2)[d]) * t ** 3); for (let q = 0; q < 5; q++) out.push(cap([f(q / 5, 0), f(q / 5, 1)], [f((q + 1) / 5, 0), f((q + 1) / 5, 1)], r, r, color, more)); } return out; };
const made = new Map(), once = (key, f) => { if (!made.has(key)) made.set(key, f()); return made.get(key); };
// The full-size black keyboard: raised top plate, three green lights, number pad, tall Enter keys. `on` is the key being pressed.
const LAY = (() => { const out = [], row = (y, x, ws) => { for (const w of ws) { if (w > 0) out.push([x, y, w, 1]); x += Math.abs(w); } }, n = (k, v = 1) => Array(k).fill(v);
  row(0, 0, [1, -1, ...n(4), -0.5, ...n(4), -0.5, ...n(4), -0.35, ...n(3)]); row(1.25, 0, [...n(13), 2, -0.35, ...n(3), -0.35, ...n(4)]); row(2.25, 0, [1.5, ...n(12), -1.5, -0.35, ...n(3), -0.35, ...n(3)]); row(3.25, 0, [1.75, ...n(12), -1.25, -3.7, ...n(3)]); row(4.25, 0, [2.25, ...n(10), 2.75, -0.35, -1, 1, -1, -0.35, ...n(3)]); row(5.25, 0, [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25, -0.35, ...n(3), -0.35, 2, 1]);
  out.push([13.5, 2.25, 1.5, 2], [21.7, 2.25, 1, 2], [21.7, 4.25, 1, 2]); return out; })();
const keyboard = (on) => once("kb" + on, () => {
  const [c, x] = pad(204, 82), U = 8.4, L = 6, T = 20; x.fillStyle = "#26242c"; for (let i = 0; i < 26; i++) x.fillRect(159 + Math.round(Math.sin(i / 5) * 4), 15 - i * 0.6, 2, 2);
  R(x, "#141218", 1, 12, 202, 67); R(x, "#141218", 2, 11, 200, 69); R(x, "#35333c", 2, 12, 200, 60); R(x, "#4d4a56", 3, 12, 198, 1); poly(x, [[60, 12], [122, 12], [118, 17], [64, 17]], "#1c1a21"); line(x, [60, 12], [64, 16], "#5f5c69"); line(x, [64, 17], [118, 17], "#5f5c69"); // the top plate
  R(x, "#1c1a21", L - 2, T - 2, 196, 53); R(x, "#2b2932", 2, 72, 200, 6); R(x, "#5a5764", 2, 72, 200, 1); // the front edge
  R(x, "#09080c", 160, T - 1, 35, 8); ["#7dff6a", "#7dff6a", "#3d6b3a"].forEach((k, i) => { R(x, k, 166 + i * 10, T + 1, 2, 2); R(x, "#a7a4b2", 165 + i * 10, T + 5, 4, 1); });
  LAY.forEach(([a, b, w, h], i) => { const l = Math.round(L + a * U), t = Math.round(T + b * U), r = Math.round(L + (a + w) * U) - 1, m = Math.round(T + (b + h) * U) - 1, d = i === on ? 1 : 0; R(x, "#0d0c10", l, t, r - l, m - t); R(x, d ? "#e9f542" : "#494652", l, t + d, r - l, m - t - 2); R(x, d ? "#fbffb0" : "#6f6b7b", l, t + d, r - l, 1); R(x, d ? "#c9d42e" : "#5a5664", l + 1, t + d + 1, r - l - 2, m - t - 4); if (w !== 6.25) { const k = d ? INK : "#f1eff7"; if (w === 1 && h === 1) { R(x, k, l + 2, t + d + 2, 2, 1); if (i % 3) R(x, k, l + 2, t + d + 2, 1, 2); if (i % 2) R(x, k, l + 3, t + d + 3, 1, 1); } else R(x, k, l + 2, t + d + 2, Math.min(7, Math.round(w * 3)), 1); } });
  return c;
});
const earphones = () => once("ear", () => {
  const W = "#f1eff6", more = { edge: true }, parts = [];
  for (let i = 0; i < 4; i++) { const rx = 47 - i * 5.4, ry = 15 - i * 2.9, cy = 114 - i * 0.6; for (let q = 0; q < 34; q++) { const p = (n) => [71 + Math.cos((n / 34) * 6.2832) * rx, cy + Math.sin((n / 34) * 6.2832) * ry]; parts.push(cap(p(q), p(q + 1), 1.5, 1.5, W, { edge: true, flat: true, group: "coil" + i })); } }
  parts.push(...wire([[50, 46], [50, 74], [51, 92], [55, 104], [61, 106], [65, 100], [66, 84], [66, 34], [68, 20], [78, 9], [88, 13], [91, 26]], 1.5, W, more), ...wire([[91, 74], [91, 90], [91, 101]], 1.5, W, more), ...wire([[25, 82], [25, 98], [24, 112]], 1.5, W, more), ...wire([[121, 68], [121, 92], [119, 112]], 1.5, W, more));
  parts.push(cap([38, 17], [41, 16], 10.5, 9.5, W), cap([50, 10], [50, 44], 3.4, 3.2, W, more), cap([50, 45], [50, 49], 2.1, 2, W)); // left bud, seen from behind
  parts.push(cap([25, 54], [25, 77], 3.5, 3.1, W), cap([25, 78], [25, 82], 2.1, 2, W), cap([25, 44], [26, 44], 11.6, 11.6, W, more)); // right bud
  parts.push(cap([91, 32], [91, 70], 4.2, 4.2, W, more), cap([91, 27], [91, 30], 2.3, 2.3, W), cap([91, 73], [91, 76], 2.3, 2.3, W), cap([121, 40], [121, 60], 4.6, 4.6, W, more), cap([121, 63], [121, 68], 2.7, 2.5, W)); // volume control and plug
  parts.push(cap([121, 17], [121, 36], 3, 3, "#d9a63a"), cap([121, 11], [121, 13], 2, 2.8, "#d9a63a"), cap([121, 8], [121, 10], 1.3, 2.4, "#d9a63a"));
  const [c, x] = solid(134, 134, parts); for (const y of [17, 23, 29]) R(x, INK, 118, y, 6, 1.5); R(x, "#ffe9a3", 119, 12, 1, 24);
  R(x, INK, 14, 39, 4, 11); R(x, INK, 13, 41, 6, 7); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) R(x, "#8d8a98", 14 + j, 40 + i, 1, 1); R(x, INK, 30, 43, 5, 3); R(x, "#8d8a98", 31, 44, 3, 1); text(x, "R", 22, 42, "#8d8a98"); // speaker, vent
  for (let y = 36; y < 67; y++) { R(x, "#c9c5d6", 88, y, 1, 1); R(x, "#c9c5d6", 93, y, 1, 1); } R(x, "#8d8a98", 90, 39, 3, 1); R(x, "#8d8a98", 91, 38, 1, 3); R(x, "#8d8a98", 90, 63, 3, 1); return c;
});
// Four clear clicker keys on a smoky case. `on` is the key held down.
const clicker = (on) => once("ck" + on, () => {
  const [c, x] = pad(172, 124), metal = "#aeb2c4", ring = [];
  for (let i = 0; i < 16; i++) { const p = (n) => [146 + Math.cos(n * 0.3927) * 13, 26 + Math.sin(n * 0.3927) * 10]; ring.push(cap(p(i), p(i + 1), 1.7, 1.7, metal, { edge: true, group: "ring" })); }
  ring.push(cap([134, 21], [158, 21], 1.1, 1.1, metal, { edge: true })); const chain = [[152, 80], [160, 74], [165, 64], [164, 54], [157, 45], [150, 38]]; ring.push(...wire(chain, 1.3, "#6f7388")); wire(chain, 1, metal).forEach((p, i) => { if (i % 2 === 0) ring.push(cap(p.a, p.a, 2.7, 2.7, metal, { edge: true })); }); ring.push(cap([152, 82], [149, 86], 2, 2, metal, { edge: true }));
  x.drawImage(solid(172, 124, ring)[0], 0, 0);
  const A = [32, 7], B = [11, -9], at = (o, a, b, up) => [o[0] + (A[0] * a) + B[0] * b, o[1] + A[1] * a + B[1] * b - up];
  for (let i = 0; i < 4; i++) {
    const o = [6 + i * 33.4, 84 + i * 7.4], q = (a, b, up) => at(o, a, b, up), D = i === on ? 5 : 0;
    poly(x, [q(0, 0, 0), q(1, 0, 0), q(1, 1, 0), q(1, 1, 23), q(0, 1, 23), q(0, 0, 23)], "#565363", 0.62); poly(x, [q(1, 0, 0), q(1, 1, 0), q(1, 1, 23), q(1, 0, 23)], "#2c2937", 0.6);
    poly(x, [q(0.2, 0.2, 5), q(0.8, 0.2, 5), q(0.8, 0.2, 21), q(0.2, 0.2, 21)], "#d9d6e2", 0.8); poly(x, [q(0.36, 0.2, 9), q(0.64, 0.2, 9), q(0.64, 0.2, 13), q(0.36, 0.2, 13)], "#8b8798", 0.9); // the switch inside
    poly(x, [q(0, 0, 23), q(1, 0, 23), q(1, 1, 23), q(0, 1, 23)], "#8a8798", 0.9); line(x, q(0, 0, 23), q(1, 0, 23), "#d5d2e0"); line(x, q(0, 0, 0), q(1, 0, 0), INK, 2); line(x, q(0, 0, 0), q(0, 0, 23), INK, 2); line(x, q(1, 0, 0), q(1, 0, 23), INK, 2); line(x, q(1, 0, 0), q(1, 1, 0), INK, 2); line(x, q(1, 1, 0), q(1, 1, 23), INK, 1);
    poly(x, [q(0.14, 0.14, 23), q(0.86, 0.14, 23), q(0.86, 0.86, 23), q(0.86, 0.86, 28), q(0.14, 0.86, 28), q(0.14, 0.14, 28)], "#f3f1f8"); poly(x, [q(0.86, 0.14, 23), q(0.86, 0.86, 23), q(0.86, 0.86, 28), q(0.86, 0.14, 28)], "#bdb9cb"); 
    poly(x, [q(0.28, 0.3, 28), q(0.72, 0.3, 28), q(0.72, 0.3, 41 - D), q(0.28, 0.3, 41 - D)], "#2aa3e8"); poly(x, [q(0.72, 0.3, 28), q(0.72, 0.75, 28), q(0.72, 0.75, 41 - D), q(0.72, 0.3, 41 - D)], "#1673b4"); poly(x, [q(0.28, 0.3, 28), q(0.38, 0.3, 28), q(0.38, 0.3, 41 - D), q(0.28, 0.3, 41 - D)], "#7dd0ff"); poly(x, [q(0.56, 0.18, 23), q(0.66, 0.18, 23), q(0.66, 0.18, 27), q(0.56, 0.18, 27)], "#c9743a");
    const lo = 25 - D, hi = 47 - D, I = 0.17, glass = i === on ? "#e9f542" : "#dcebf7"; // the clear cap
    poly(x, [q(0, 0, lo), q(1, 0, lo), q(1 - I, I, hi), q(I, I, hi)], glass, 0.34); poly(x, [q(1, 0, lo), q(1, 1, lo), q(1 - I, 1 - I, hi), q(1 - I, I, hi)], "#6d6a80", 0.42); poly(x, [q(I, I, hi), q(1 - I, I, hi), q(1 - I, 1 - I, hi), q(I, 1 - I, hi)], glass, 0.72);
    for (const [m, n, k, w] of [[[0, 0, lo], [1, 0, lo], "#4b4859", 1], [[1, 0, lo], [1, 1, lo], "#4b4859", 1], [[0, 0, lo], [I, I, hi], "#5d5a6d", 1], [[1, 0, lo], [1 - I, I, hi], "#5d5a6d", 1], [[1, 1, lo], [1 - I, 1 - I, hi], "#5d5a6d", 1], [[I, I, hi], [1 - I, I, hi], INK, 2], [[1 - I, I, hi], [1 - I, 1 - I, hi], INK, 2], [[1 - I, 1 - I, hi], [I, 1 - I, hi], INK, 1], [[I, 1 - I, hi], [I, I, hi], INK, 1]]) line(x, q(...m), q(...n), k, w);
    const m = q(0.5, 0.5, hi).map(Math.round); R(x, "#565363", m[0] - 4, m[1] - 1, 9, 4); R(x, "#565363", m[0] - 3, m[1] - 2, 7, 6); R(x, "#f3f1f8", m[0] - 2, m[1] + 0, 5, 2); R(x, "#f3f1f8", m[0], m[1] - 1, 1, 4); line(x, q(0.12, 0, lo + 3), q(0.22, 0.12, hi - 5), "#ffffff", 2, 0.85);
  }
  return c;
});
const shirt = () => once("tee", () => {
  const [c, x] = pad(120, 112), K = "#ff5c6c", D = "#cf4460", M = "#e94f63", H = "#ff8a94", body = [[34, 8], [48, 4], [72, 4], [86, 8], [89, 30], [88, 106], [32, 106], [31, 30]], left = [[36, 7], [31, 34], [20, 46], [3, 36], [14, 17], [24, 10]], flip = (p) => p.map(([a, b]) => [120 - a, b]);
  for (const s of [body, left, flip(left)]) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) poly(x, s.map(([p, q]) => [p + a, q + b]), INK);
  poly(x, left, K); poly(x, flip(left), M); poly(x, body, K); poly(x, [[77, 34], [89, 30], [88, 106], [74, 106]], M); poly(x, [[83, 50], [88, 40], [88, 106], [81, 106]], D); poly(x, [[34, 34], [40, 36], [38, 104], [33, 104]], H, 0.7);
  poly(x, [[31, 34], [20, 46], [17, 44], [29, 30]], D); poly(x, [[89, 34], [100, 46], [103, 44], [91, 30]], D); line(x, [36, 9], [31, 34], D); line(x, [84, 9], [89, 34], D); line(x, [5, 34], [21, 43], H); line(x, [115, 34], [99, 43], D); line(x, [33, 102], [87, 102], D); for (const [a, b] of [[[42, 92], [58, 84]], [[78, 78], [64, 86]], [[36, 48], [46, 42]], [[84, 44], [74, 40]]]) line(x, a, b, M, 2);
  poly(x, [[46, 3], [74, 3], [70, 12], [60, 16], [50, 12]], "#a93350"); poly(x, [[47, 2], [73, 2], [69, 6], [51, 6]], "#7f2541"); line(x, [46, 5], [51, 13], H, 2); line(x, [51, 13], [60, 17], H, 2); line(x, [60, 17], [69, 13], H, 2); line(x, [69, 13], [73, 5], H, 2);
  text(x, "GET", 46, 32, "#ffffff", 2); text(x, "SET", 46, 45, "#ffffff", 2); text(x, "TYPE", 43, 58, "#e9f542", 2); R(x, "#ffffff", 44, 72, 32, 2); return c;
});
// These two scenes keep one fixed size inside and scale as a whole, so nothing is ever cut off, on any screen.
const scene = (canvas, W, H, draw) => {
  const [low, x] = pad(W, H), out = canvas.getContext("2d"); let seen = false, last = 0;
  const show = (t) => { x.clearRect(0, 0, W, H); draw(x, t); const k = Math.max(1, Math.ceil((canvas.clientWidth * (devicePixelRatio || 1)) / W)); if (canvas.width !== W * k || canvas.height !== H * k) { canvas.width = W * k; canvas.height = H * k; } out.imageSmoothingEnabled = false; out.clearRect(0, 0, W * k, H * k); out.drawImage(low, 0, 0, W * k, H * k); };
  new ResizeObserver(() => show(last / 1000)).observe(canvas); show(0); if (still) return; new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas);
  const tick = (now) => { requestAnimationFrame(tick); if (!seen || document.hidden || now - last < 40) return; last = now; show(now / 1000); }; requestAnimationFrame(tick);
};
export const podium = (canvas) => scene(canvas, 560, 262, (x, t) => {
  for (const [id, a, w, tall, n, k] of [["ear", 4, 164, 62, "2", "#7a5bd6"], ["ck", 384, 172, 44, "3", "#159081"], ["kb", 166, 220, 88, "1", "#e23f58"]]) {
    const top = 262 - tall; R(x, INK, a - 2, top - 2, w + 4, tall + 2); R(x, k, a, top, w, tall); R(x, mix(k, "#ffffff", 0.45), a, top, w, 5); R(x, mix(k, "#ffffff", 0.2), a, top + 5, 3, tall); R(x, mix(k, "#4b2466", 0.35), a + w - 6, top + 5, 6, tall); const z = n === "1" ? 8 : 6; text(x, n, Math.round(a + w / 2 - (textWidth(n) * z) / 2) + 2, top + Math.round((tall - z * 5) / 2) + 4, mix(k, "#241a3d", 0.45), z); text(x, n, Math.round(a + w / 2 - (textWidth(n) * z) / 2), top + Math.round((tall - z * 5) / 2) + 2, "#ffffff", z);
    const p = id === "ear" ? earphones() : id === "ck" ? clicker(still ? -1 : Math.floor(t * 3) % 6) : keyboard(still ? -1 : Math.floor(t * 5) % 9 < 6 ? [30, 41, 52, 47, 58, 33][Math.floor(t * 5) % 9] : -1), l = Math.round(a + (w - p.width) / 2), y = top - p.height + (id === "kb" ? 1 : id === "ear" ? 2 : 6);
    x.fillStyle = "rgba(36,26,61,.4)"; x.fillRect(l + p.width * 0.08, top - 1, p.width * 0.84, 4); x.drawImage(p, l, y);
    if (!still) { const s = Math.floor(t * 3 + tall) % 9; if (s < 3) { const u = l + p.width * [0.14, 0.84, 0.5][s], v = y + p.height * [0.25, 0.35, 0.12][s]; R(x, "#ffffff", u - 3, v, 7, 1); R(x, "#ffffff", u, v - 3, 1, 7); R(x, "#ffffff", u - 1, v - 1, 3, 3); } }
  }
});
export const prize = (canvas) => scene(canvas, 150, 132, (x, t) => { const line = (q) => 8 + Math.sin((q / 150) * Math.PI) * 5; for (let q = 0; q < 150; q++) R(x, "#a98bf0", q, line(q), 1, 1); x.save(); x.translate(75, 14); x.transform(1, 0, still ? 0 : Math.sin(t * 1.5) * 0.05, 1, 0, 0); x.drawImage(shirt(), -60, -2); x.restore(); R(x, "#ffc928", 51, 8, 4, 10); R(x, "#ffc928", 95, 8, 4, 10); });
export function skyline(canvas) { let back, w0; const bits = sparks(); return stage(canvas, (x, w, h, dt) => { if (w !== w0) { w0 = w; back = sky(w, h, ["#ffc2ae", "#ffd9b0", "#fff0c4"]); back.getContext("2d").drawImage(towers(w, 84, { base: "#f0c4b0", lit: "#fff6dc", seed: 88, glow: 0.1 }), 0, h - 86); } x.drawImage(back, 0, 0); if (!still && Math.random() < dt * 1.3) bits.burst(Math.random() * w, 20 + Math.random() * 40, 12, 60); bits.step(dt); bits.draw(x); }); }

/* ---- What is allowed and what is not ---- */
const hand = (x, a, b, k = "#b97848") => { const [c] = solid(24, 26, [cap([12, 25], [12, 15], 5, 5.4, "#ff5c6c"), cap([12, 17], [12, 13], 6, 6, k), ...[[6, 5], [10, 2], [14, 3], [18, 6]].map(([q, r]) => cap([q + 0.5, 13], [q, r + 1], 2, 1.7, k, { edge: true })), cap([18, 17], [22, 12], 2, 1.7, k)]); x.drawImage(c, Math.round(a), Math.round(b)); };
const bubble = (x, a, b, w, h, k = "#ffffff") => { R(x, INK, a, b - 1, w, h + 2); R(x, INK, a - 1, b, w + 2, h); R(x, k, a, b, w, h); };
const phone = (x, a, b) => { R(x, INK, a, b, 32, 52); R(x, "#5d4c8e", a + 1, b + 1, 30, 50); R(x, "#dff3f0", a + 3, b + 4, 26, 44); };
const ICONS = {
  hands(x, t) { R(x, INK, 5, 30, 54, 24); R(x, "#5d4c8e", 6, 31, 52, 19); R(x, "#3b2f66", 6, 50, 52, 3); for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const on = Math.floor(t * 5) % 8 === (i * 3 + r) % 8; R(x, on ? "#e9f542" : "#ffffff", 8 + i * 6, 33 + r * 6 + (on ? 1 : 0), 5, 4); } const s = Math.sin(t * 9) * 2; hand(x, 7, 36 + s); x.save(); x.translate(57, 0); x.scale(-1, 1); hand(x, 0, 36 - s); x.restore(); },
  paste(x, t) { const u = Math.min(1, (t % 2.4) / 0.6), b = 20 + (1 - u) * -14; R(x, INK, 13, 10, 32, 42); R(x, "#ff8a3d", 14, 11, 30, 40); R(x, INK, 22, 6, 14, 8); R(x, "#cfc9e6", 23, 7, 12, 6); R(x, "#ffffff", 17, 16, 24, 31); R(x, INK, 25, b, 28, 32); R(x, "#ffffff", 26, b + 1, 26, 30); for (let i = 0; i < 5; i++) R(x, "#a98bf0", 29, b + 6 + i * 5, i === 4 ? 12 : 20, 2); },
  voice(x, t) { const [c] = solid(64, 60, [cap([32, 54], [32, 46], 1.6, 1.6, "#5d4c8e"), cap([24, 55], [40, 55], 1.8, 1.8, "#5d4c8e"), cap([20, 30], [24, 42], 1.5, 1.5, "#5d4c8e"), cap([24, 42], [40, 42], 1.5, 1.5, "#5d4c8e"), cap([40, 42], [44, 30], 1.5, 1.5, "#5d4c8e"), cap([32, 14], [32, 32], 8, 8, "#28b5a4")]); x.drawImage(c, 0, 0); for (let i = 0; i < 4; i++) R(x, "#1b7a78", 27, 13 + i * 5, 10, 2); for (let i = 0; i < 3; i++) { const h = 5 + Math.abs(Math.sin(t * 6 + i)) * 15; for (const a of [11 - i * 4, 52 + i * 4]) R(x, "#ff5c6c", a, 24 - h / 2, 2, h); } },
  suggest(x, t) { phone(x, 16, 5); R(x, "#a98bf0", 20, 12, 18, 2); R(x, "#a98bf0", 20, 17, 13, 2); const on = Math.floor(t * 1.4) % 3; for (let i = 0; i < 3; i++) { bubble(x, 4 + i * 20, 27, 16, 9, on === i ? "#e9f542" : "#ffffff"); R(x, INK, 7 + i * 20, 31, 9, 2); } for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) R(x, "#ffffff", 20 + i * 5, 41 + r * 4, 4, 3); x.save(); x.translate(on * 20 - 8, 0); hand(x, 14, 38); x.restore(); },
  swipe(x, t) { phone(x, 16, 5); for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) R(x, "#ffffff", 20 + i * 5, 24 + r * 6, 4, 5); const n = Math.floor((t * 22) % 46); let a = 22, b = 28; for (let i = 0; i < n; i++) { a = 22 + i * 0.44; b = 32 + Math.sin(i / 6) * 8; R(x, "#ff5c6c", a, b, 3, 3); } hand(x, a - 9, b + 1); },
  helper(x, t) { R(x, "#5d4c8e", 6, 42, 52, 3); x.imageSmoothingEnabled = false; seated(x, 5, 0, 18, 29); seated(x, 24, Math.sin(t * 5) > 0 ? 1 : 2, 46, 26); R(x, INK, 3, 43, 58, 13); R(x, "#5d4c8e", 4, 44, 56, 11); for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) R(x, "#ffffff", 6 + i * 6, 45 + r * 5, 5, 3); },
};
export function rule(canvas, id, ok) {
  canvas.width = 72; canvas.height = 64; const x = canvas.getContext("2d");
  const draw = (t) => { x.clearRect(0, 0, 72, 64); ICONS[id](x, t); const a = 52, b = 40; R(x, INK, a, b + 2, 19, 15); R(x, INK, a + 2, b, 15, 19); R(x, ok ? "#28b5a4" : "#e8364f", a + 1, b + 3, 17, 13); R(x, ok ? "#28b5a4" : "#e8364f", a + 3, b + 1, 13, 17); if (ok) for (let i = 0; i < 9; i++) R(x, "#ffffff", a + 5 + i, b + (i < 3 ? 9 + i : 14 - i), 2, 3); else for (let i = 0; i < 9; i++) { R(x, "#ffffff", a + 5 + i, b + 5 + i, 2, 2); R(x, "#ffffff", a + 13 - i, b + 5 + i, 2, 2); } };
  draw(1); if (still) return; let seen = false; new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas); setInterval(() => { if (seen && !document.hidden) draw(performance.now() / 1000); }, 90);
}

/* ---- The street at night, for the end of the page ---- */
export function night(canvas) {
  const bits = sparks(), rockets = []; let back, w0, h0, wait = 0.1;
  const fire = (a, b) => rockets.push({ a, b: h0 || 200, to: b, k: ["#ff5c6c", "#e9f542", "#7fe0d2", "#ffc928", "#c9b3ff"][Math.floor(Math.random() * 5)] });
  const s = stage(canvas, (x, w, h, dt, t) => {
    if (w !== w0 || h !== h0) { w0 = w; h0 = h; back = sky(w, h, ["#1b1333", "#2b1f52", "#573a80", "#a85a86"]); const q = back.getContext("2d"), r = random(3); for (let i = 0; i < w / 5; i++) R(q, r() < 0.3 ? "#ffffff" : "#a98bf0", r() * w, r() * h * 0.6, 1, 1); R(q, "#1f3f66", 0, h - 34, w, 34); for (let i = 0; i < w / 4; i++) R(q, "#4b6a9c", r() * w, h - 32 + r() * 30, 3 + r() * 6, 1); for (let a = -40; a < w; a += 218) seaLink(q, a, h - 34, "#7a5a9c"); q.drawImage(towers(Math.round(w * 0.36), 74, { base: "#3a2b63", lit: "#ffd98a", seed: 7, glow: 0.45 }), 0, h - 78); q.drawImage(towers(Math.round(w * 0.3), 60, { base: "#3a2b63", lit: "#ffd98a", seed: 19, glow: 0.45 }), Math.round(w * 0.7), h - 64); }
    x.drawImage(back, 0, 0); wait -= dt; if (wait < 0 && !still) { fire(w * (0.12 + Math.random() * 0.76), h * (0.12 + Math.random() * 0.3)); wait = 0.9 + Math.random() * 1.6; }
    for (let i = rockets.length; i--;) { const p = rockets[i]; p.b -= dt * 150; R(x, p.k, p.a, p.b, 1, 4); R(x, "#ffffff", p.a, p.b, 1, 1); if (p.b <= p.to) { rockets.splice(i, 1); bits.burst(p.a, p.b, 46, 78, p.k); bits.burst(p.a, p.b, 16, 40, "#ffffff"); } } bits.step(dt); bits.draw(x);
  }, { fps: 40 });
  canvas.addEventListener("pointerdown", (e) => { const b = canvas.getBoundingClientRect(); fire(((e.clientX - b.left) / b.width) * w0, ((e.clientY - b.top) / b.height) * h0); }); return s;
}
export function home(canvas) { // the walk home after the race
  return stage(canvas, (x, w, h, dt, t) => { R(x, "#3a2b63", 0, 0, w, h); R(x, "#4d3d7d", 0, h - 34, w, 8); kerb(x, 0, h - 27, w, 0); road(x, 0, h - 23, w, 23, 0, { ground: "#3b3160", paint: "#8a78bd" }); for (let a = 40; a < w; a += 150) lamp(x, a, h - 76, true); const go = still ? w * 0.4 : ((t * 17 + w * 0.3) % (w + 240)) - 60; put(x, "you", "walk", t * 0.8, go, h - 26); put(x, "nap", "walk", t * 0.74 + 0.4, go - 34, h - 26); const far = still ? w * 0.7 : w + 70 - ((t * 46 + w * 0.35) % (w + 300)); put(x, "bus", "run", t * 0.95, far, h - 6, true); });
}
/* ---- Icons in the colours people already know them by ---- */
// Drawn large and smooth, then read back one square at a time, so the edges stay crisp.
const N = 24, handset = (x, k, s = 1) => { x.save(); x.translate(12, 12); x.scale(s, s); x.strokeStyle = k; x.fillStyle = k; x.lineWidth = 3.2; x.beginPath(); x.arc(5.6, -5.6, 11, Math.PI * 0.56, Math.PI * 0.94); x.stroke(); for (const [a, b] of [[-4.2, -4.4], [4.4, 4.2]]) { x.save(); x.translate(a, b); x.rotate(Math.PI / 4); x.fillRect(-2.6, -2.4, 5.2, 4.8); x.restore(); } x.restore(); };
const shape = (x, k, pts) => { x.fillStyle = k; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); }, disc = (x, k, a, b, r) => { x.fillStyle = k; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }, slab = (x, k, a, b, w, h, r = 0) => { x.fillStyle = k; x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };
const DRAW = {
  phone(x) { slab(x, "#1f9d3f", 1, 1, 22, 22, 5); slab(x, "#34c759", 1, 1, 22, 20.5, 5); handset(x, "#ffffff", 1.05); },
  chat(x) { shape(x, "#ffffff", [[0.6, 23.4], [2.6, 14], [10, 21.4]]); disc(x, "#ffffff", 12.3, 11.7, 11.3); shape(x, "#25d366", [[2.6, 21.4], [4.2, 15], [9, 20]]); disc(x, "#25d366", 12.3, 11.7, 9.6); handset(x, "#ffffff", 0.8); },
  mail(x) { slab(x, "#ffffff", 1, 4, 22, 16, 1.5); shape(x, "#d7dbe6", [[5, 20], [12, 12.5], [19, 20]]); slab(x, "#4285f4", 1, 7, 4, 13); slab(x, "#34a853", 19, 7, 4, 13); shape(x, "#ea4335", [[1, 4.5], [5, 4.5], [12, 10.4], [19, 4.5], [23, 4.5], [23, 8], [12, 16.6], [1, 8]]); shape(x, "#c5221f", [[1, 5], [5, 8], [5, 11.6], [1, 8]]); shape(x, "#fbbc04", [[23, 5], [19, 8], [19, 11.6], [23, 8]]); },
  book(x) { slab(x, "#a9642f", 2, 3, 20, 20, 2); slab(x, "#ffffff", 4, 5, 16, 16); slab(x, "#8a8fa3", 8, 1, 8, 5, 1.5); slab(x, "#d5d8e4", 10, 1, 4, 2); for (let i = 0; i < 3; i++) { const y = 8 + i * 4.4; shape(x, i < 2 ? "#28a05a" : "#e8364f", i < 2 ? [[5.4, y + 1.2], [6.6, y + 0.2], [7.4, y + 1.2], [9.4, y - 1], [10.4, y + 0.2], [7.4, y + 3.2]] : [[5.6, y], [6.7, y - 0.6], [8, y + 0.7], [9.3, y - 0.6], [10.4, y], [8.8, y + 1.4], [10.4, y + 3], [9.3, y + 3.6], [8, y + 2.2], [6.7, y + 3.6], [5.6, y + 3], [7.2, y + 1.4]]); slab(x, "#6d6885", 12, y + 0.6, 6, 1.4); } },
  lock(x) { x.strokeStyle = "#b9c0d4"; x.lineWidth = 3; x.beginPath(); x.arc(12, 8, 5, Math.PI, 0); x.lineTo(17, 12); x.moveTo(7, 8); x.lineTo(7, 12); x.stroke(); slab(x, "#d98e12", 3, 10.5, 18, 12.5, 2); slab(x, "#ffc928", 3, 10.5, 18, 11, 2); slab(x, "#ffe48a", 4, 11.5, 16, 1.4); disc(x, INK, 12, 15.4, 2); slab(x, INK, 11.2, 15.4, 1.8, 4.6); },
  date(x) { slab(x, "#c9ccd9", 1, 3, 22, 20, 2); slab(x, "#ffffff", 1, 3, 22, 18.8, 2); slab(x, "#ea4335", 1, 3, 22, 6.4, 2); slab(x, "#5b5f73", 5.4, 1, 2.4, 4.4); slab(x, "#5b5f73", 16.4, 1, 2.4, 4.4); x.fillStyle = INK; x.fillRect(11, 11, 3, 8); x.fillRect(9, 12, 2, 2); x.fillRect(9, 18, 7, 2); },
  ticket(x) { shape(x, "#ff9d2e", [[1, 6], [23, 6], [23, 10], [21, 12], [23, 14], [23, 18.6], [1, 18.6], [1, 14], [3, 12], [1, 10]]); slab(x, "#ffc36b", 1, 6, 22, 1.5); for (let i = 0; i < 4; i++) slab(x, "#ffffff", 16, 7.6 + i * 2.8, 1.4, 1.5); shape(x, "#ffffff", [[9, 8], [10.2, 11], [13.2, 11.2], [10.9, 13], [11.8, 16.2], [9, 14.4], [6.2, 16.2], [7.1, 13], [4.8, 11.2], [7.8, 11]]); },
  mobile(x) { slab(x, INK, 5, 0, 14, 24, 2); slab(x, "#a98bf0", 6, 1, 12, 22, 1.4); slab(x, "#8fd0dc", 7, 3, 10, 9); slab(x, "#ffffff", 7, 12, 10, 8); for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) slab(x, "#5d4c8e", 7.6 + k * 2.4, 13 + r * 2.4, 1.5, 1.5); slab(x, "#28b5a4", 9, 17.8, 6, 1.5); slab(x, "#ffffff", 10, 21, 4, 1); },
  cup(x) { x.strokeStyle = "#d98e12"; x.lineWidth = 2.4; for (const a of [5.4, 18.6]) { x.beginPath(); x.arc(a, 8, 3.6, 0, 7); x.stroke(); } shape(x, "#ffc928", [[5, 2], [19, 2], [18, 11], [14, 15], [10, 15], [6, 11]]); shape(x, "#ffe48a", [[7, 3], [10, 3], [10, 13], [8, 11]]); slab(x, "#d98e12", 10.6, 15, 2.8, 4); slab(x, "#5d4c8e", 6, 18.6, 12, 4.4, 1); slab(x, "#a98bf0", 6, 18.6, 12, 1.4); },
  medal(x) { shape(x, "#ff5c6c", [[4, 0], [9, 0], [14, 10], [9, 12]]); shape(x, "#28b5a4", [[20, 0], [15, 0], [10, 10], [15, 12]]); disc(x, "#d98e12", 12, 15.6, 7.6); disc(x, "#ffc928", 12, 15, 7); shape(x, "#fff6cf", [[12, 10.4], [13.4, 13.4], [16.6, 13.8], [14.2, 16], [14.9, 19.2], [12, 17.6], [9.1, 19.2], [9.8, 16], [7.4, 13.8], [10.6, 13.4]]); },
  keys(x) { slab(x, INK, 0, 5, 24, 15, 2); slab(x, "#5d4c8e", 1, 6, 22, 13, 1.5); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) slab(x, r === 0 && i === 2 ? "#e9f542" : "#ffffff", 2.4 + i * 3.4, 7.6 + r * 3.7, 2.4, 2.6); slab(x, "#28b5a4", 6, 15, 12, 2.6); },
  people(x) { for (const [a, k, s, h] of [[16.6, "#28b5a4", "#e0ab7c", "#4a2430"], [7.8, "#ff5c6c", "#b97848", "#2b1a22"]]) { slab(x, "#ffffff", a - 6.8, 13, 13.6, 11, 4); slab(x, k, a - 5.8, 14, 11.6, 10, 4); disc(x, h, a, 7.4, 5); disc(x, s, a, 9, 4); } },
};
export function icon(canvas) {
  const id = canvas.dataset.icon, x = canvas.getContext("2d"), n = id === "home" ? 26 : N; canvas.width = canvas.height = n;
  if (id === "home") { const i = new Image(); i.onload = () => { x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, n, n); }; i.src = "/favicon.png"; return; }
  const k = 8, [, y] = pad(N * k, N * k); y.scale(k, k); DRAW[id](y); const d = y.getImageData(0, 0, N * k, N * k).data; for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const i = ((b * k + 4) * N * k + a * k + 4) * 4; if (d[i + 3] > 127) { x.fillStyle = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; x.fillRect(a, b, 1, 1); } }
}


/* ---- Pictures for the detail pages ---- */
// The two ways to play, with the race on the screen.
export function device(canvas, id) {
  const mini = (x, a, b, w, h, t, who) => { x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); R(x, "#8fd0dc", a, b, w, h); x.drawImage(towers(120, 50, { base: "#a793bd", lit: "#ffe3a0", seed: 31, glow: 0.16 }), a - 6, b + h - 78); const s = still ? 0 : t * 60; blocks(x, a, b + h - 40, w, s, 9); road(x, a, b + h - 30, w, 30, s); put(x, who, "run", still ? 0.86 : s / 84, a + w / 2, b + h - 9); x.restore(); };
  return scene(canvas, 220, 150, (x, t) => {
    const press = still ? -1 : Math.floor(t * 6);
    if (id === "phone") {
      R(x, INK, 72, 2, 76, 146); R(x, "#5d4c8e", 73, 3, 74, 144); R(x, INK, 76, 9, 68, 128); mini(x, 77, 10, 66, 76, t, "you"); R(x, "#dcd6ec", 77, 87, 66, 49);
      R(x, "#ffffff", 80, 89, 60, 8); text(x, "GET SET", 83, 91, INK); R(x, "#e8364f", 111, 90, 1, 6);
      [10, 9, 7].forEach((n, r) => { for (let i = 0; i < n; i++) { const on = (press * 7) % 26 === r * 10 + i; R(x, "#a99fc4", 110 - n * 3 + i * 6, 100 + r * 9, 5, 7); R(x, on ? YELLOW : "#ffffff", 110 - n * 3 + i * 6, 100 + r * 9, 5, 6); } }); R(x, "#28b5a4", 94, 127, 32, 6); R(x, "#a98bf0", 101, 140, 18, 2);
      hand(x, still ? 60 : 60 + (press % 2) * 3, 112 - (press % 2) * 2); x.save(); x.translate(220, 0); x.scale(-1, 1); hand(x, still ? 60 : 63 - (press % 2) * 3, 110 + (press % 2) * 2); x.restore();
    } else {
      R(x, INK, 44, 2, 132, 88); R(x, "#5d4c8e", 45, 3, 130, 86); R(x, INK, 48, 6, 124, 78); mini(x, 49, 7, 122, 76, t, "walk"); R(x, INK, 100, 90, 20, 7); R(x, "#4d3d7d", 101, 90, 18, 6); R(x, INK, 86, 96, 48, 4);
      R(x, INK, 28, 103, 164, 45); R(x, "#5d4c8e", 29, 104, 162, 43); R(x, "#7a66b3", 29, 104, 162, 1); for (let r = 0; r < 3; r++) for (let i = 0; i < 15; i++) { const on = (press * 11) % 45 === r * 15 + i; R(x, "#a99fc4", 33 + i * 10 + r * 1, 107 + r * 10, 9, 8); R(x, on ? YELLOW : i === 0 || i === 14 ? "#c9b3ff" : "#ffffff", 33 + i * 10 + r * 1, 107 + r * 10 + (on ? 1 : 0), 9, 7); } R(x, "#28b5a4", 72, 137, 76, 7);
      hand(x, 58, 120 - (press % 2) * 2); x.save(); x.translate(220, 0); x.scale(-1, 1); hand(x, 58, 118 + (press % 2) * 2); x.restore();
    }
  });
}
// One prize on its own stand.
export const still3 = (canvas, id) => scene(canvas, 230, 170, (x, t) => {
  const p = id === "earphones" ? earphones() : id === "keychain" ? clicker(still ? -1 : Math.floor(t * 3) % 6) : keyboard(still ? -1 : [30, 41, 52, 47, 58, 33][Math.floor(t * 5) % 6]), k = { keyboard: "#e23f58", earphones: "#7a5bd6", keychain: "#159081" }[id], n = { keyboard: "1", earphones: "2", keychain: "3" }[id], l = Math.round((230 - p.width) / 2);
  R(x, INK, 4, 140, 222, 30); R(x, k, 6, 142, 218, 28); R(x, mix(k, "#ffffff", 0.45), 6, 142, 218, 3); text(x, n, 109, 149, "#ffffff", 3); x.fillStyle = "rgba(36,26,61,.4)"; x.fillRect(l + 10, 139, p.width - 20, 3); x.drawImage(p, l, 141 - p.height + (id === "keychain" ? 7 : 2));
});
// The things everyone or the winners get, and the steps to a prize.
export const spot = (canvas, id) => scene(canvas, 120, 90, (x, t) => {
  if (id === "certificate") { R(x, INK, 9, 11, 102, 68); R(x, "#ffc928", 10, 12, 100, 66); R(x, "#fffaf0", 14, 16, 92, 58); text(x, "CERTIFICATE", 34, 23, INK); R(x, "#28b5a4", 34, 34, 52, 5); for (const [a, w] of [[28, 64], [38, 44]]) R(x, "#cbc5e2", a, a === 28 ? 45 : 51, w, 2); R(x, "#ff5c6c", 86, 58, 4, 14); R(x, "#e23f58", 92, 58, 4, 14); R(x, INK, 83, 48, 16, 14); R(x, "#ffc928", 84, 49, 14, 12); text(x, "27", 87, 52, INK); R(x, INK, 26, 64, 30, 1); }
  if (id === "card") { R(x, INK, 24, 5, 72, 80); R(x, "#8fd0dc", 25, 6, 70, 78); x.save(); x.beginPath(); x.rect(25, 6, 70, 78); x.clip(); road(x, 25, 58, 70, 26, 0); put(x, "you", "cheer", still ? 0.2 : t, 44, 82); x.restore(); R(x, INK, 60, 14, 31, 25); R(x, YELLOW, 61, 15, 29, 23); text(x, "52", 65, 18, INK, 3); R(x, INK, 60, 44, 31, 9); R(x, "#ffffff", 61, 45, 29, 7); text(x, "WPM", 69, 46, INK); }
  if (id === "video") { R(x, INK, 12, 10, 96, 62); R(x, "#5d4c8e", 13, 11, 94, 60); R(x, "#8fd0dc", 16, 14, 88, 50); R(x, "#a5d9dd", 16, 14, 43, 50); R(x, INK, 59, 14, 1, 50); x.save(); x.beginPath(); x.rect(16, 14, 88, 50); x.clip(); seated(x, 0, Math.floor(t) % 4 === 1 ? 1 : 0, 38, 41); seated(x, 14, Math.floor(t) % 4 === 3 ? 1 : 0, 82, 41); x.restore(); R(x, "#e8364f", 19, 17, 3, 3); R(x, INK, 40, 73, 40, 8); R(x, "#ffffff", 42, 75, 36, 4); }
  if (id === "box") { R(x, INK, 24, 32, 72, 50); R(x, "#c98a4b", 25, 33, 70, 48); R(x, "#e0a868", 25, 33, 70, 12); R(x, "#fff3c4", 54, 33, 12, 48); R(x, INK, 54, 45, 12, 1); const b = still ? 0 : Math.round(Math.abs(Math.sin(t * 3)) * 4); R(x, INK, 48, 8 + b, 24, 19); R(x, "#ffc928", 49, 9 + b, 22, 17); text(x, "1", 57, 12 + b, INK, 2); }
  if (id === "cash") { R(x, INK, 4, 34, 46, 40); R(x, "#c98a4b", 5, 35, 44, 38); R(x, "#e0a868", 5, 35, 44, 8); R(x, "#fff3c4", 23, 35, 8, 38); text(x, "OR", 54, 50, INK, 1); const b = still ? 0 : Math.round(Math.sin(t * 3) * 2);
    for (const [a, y] of [[72, 26 + b], [68, 36 - b]]) { R(x, INK, a, y, 46, 30); R(x, "#28b5a4", a + 1, y + 1, 44, 28); R(x, "#bfe3dc", a + 3, y + 3, 40, 24); R(x, "#28b5a4", a + 5, y + 5, 36, 20); }
    ["11111", "00010", "11111", "00010", "11100", "01000", "00100", "00010"].forEach((r, j) => [...r].forEach((v, i) => v === "1" && R(x, "#ffffff", 86 + i * 2, 43 - b + j * 2, 2, 2))); }
  if (id === "ages") { [[4, 24], [0, 60], [9, 96]].forEach(([n, a], i) => seated(x, n, still ? 0 : 4 + Math.round(1.5 + 1.5 * Math.sin(t * 5 + i)), a, 45)); R(x, INK, 0, 71, 120, 19); R(x, "#ff5c6c", 0, 72, 120, 17); text(x, "13+", 47, 75, "#ffffff", 2); }
  if (id === "one") { seated(x, 14, 9, 60, 32); card(x, 41, 42, 38, 28, YELLOW, skinOf(14)); text(x, "1", 57, 48, INK, 3); }
  if (id === "tie") { x.save(); put(x, "bell", "run", still ? 0.2 : t, 38, 84); put(x, "you", "run", still ? 0.86 : t, 78, 84); x.restore(); R(x, INK, 100, 4, 4, 82); for (let i = 0; i < 20; i++) R(x, i % 2 ? "#ffffff" : INK, 101, 5 + i * 4, 2, 4); }
});
// The final's points as a road: 100 is the middle speed, 200 beats nine people in ten.
export function course(canvas, points) {
  const place = stadium("night", { seat: (b, t) => cheer(b, t, 0.5), boards: false }); let at = null;
  return stage(canvas, (x, w, h, dt, t) => {
    place(x, w, h, t); const X = (p) => 26 + (Math.min(p, 240) / 240) * (w - 56), goal = X(points()), was = at ?? goal; at = still || at === null ? goal : at + (goal - at) * Math.min(1, dt * 7);
    for (const p of [0, 100, 200]) { const a = Math.round(X(p)), s = String(p), n = textWidth(s) * 2 + 8; for (let i = 0; i < 8; i++) R(x, i % 2 ? "#ffffff" : INK, a - 1, h - 36 + i * 4, 3, 4); R(x, INK, a - Math.round(n / 2) - 1, h - 53, n + 2, 18); R(x, p ? YELLOW : "#ffffff", a - Math.round(n / 2), h - 52, n, 16); text(x, s, a - Math.round(n / 2) + 4, h - 49, INK, 2); }
    const move = Math.abs(goal - at) > 1.5; put(x, "you", move ? "run" : points() >= 200 ? "cheer" : "wait", move ? t * 1.6 : t * 0.7, at, h - 8, move && goal < was);
  }, { fps: 40 });
}
