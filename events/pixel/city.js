// Places: skies, towers, trees, road blocks, lamps, fireworks.
import { INK, mix, random, sheet, solid, text } from "./px.js";
const R = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
export const rect = R;
/** Bands of colour that weave into each other, like an old game's sky. */
export function sky(w, h, colors) {
  const [c, x] = sheet(w, h), n = colors.length - 1, B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  for (let y = 0; y < h; y++) { const f = (y / h) * n, k = Math.min(n - 1, Math.floor(f)), t = f - k, step = Math.floor(t * 4) / 4, more = (t * 4 - Math.floor(t * 4)) * 16; const a = mix(colors[k], colors[k + 1], step), b = mix(colors[k], colors[k + 1], Math.min(1, step + 0.25)); R(x, a, 0, y, w, 1); x.fillStyle = b; for (let i = 0; i < w; i++) if (B[y % 4][i % 4] < more) x.fillRect(i, y, 1, 1); }
  return c;
}
export function towers(wide, tall, { base, lit, seed = 5, low = 0.3, high = 0.95, glow = 0.2 }) {
  const [c, x] = sheet(wide, tall), r = random(seed);
  for (let left = -4; left < wide;) {
    const w = 12 + Math.floor(r() * 20), h = Math.floor(tall * (low + r() * (high - low))), top = tall - h, k = mix(base, "#ffffff", r() * 0.12), kind = r();
    R(x, k, left, top, w, h); R(x, mix(k, "#ffffff", 0.22), left, top, 2, h); R(x, mix(k, INK, 0.16), left + w - 3, top, 3, h);
    if (kind < 0.25) { R(x, k, left + w / 2 - 1, top - 9, 1, 9); R(x, k, left + 3, top - 3, w - 6, 3); } else if (kind < 0.5) { R(x, mix(k, INK, 0.12), left + 3, top - 5, 6, 5); R(x, mix(k, INK, 0.2), left + 2, top - 6, 8, 1); } else if (kind < 0.65) for (let i = 0; i < w / 2; i++) R(x, k, left + i, top - i / 2, w - i * 2, 1);
    for (let y = top + 4; y < tall - 3; y += 5) for (let i = left + 4; i < left + w - 4; i += 4) R(x, r() < glow ? lit : mix(k, INK, 0.13), i, y, 2, 3);
    left += w + (r() < 0.3 ? 3 : 0);
  }
  return c;
}
const leaf = new Map();
export function tree(kind = 0, night = 0) {
  const key = kind + "/" + night; if (leaf.has(key)) return leaf.get(key);
  const r = random(17 + kind * 9), parts = [], g = mix(["#2f8a5b", "#4a9b4f", "#1f7a63"][kind % 3], "#241a4d", night), add = (a, b, q, w, k) => parts.push({ a, b, ra: q, rb: w, color: k });
  if (kind === 3) { const t = [22, 14]; add([24, 60], [21, 30], 2, 1.7, mix("#a3714f", "#241a4d", night)); add([21, 30], t, 1.7, 1.4, mix("#a3714f", "#241a4d", night)); for (const [dx, dy] of [[-15, 5], [-13, -4], [-5, -9], [6, -9], [14, -3], [16, 6], [2, 8]]) { add(t, [t[0] + dx * 0.6, t[1] + dy - 2], 2, 2.2, g); add([t[0] + dx * 0.6, t[1] + dy - 2], [t[0] + dx, t[1] + dy + 4], 2.2, 0.8, g); } }
  else { add([24, 60], [24, 34], 3, 2.2, mix("#8a5a44", "#241a4d", night)); add([24, 42], [14, 30], 1.6, 1, mix("#8a5a44", "#241a4d", night)); for (let i = 0; i < 15; i++) { const a = r() * 6.3, d = r() * 13, q = [24 + Math.cos(a) * d * 1.2, 21 + Math.sin(a) * d * 0.8], s = 5 + r() * 4; add(q, q, s, s, r() < 0.3 ? mix(g, "#e9f542", 0.2) : g); } }
  const c = solid(48, 62, parts)[0]; leaf.set(key, c); return c;
}
/** The yellow and black blocks that line every Indian road race. */
export function blocks(x, left, top, w, shift, h = 12) { R(x, INK, left, top, w, h + 1); const s = ((shift % 24) + 24) % 24; for (let i = -1; i * 24 - s < w; i++) { const a = left + i * 24 - s; for (const [q, k] of [[0, "#ffc928"], [12, "#38304f"]]) { const p = Math.max(left, a + q), e = Math.min(left + w, a + q + 11); if (e <= p) continue; R(x, k, p, top + 1, e - p, h - 1); R(x, mix(k, "#ffffff", 0.45), p, top + 1, e - p, 2); R(x, mix(k, "#4b2466", 0.35), p, top + h - 3, e - p, 3); } } }
export function kerb(x, left, top, w, shift) { const s = ((shift % 20) + 20) % 20; for (let i = -1; i * 10 - s < w; i++) { const k = i % 2 ? "#ffffff" : "#38304f", a = Math.max(left, left + i * 10 - s), e = Math.min(left + w, left + i * 10 - s + 10); if (e > a) { R(x, k, a, top, e - a, 3); R(x, mix(k, "#4b2466", 0.4), a, top + 3, e - a, 1); } } }
export function road(x, left, top, w, h, shift, { ground = "#6d6885", paint = "#f4f1ff" } = {}) {
  R(x, ground, left, top, w, h); R(x, mix(ground, INK, 0.25), left, top, w, 2);
  for (let i = 0; i < (w * h) / 120; i++) { const wide = w + 30, a = (((i * 61.7 - shift) % wide) + wide) % wide; R(x, i % 3 ? mix(ground, "#ffffff", 0.12) : mix(ground, INK, 0.16), left + a, top + 3 + ((i * 37) % (h - 4)), 1 + (i % 3), 1); }
  if (paint) for (let i = -1; i * 48 - (((shift % 48) + 48) % 48) < w; i++) R(x, paint, left + i * 48 - (((shift % 48) + 48) % 48), top + h * 0.56, 22, 2);
}
export function pennant(x, a, b, color, t) { R(x, INK, a, b, 1, 26); for (let i = 0; i < 12; i++) { const y = b + 1 + i, wave = Math.sin(t * 5 + i * 0.5) * 1.2; R(x, i % 6 === 5 ? mix(color, INK, 0.25) : color, a + 1, y, Math.max(1, 11 - i * 0.75 + wave), 1); } }
export function lamp(x, a, b, on) { R(x, "#38304f", a, b, 2, 50); R(x, "#5b5378", a, b, 1, 50); R(x, "#38304f", a - 9, b, 11, 2); R(x, on ? "#ffe9a0" : "#d8d4e2", a - 10, b + 2, 5, 2); if (on) for (let i = 0; i < 34; i += 2) { x.globalAlpha = 0.12 * (1 - i / 34); R(x, "#ffe9a0", a - 8 - i / 3, b + 4 + i, 2 + (i * 2) / 3, 2); } x.globalAlpha = 1; }
export function floodlight(x, a, b, on, tall = 60) { R(x, "#5b5378", a, b, 2, tall); for (let y = b + 14; y < b + tall; y += 7) { R(x, "#38304f", a - 1, y, 4, 1); } R(x, INK, a - 9, b - 9, 20, 12); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) R(x, on ? "#fff8d6" : "#cfc9e6", a - 8 + i * 5, b - 8 + j * 5, 3, 4); }
/** Little squares that fly out and fall. */
export function sparks() {
  const all = [], C = ["#ff5c6c", "#e9f542", "#28b5a4", "#ffffff", "#ffc928", "#a98bf0"];
  return { all, burst(a, b, n = 40, push = 90, color) { for (let i = 0; i < n; i++) { const q = Math.random() * 6.3, s = push * (0.3 + Math.random() * 0.7); all.push({ a, b, u: Math.cos(q) * s, v: Math.sin(q) * s - push * 0.35, life: 0.9 + Math.random() * 0.9, k: color || C[i % 6], drag: 1.6, g: 70 }); } }, dust(a, b) { for (let i = 0; i < 2; i++) all.push({ a, b, u: -12 - Math.random() * 16, v: -7 - Math.random() * 9, life: 0.3 + Math.random() * 0.15, k: "#c9c3dc", drag: 3, g: 24 }); }, step(dt) { for (let i = all.length; i--;) { const p = all[i]; p.life -= dt; if (p.life <= 0) { all.splice(i, 1); continue; } p.u -= p.u * p.drag * dt; p.v += (p.g - p.v * p.drag * 0.7) * dt; p.a += p.u * dt; p.b += p.v * dt; } }, draw(x, cam = 0) { for (const p of all) { x.fillStyle = p.k; x.fillRect(Math.round(p.a - cam), Math.round(p.b), p.life > 0.3 ? 2 : 1, p.life > 0.3 ? 2 : 1); } } };
}
export function seaLink(x, left, base, k) { R(x, k, left, base, 220, 3); for (const p of [60, 150]) { for (let i = 0; i < 46; i++) R(x, k, left + p - i / 9, base - 46 + i, 2, 1); for (let i = 0; i < 46; i++) R(x, k, left + p + 1 + i / 9, base - 46 + i, 2, 1); x.globalAlpha = 0.55; for (let i = 6; i < 42; i += 6) for (let q = 0; q < i; q++) { R(x, k, left + p - q, base - i + q, 1, 1); R(x, k, left + p + 2 + q, base - i + q, 1, 1); } x.globalAlpha = 1; } for (let i = 8; i < 220; i += 18) R(x, k, left + i, base, 2, 12); }
export function sign(x, s, left, top, ground, color, pad = 3) { let w = 0; for (const c of s) w += c === " " ? 3 : 5; R(x, INK, left - 1, top - 1, w + pad * 2 + 1, 13); R(x, ground, left, top, w + pad * 2 - 1, 11); R(x, mix(ground, "#ffffff", 0.35), left, top, w + pad * 2 - 1, 1); text(x, s, left + pad, top + 3, color); return w + pad * 2; }
