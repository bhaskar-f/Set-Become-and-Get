// The drawing tools: every person, letter and object on the page is made here, pixel by pixel.
export const INK = "#241a3d";
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
// Light is warm and shadow is violet, as on a hazy morning.
const cache = new Map();
export const tones = (h) => { if (!cache.has(h)) cache.set(h, [mix(h, "#fff3c4", 0.42), h, mix(h, "#4b2466", 0.36), mix(h, "#241a3d", 0.62)]); return cache.get(h); };
export const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
export const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---- Letters, for the crowd's cards, the boards and the keys ---- */
const F = { A: "0110 1001 1111 1001 1001", B: "1110 1001 1110 1001 1110", C: "0111 1000 1000 1000 0111", D: "1110 1001 1001 1001 1110", E: "1111 1000 1110 1000 1111", F: "1111 1000 1110 1000 1000", G: "0111 1000 1011 1001 0111", H: "1001 1001 1111 1001 1001", I: "111 010 010 010 111", J: "0011 0001 0001 1001 0110", K: "1001 1010 1100 1010 1001", L: "1000 1000 1000 1000 1111", M: "10001 11011 10101 10001 10001", N: "1001 1101 1011 1001 1001", O: "0110 1001 1001 1001 0110", P: "1110 1001 1110 1000 1000", Q: "0110 1001 1001 1010 0101", R: "1110 1001 1110 1010 1001", S: "0111 1000 0110 0001 1110", T: "111 010 010 010 010", U: "1001 1001 1001 1001 0110", V: "10001 10001 01010 01010 00100", W: "10001 10001 10101 11011 10001", X: "1001 1001 0110 1001 1001", Y: "101 101 010 010 010", Z: "1111 0001 0110 1000 1111", 0: "0110 1001 1001 1001 0110", 1: "010 110 010 010 111", 2: "1110 0001 0110 1000 1111", 3: "1110 0001 0110 0001 1110", 4: "1001 1001 1111 0001 0001", 5: "1111 1000 1110 0001 1110", 6: "0110 1000 1110 1001 0110", 7: "1111 0001 0010 0100 0100", 8: "0110 1001 0110 1001 0110", 9: "0110 1001 0111 0001 0110", "!": "1 1 1 0 1", ":": "0 1 0 1 0", ".": "0 0 0 0 1", ",": "00 00 00 01 10", "-": "000 000 111 000 000", "=": "000 111 000 111 000", "+": "000 010 111 010 000", "/": "001 001 010 100 100", "?": "1110 0001 0110 0000 0100", "%": "1001 0001 0110 1000 1001", "'": "1 1 0 0 0", ";": "01 00 01 01 10", "[": "11 10 10 10 11", "]": "11 01 01 01 11" };
const G = Object.fromEntries(Object.entries(F).map(([k, v]) => [k, v.split(" ")]));
export const textWidth = (s) => [...s].reduce((n, c) => n + (c === " " ? 3 : (G[c]?.[0].length ?? 0) + 1), -1);
export function dots(s) { const out = []; let left = 0; for (const c of s) { if (c === " ") { left += 3; continue; } const g = G[c]; if (!g) continue; g.forEach((row, y) => [...row].forEach((on, x) => { if (on === "1") out.push([left + x, y]); })); left += g[0].length + 1; } return out; }
export const text = (x, s, left, top, color, k = 1) => { x.fillStyle = color; for (const [a, b] of dots(s)) x.fillRect(left + a * k, top + b * k, k, k); };

/* ---- Solid shapes: rounded limbs with light, shade and a coloured outline ---- */
export function solid(w, h, parts, outline = true) {
  const [c, x] = sheet(w, h), img = x.createImageData(w, h), own = new Int16Array(w * h).fill(-1), put = (i, color) => img.data.set([...rgb(color), 255], i * 4);
  const each = (p, grow, run) => {
    const { a, b, ra, rb } = p, dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy || 1, r = Math.max(ra, rb) + grow + 1;
    for (let py = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)); py < Math.min(h, Math.max(a[1], b[1]) + r); py++) for (let px = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)); px < Math.min(w, Math.max(a[0], b[0]) + r); px++) {
      const qx = px + 0.5 - a[0], qy = py + 0.5 - a[1], t = Math.max(0, Math.min(1, (qx * dx + qy * dy) / len)), nx = qx - dx * t, ny = qy - dy * t, size = ra + (rb - ra) * t + grow;
      if (nx * nx + ny * ny <= size * size) run(py * w + px, (nx * -0.5 + ny * -0.86) / size, px, py);
    }
  };
  parts.forEach((p, n) => {
    const t = tones(p.color);
    if (p.edge) each(p, 0.9, (i) => { if (own[i] >= 0 && !(p.group && parts[own[i]].group === p.group)) put(i, tones(parts[own[i]].color)[p.dim ? 3 : 2]); }); // a soft line where a limb crosses the body
    each(p, 0, (i, light, px, py) => {
      let k = light > (p.lit ?? 0.46) ? 0 : light < (p.lit ? -0.62 : -0.3) ? 2 : 1;
      if (light > 0.34 && light <= 0.46 && (px + py) % 2) k = 0; // a little weave between tones
      if (p.dim) k = Math.min(3, k + 1);
      if (p.flat) k = p.dim ? 2 : 1;
      own[i] = n; put(i, t[k]);
    });
  });
  if (outline) { const full = own.slice(); for (let i = 0; i < w * h; i++) { if (full[i] >= 0) continue; const near = [i % w ? full[i - 1] : -1, (i + 1) % w ? full[i + 1] : -1, full[i - w] ?? -1, full[i + w] ?? -1].find((v) => v >= 0); if (near !== undefined) put(i, mix(tones(parts[near].color)[3], INK, 0.55)); } }
  x.putImageData(img, 0, 0); return [c, x];
}

/* ---- Runners, seen from the side ---- */
// Joint angles through one stride, checked against Muybridge's 1887 photographs of a running man.
const curve = (keys) => (p) => {
  p = ((p % 1) + 1) % 1; const n = keys.length, k = keys.findIndex(([at], i) => p >= at && p < (keys[i + 1]?.[0] ?? 1));
  const get = (i) => [keys[((i % n) + n) % n][0] + Math.floor(i / n), keys[((i % n) + n) % n][1]], [a, b, c, d] = [get(k - 1), get(k), get(k + 1), get(k + 2)], w = c[0] - b[0], t = (p - b[0]) / w;
  const m0 = ((c[1] - a[1]) / (c[0] - a[0])) * w, m1 = ((d[1] - b[1]) / (d[0] - b[0])) * w;
  return (2 * t ** 3 - 3 * t ** 2 + 1) * b[1] + (t ** 3 - 2 * t ** 2 + t) * m0 + (3 * t ** 2 - 2 * t ** 3) * c[1] + (t ** 3 - t ** 2) * m1;
};
const HIP = curve([[0, 36], [0.12, 22], [0.24, -6], [0.36, -30], [0.48, -20], [0.62, 22], [0.76, 58], [0.9, 50]]);
const KNEE = curve([[0, 16], [0.12, 38], [0.24, 34], [0.36, 12], [0.48, 58], [0.62, 114], [0.76, 90], [0.9, 28]]);
const FOOT = curve([[0, 6], [0.12, 14], [0.24, 14], [0.36, -34], [0.48, -38], [0.62, -14], [0.76, 4], [0.9, 8]]);
const LAND = 0.35;
export const PW = 80, PH = 80, FEET = 74, CX = 38, FRAMES = 20;
const to = ([x, y], deg, l) => { const a = (deg * Math.PI) / 180; return [x + Math.sin(a) * l, y + Math.cos(a) * l]; };
const limb = (hip, [h, k, f]) => { const knee = to(hip, h, 13), ankle = to(knee, h - k, 13); return { hip, knee, ankle, toe: to(ankle, h - k + 90 + f, 5.6), heel: to(ankle, h - k - 90 + f, 1.4) }; };
const lowest = (l) => Math.max(l.ankle[1] + 2, l.toe[1] + 1.7);
const angles = (p, g) => [HIP(p) * g, KNEE(p) * (0.72 + 0.28 * g), FOOT(p)];
function rise(p, g) { p = (((p * 2) % 1) + 1) % 1 / 2; if (p < LAND) return lowest(limb([0, 0], angles(p, g))); const t = (p - LAND) / (0.5 - LAND), a = lowest(limb([0, 0], angles(LAND - 0.001, g))), b = lowest(limb([0, 0], angles(0, g))); return a + (b - a) * t + 4 * t * (1 - t) * 3.4 * g; }
function pose(kind, p, kit) {
  const g = kit.stride ?? 1, wave = Math.sin(2 * Math.PI * p);
  if (kind === "run") {
    const lean = (kit.lean ?? 9) + 2 * Math.cos(4 * Math.PI * p), swing = (q) => 8 - 54 * g * Math.cos(2 * Math.PI * (q - 0.04)), arm = (q) => { const a = swing(q); return [a, 92 + a * 0.4]; };
    return { hip: [CX, FEET - rise(p, g)], lean, near: angles(p, g), far: angles(p + 0.5, g), nearArm: arm(p), farArm: arm(p + 0.5), bounce: Math.sin(4 * Math.PI * p - 0.9), twist: Math.cos(2 * Math.PI * p) };
  }
  if (kind === "cheer") { const b = 12 + 11 * wave, up = Math.max(0, wave) * 3; return { hip: [CX, FEET - up - lowest(limb([0, 0], [b / 2, b, b / 2]))], lean: -4, near: [b / 2 + 5, b, b / 2], far: [b / 2 - 8, b, b / 2 + 4], nearArm: [128 + wave * 10, 24], farArm: [-130 - wave * 10, -24], bounce: wave, twist: 0, open: true }; }
  if (kind === "walk") { const s = (q) => 24 * Math.sin(2 * Math.PI * q), k = (q) => 8 + 34 * Math.max(0, Math.sin(2 * Math.PI * q + 1.2)), a = [s(p), k(p), 4], b = [s(p + 0.5), k(p + 0.5), 4]; return { hip: [CX, FEET - Math.max(lowest(limb([0, 0], a)), lowest(limb([0, 0], b)))], lean: 2, near: a, far: b, nearArm: [-s(p) * 0.9, 16], farArm: [s(p) * 0.9, 16], bounce: wave * 0.5, twist: 0 }; }
  if (kind === "stretch") return { hip: [CX, FEET - lowest(limb([0, 0], [2, 4, 0]))], lean: 1 + wave, near: [-4, 122 + wave * 4, -20], far: [2, 4, 0], nearArm: [-24, -8], farArm: [58, 16 + wave * 8], bounce: wave, twist: 0 };
  return { hip: [CX, FEET - 25.4 + wave * 0.6], lean: 17 + wave * 1.4, near: [36, 48, 10], far: [-16, 26, 2], nearArm: [-40, 74], farArm: [12, 104], bounce: wave, twist: 0 };
}
export function person(kit, kind, p, Z = 1) {
  const o = pose(kind, p, kit), up = (from, deg, d) => { const a = (deg * Math.PI) / 180; return [from[0] + Math.sin(a) * d, from[1] - Math.cos(a) * d]; }, at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const neck = up(o.hip, o.lean, 16.6), head = up(neck, o.lean * 0.45, 8.4), hx = head[0], hy = head[1], parts = [], add = (a, b, ra, rb, color, more = {}) => parts.push({ a, b, ra, rb, color, ...more });
  const leg = (set, dim) => {
    const l = limb(o.hip, set), m = { dim, edge: !dim };
    if (kit.tights) { add(l.knee, at(l.knee, l.ankle, 0.86), 2.6, 1.7, kit.tights, m); add(l.hip, l.knee, 4.1, 2.8, kit.tights, m); }
    else { add(l.knee, l.ankle, 2.7, 1.6, kit.skin, m); add(at(l.hip, l.knee, 0.45), l.knee, 3.5, 2.7, kit.skin, m); }
    add(at(l.knee, l.ankle, kit.socks ? 0.42 : 0.8), l.ankle, kit.socks ? 2.5 : 1.9, 1.9, kit.socks || "#ffffff", { dim });
    if (!kit.tights || kit.shorts) { const hem = at(l.hip, l.knee, 0.66), out = to(hem, set[0] - 90, 0.6); add(l.hip, out, 4.6, 4.5, kit.shorts || kit.tights, m); }
    add(l.heel, l.toe, 2.3, 1.9, kit.shoe, { dim }); add([l.heel[0], l.heel[1] + 1.8], [l.toe[0], l.toe[1] + 1.5], 0.7, 0.7, "#ffffff", { dim, flat: true });
  };
  const arm = ([s, e], dim, push) => {
    const from = up(o.hip, o.lean, 14.4), root = [from[0] + push, from[1]], elbow = to(root, s, 9), hand = to(elbow, s + e, 8), m = { dim, edge: !dim }, sleeve = kit.sleeve === "long" ? kit.top : kit.skin;
    add(elbow, hand, 2, 1.5, sleeve, m); add(root, elbow, 2.6, 2.1, sleeve, m); if (kit.sleeve === "tee") add(root, at(root, elbow, 0.6), 3.1, 2.9, kit.top, m);
    if (kit.band && !dim) add(at(elbow, hand, 0.72), at(elbow, hand, 0.8), 2.1, 2.1, kit.band, { flat: true }); add(hand, to(hand, s + e, 0.6), 1.9, 1.8, kit.skin, { dim });
  };
  const b = o.bounce, S = kit.hair;
  arm(o.farArm, true, 0.8 * o.twist); leg(o.far, true);
  if (kit.style === "tail") { const r = [hx - 5.4, hy - 2.2]; add(r, [r[0] - 5, r[1] + 1 - b * 2], 2.4, 2.2, S); add([r[0] - 5, r[1] + 1 - b * 2], [r[0] - 9, r[1] + 4 - b * 3.4], 2.1, 0.9, S); }
  if (kit.style === "braid") { let r = [hx - 4.6, hy + 2.4]; for (let i = 1; i < 6; i++) { const n = [r[0] - 1.5 - i * 0.24, r[1] + 2.5 - b * i * 0.34]; add(r, n, 2 - i * 0.16, 1.9 - i * 0.16, S); r = n; } add(r, r, 1.3, 1.3, kit.cap || "#ff5c6c"); }
  if (kit.style === "hijab") { add([hx - 3, hy + 2], [neck[0] - 3.4, neck[1] + 4.6 - b * 0.6], 4, 3, kit.cap); }
  add(up(o.hip, o.lean, 15.4), up(neck, o.lean, 2.2), 2.3, 2.1, kit.style === "hijab" ? kit.cap : kit.skin, { dim: kit.style !== "hijab" });
  add(up(o.hip, o.lean, 12.6), up(o.hip, o.lean, 2), 5.4, 4.2, kit.top); const hem = up(o.hip, o.lean, 0.4); add(hem, [hem[0] - 2.4 - Math.abs(o.twist), hem[1] + 0.8 + b * 0.4], 4.4, 2.6, kit.top); add(o.hip, up(o.hip, o.lean, 0.6), 4.5, 4.5, kit.shorts || kit.tights);
  // Head: jaw, nose, ear, then hair.
  add([hx + 0.2, hy - 1.6], [hx + 0.6, hy - 1], 5.5, 5.4, kit.skin); add([hx + 0.8, hy + 1.6], [hx + 2, hy + 2.4], 4, 3, kit.skin); add([hx + 5.6, hy + 0.2], [hx + 5.9, hy + 0.8], 1, 1, kit.skin); 
  if (kit.beard) { add([hx - 0.6, hy + 3.4], [hx + 3, hy + 4.2], 2.4, 2, kit.beard); add([hx + 3.6, hy + 2], [hx + 5, hy + 2.2], 0.8, 0.7, kit.beard); }
  const cap = (color, low = 0) => { add([hx - 1.4, hy - 3 + low], [hx + 2, hy - 4 + low], 5, 3.8, color); };
  if (kit.style === "hijab") { cap(kit.cap); add([hx - 3.2, hy - 1], [hx - 1.6, hy + 4.4], 3.6, 3, kit.cap); }
  else if (kit.style === "turban") { add([hx - 2.6, hy - 2.6], [hx + 2.8, hy - 4.4], 4.6, 3.4, kit.cap); add([hx - 1, hy - 6], [hx + 1.4, hy - 6.4], 4, 3.2, kit.cap); add([hx - 4, hy - 1.4], [hx + 4.4, hy - 4.2], 0.9, 0.8, mix(kit.cap, INK, 0.3), { flat: true }); }
  else if (kit.style === "cap") { add([hx - 3.8, hy + 0.2], [hx - 3.6, hy + 1.8], 2.2, 1.6, S); cap(kit.cap, -0.4); add([hx + 3, hy - 3], [hx + 9.4, hy - 2.2], 1.3, 0.9, kit.cap); }
  else if (kit.style === "curly") for (const [q, r, s] of [[-3.6, -0.6, 3.6], [-2.6, -4.2, 3.6], [0.6, -5.8, 3.4], [3.6, -4.8, 2.7], [-4, 2.2, 2.4]]) add([hx + q, hy + r - b * 0.35], [hx + q, hy + r - b * 0.35], s, s, S);
  else if (kit.style === "bald") { add([hx - 4, hy + 0.6], [hx - 3.8, hy + 2.4], 1.7, 1.5, S); }
  else { add([hx - 3.6, hy - 0.4], [hx - 3.4, hy + 1.6], 2.6, 1.9, S); cap(S); if (kit.style === "short") add([hx + 1.4, hy - 6.4], [hx + 4.4, hy - 6 - b * 0.4], 2, 1.3, S); if (kit.style === "bun") add([hx - 5.4, hy - 5.4 - b * 0.4], [hx - 5.4, hy - 5.4 - b * 0.4], 2.9, 2.9, S); if (kit.style === "tail") add([hx - 5.2, hy - 2.4], [hx - 5.2, hy - 1.6], 1, 1, kit.cap || "#ff5c6c", { flat: true }); }
  if (kit.headband) add([hx - 4.6, hy - 1.8], [hx + 4.8, hy - 2.8], 0.9, 0.9, kit.headband, { flat: true });
  leg(o.near, false); arm(o.nearArm, false, -0.8 * o.twist);
  const [c, x] = solid(PW * Z, PH * Z, Z === 1 ? parts : parts.map((q) => ({ ...q, a: [q.a[0] * Z, q.a[1] * Z], b: [q.b[0] * Z, q.b[1] * Z], ra: q.ra * Z, rb: q.rb * Z }))), dot = (dx, dy, w, h, color) => { x.fillStyle = color; x.fillRect(Math.round((hx + dx) * Z), Math.round((hy + dy) * Z), Math.round(w * Z), Math.round(h * Z)); };
  if (!["turban", "hijab"].includes(kit.style)) dot(-1.8, 0, 2, 2, tones(kit.skin)[2]);
  if (Z === 1) { dot(2.6, -1, 1, 2, INK); dot(3.6, -1, 1, 1, "#ffffff"); } else { dot(2, -1, 2.5, 1.5, "#fffaf0"); dot(3, -1, 1, 1.5, INK); dot(3, -1, 0.5, 0.5, "#ffffff"); dot(1.8, -1.5, 3, 0.5, INK); dot(4.8, 1.4, 1, 0.5, tones(kit.skin)[2]); } dot(2.2, -2.8, 3, 1, mix(S || INK, INK, 0.4)); if (kit.glasses) { dot(1.6, -1.6, 4, 1, INK); dot(1.6, 1, 4, 1, INK); dot(5, -1, 1, 2, INK); dot(-1, -1, 3, 1, INK); }
  if (o.open) { dot(3, 2.6, 2, 2, "#7a1f3d"); dot(3, 2.6, 2, 1, "#ffffff"); } else dot(3, 3, 2, 1, mix(kit.skin, "#7a1f3d", 0.7));
  if (kit.bib && kind !== "cheer") { const m = up(o.hip, o.lean, 8.4), bx = Math.round(m[0] + 0.6), by = Math.round(m[1] - 2.4); if (Z === 1) for (let q = 0; q < 6; q++) for (let r = 0; r < 6; r++) { const i = x.getImageData(bx + q, by + r, 1, 1).data, own = rgb(kit.top), tt = tones(kit.top).map(rgb); if (tt.some((v) => v.every((n, k) => Math.abs(n - i[k]) < 2)) || own.every((n, k) => n === i[k])) { x.fillStyle = r < 2 ? "#e8364f" : (r === 3 || r === 4) && q % 2 ? INK : "#ffffff"; x.fillRect(bx + q, by + r, 1, 1); } } else { const l = Math.round((m[0] - 2.2) * 2), t = Math.round((m[1] - 3) * 2); x.fillStyle = mix(kit.top, INK, 0.5); x.fillRect(l - 1, t - 1, 13, 13); x.fillStyle = "#ffffff"; x.fillRect(l, t, 11, 11); x.fillStyle = "#e8364f"; x.fillRect(l, t, 11, 3); text(x, "27", l + 1, t + 5, INK); } }
  return c;
}
const frames = new Map();
/** A runner's picture, made the first time it is needed. `turn` is how far through the movement they are. */
export function figure(id, kind, turn, S = 1) {
  const n = kind === "run" ? FRAMES : 8, i = Math.floor((((turn % 1) + 1) % 1) * n), key = `${id}/${kind}/${i}/${S}`;
  if (!frames.has(key)) frames.set(key, person(KITS[id], kind, i / n, S)); return frames.get(key);
}
export const KITS = {
  you: { skin: "#b97848", hair: "#2b1a22", style: "short", top: "#e9f542", sleeve: "none", shorts: "#ff5c6c", shoe: "#ff5c6c", band: "#ffffff", bib: 1, lean: 10 },
  nap: { skin: "#d9a066", hair: "#2b1a22", style: "cap", cap: "#ff5c6c", top: "#ff8fa8", sleeve: "long", shorts: "#4a3a80", shoe: "#ff7a3d", bib: 1, stride: 0.62, lean: 4 },
  chai: { skin: "#8a5030", hair: "#2b1a22", style: "curly", top: "#ff8a3d", sleeve: "tee", shorts: "#3b2f66", shoe: "#e9f542", socks: "#ffffff", bib: 1, stride: 0.74, lean: 5 },
  walk: { skin: "#c98a58", cap: "#7a5bd6", hair: "#2b1a22", style: "hijab", top: "#a98bf0", sleeve: "long", tights: "#3b2f66", shoe: "#ffffff", bib: 1, stride: 0.82, lean: 6 },
  jog: { skin: "#e0ab7c", hair: "#4a2430", style: "tail", top: "#28b5a4", sleeve: "none", shorts: "#2b2350", shoe: "#ffffff", cap: "#e9f542", bib: 1, stride: 0.92, lean: 8 },
  bell: { skin: "#a86a40", hair: "#2b1a22", style: "braid", cap: "#ff5c6c", top: "#ffffff", sleeve: "tee", tights: "#2f6fd0", shorts: "#2f6fd0", shoe: "#ff5c6c", bib: 1, stride: 0.96, lean: 9 },
  bus: { skin: "#94592f", cap: "#ff6a2b", hair: "#2b1a22", beard: "#2b1a22", style: "turban", top: "#2f6fd0", sleeve: "none", shorts: "#241a3d", shoe: "#ffd23d", socks: "#ff6a2b", bib: 1, stride: 1.04, lean: 12 },
  wifi: { skin: "#7a4528", hair: "#241a3d", style: "bun", headband: "#e9f542", top: "#e8364f", sleeve: "none", shorts: "#ffffff", shoe: "#28b5a4", bib: 1, stride: 1.12, lean: 15 },
  guest: { skin: "#d9a066", hair: "#2b1a22", style: "cap", cap: "#28b5a4", glasses: 1, top: "#ffd23d", sleeve: "tee", shorts: "#2f6fd0", shoe: "#ffffff", bib: 1, stride: 0.9, lean: 7 },
};

/* ---- People in the stand, seen from the front ---- */
const LOOKS = [["short", "#2b1a22", "#c98a58"], ["turban", "#e8742c", "#b97848"], ["long", "#2b1a22", "#e0ab7c"], ["hijab", "#6f5fb0", "#d9a066"], ["curly", "#2b1a22", "#8a5030"], ["cap", "#2b8f86", "#c98a58"], ["bun", "#3c2028", "#a86a40"], ["fade", "#2b1a22", "#7a4528"], ["long", "#5e3222", "#c98a58"], ["hijab", "#c94b62", "#a86a40"], ["side", "#3c2028", "#e0ab7c"], ["pony", "#2b1a22", "#94592f"]];
const TOPS = [["#d9546a", "tee"], ["#f3efe6", "stripe"], ["#3f6fb5", "shirt"], ["#e8b23c", "tee"], ["#4c4668", "hood"], ["#2f9b8c", "kurta"], ["#f3efe6", "tee"], ["#c96a3c", "shirt"], ["#7d6bc0", "hood"], ["#86a85a", "kurta"], ["#38344f", "tee"], ["#e58aa0", "stripe"]];
export const FANS = LOOKS.length * 4;
export const skinOf = (n) => LOOKS[n % LOOKS.length][2];
/* ---- The people in the stand. Everything on the page shares one pixel size, so every eye and finger here is placed on that grid. ---- */
export const CW = 38, CH = 50, HX = 19, HY = 23; // picture size, and the middle of the face
// 0 sitting, 1 talking, 2 clap open, 3 clap shut, 4-7 waving, 8 filming, 9 holding a card, 10 blinking, 11 fist up
export const MOODS = 12;
const crowds = new Map();
export function crowd(n, state) {
  n %= FANS; const key = n * MOODS + state; if (crowds.has(key)) return crowds.get(key);
  const [style, hair, skin] = LOOKS[n % LOOKS.length], [top, wear] = TOPS[(n * 7 + Math.floor(n / LOOKS.length) * 5) % TOPS.length], covered = style === "hijab" || style === "turban", glasses = n % 7 === 3 && !covered, beard = style === "turban" || (n % 11 === 7 && ["short", "curly", "fade", "side"].includes(style)), waving = state >= 4 && state <= 7, happy = [2, 3, 9, 11].includes(state) || waving;
  const t = tones(skin), H = tones(hair), C = tones(top), L = mix(t[3], INK, 0.5), bare = wear === "tee" || wear === "stripe", sleeve = bare ? skin : top, parts = [], add = (ax, ay, bx, by, ra, rb, color, more) => parts.push({ a: [HX + ax, HY + ay], b: [HX + bx, HY + by], ra, rb, color, lit: 0.36, ...more });
  if (style === "long") { add(-4, 0, -5, 10, 3.4, 2.6, hair); add(4, 0, 5, 10, 3.4, 2.6, hair); }
  if (style === "pony") add(5, -2, 8, 6, 2.2, 1.3, hair);
  if (style === "hijab") add(0, 3, 0, 9, 6.6, 6.2, hair);
  add(-5, 13, 5, 13, 4, 4, top); add(0, 15, 0, 27, 8, 7.4, top);
  if (wear === "hood") add(-4, 9, 4, 9, 2.2, 2.2, top, { edge: true });
  if (style !== "hijab") add(0, 6, 0, 9, 2.6, 3, skin, { dim: true });
  if (style !== "hijab" && style !== "long") { add(-5.8, 0.6, -5.8, 1.6, 1.1, 1, skin); add(5.8, 0.6, 5.8, 1.6, 1.1, 1, skin); }
  add(0, -1.4, 0, 0.8, 5.7, 5.5, skin); add(0, 3, 0, 3.6, 4.4, 3.4, skin);
  if (beard) { add(-4.4, 3.4, -3, 5.8, 1.2, 1.5, "#33202a"); add(4.4, 3.4, 3, 5.8, 1.2, 1.5, "#33202a"); add(-2, 6.6, 2, 6.6, 1.4, 1.4, "#33202a"); }
  if (style === "hijab") { add(-4, -5.6, 4, -5.6, 2.8, 2.8, hair); add(-6.8, -3, -6.2, 5.2, 1.4, 1.8, hair); add(6.8, -3, 6.2, 5.2, 1.4, 1.8, hair); add(-4.4, 8.4, 4.4, 8.4, 2.3, 2.3, hair, { edge: true }); }
  else if (style === "turban") { add(-4.2, -5.4, 4.2, -5.4, 2.9, 2.9, hair); add(-1.6, -8, 1.6, -8, 3.6, 3.6, hair); }
  else if (style === "cap") { add(-2.6, -5.6, 2.6, -5.6, 4.2, 4.2, hair); add(-5, -3.4, 5, -3.4, 1, 1, mix(hair, INK, 0.35), { flat: true }); }
  else if (style === "curly") for (const [q, r, z] of [[-5.2, -2.8, 2.5], [-3.6, -6.2, 2.9], [0, -7.6, 3], [3.6, -6.2, 2.9], [5.2, -2.8, 2.5]]) add(q, r, q, r, z, z, hair);
  else if (style === "fade") { add(-3, -6.4, 3, -6.4, 2.6, 2.6, hair); add(-5.4, -3.6, -5.4, -1.6, 0.8, 0.6, hair, { flat: true }); add(5.4, -3.6, 5.4, -1.6, 0.8, 0.6, hair, { flat: true }); }
  else { add(-3, -5.8, 3, -5.8, 3.1, 3.1, hair); if (style === "side") add(-4.6, -4, 1.4, -5.2, 1.6, 1.4, hair); if (style === "bun") add(0, -10.4, 0, -10.4, 2.8, 2.8, hair); if (style === "short") add(-3.4, -7.4, 0.6, -8.4, 1.7, 1.4, hair); const f = style === "long"; add(-5.4, -3.4, -5.6, f ? 4 : -0.6, 1.4, f ? 1.7 : 0.8, hair); add(5.4, -3.4, 5.6, f ? 4 : -0.6, 1.4, f ? 1.7 : 0.8, hair); }
  const hands = [], m = { edge: true }, arm = (d, ex, ey, hx, hy) => { add(d * 8, 14, ex, ey, 2.5, 2.1, bare ? top : sleeve, m); add(ex, ey, hx, hy, 2, 1.6, sleeve, m); }, rest = (d) => arm(d, d * 8.6, 22, d * 7.4, 28);
  if (waving) { const up = (d, k) => { const hx = d * (11.4 + k * d), hy = -5; arm(d, d * 11, 8, hx, hy); hands.push([Math.round(hx), hy - 2, "open", d]); }, k = [-1.6, -0.6, 0.6, 1.6][state - 4]; up(1, k); if (n % 3 === 1) rest(-1); else up(-1, n % 2 ? k : -k); }
  else if (state === 11) { arm(1, 11, 8, 10, -4); hands.push([10, -6, "fist", 1]); rest(-1); }
  else if (state === 2 || state === 3) { const g = state === 2 ? 4 : 2; arm(-1, -8.8, 21, -g - 1, 16); arm(1, 8.8, 21, g + 1, 16); hands.push([-g, 13, "clap", -1], [g, 13, "clap", 1]); }
  else if (state === 8) { rest(-1); arm(1, 10, 17, 8, 10); hands.push([8, 6, "phone", 1]); }
  else if (state === 9) { arm(-1, -10, 20, -9.4, 15); arm(1, 10, 20, 9.4, 15); }
  else { rest(-1); rest(1); }
  const [c, x] = solid(CW, CH, parts), box = (a, b, w, h, k) => { x.fillStyle = k; x.fillRect(HX + a, HY + b, w, h); };
  // Clothes.
  if (wear === "stripe") for (let r = 14; r < 28; r += 4) box(-7, r, 14, 2, mix(top, "#7a3b66", 0.55));
  if (wear === "shirt") { box(-1, 11, 1, 18, C[2]); box(-4, 9, 3, 1, C[0]); box(1, 9, 3, 1, C[0]); box(-3, 10, 2, 1, C[0]); box(1, 10, 2, 1, C[0]); box(2, 15, 4, 1, C[2]); }
  if (wear === "kurta") { box(-1, 10, 2, 9, "#fff3c4"); box(-3, 9, 6, 1, "#fff3c4"); }
  if (wear === "tee") { box(-3, 15, 6, 1, C[2]); box(-2, 17, 4, 1, C[2]); }
  if (wear === "hood") { box(-3, 11, 1, 5, "#f3efe6"); box(2, 11, 1, 5, "#f3efe6"); }
  // Hair and headwear, a few marks only.
  if (["short", "side", "bun", "long", "pony", "fade"].includes(style)) { box(-3, -8, 2, 1, H[0]); box(1, -7, 2, 1, H[0]); }
  if (style === "curly") { box(-4, -7, 1, 1, H[0]); box(0, -9, 1, 1, H[0]); box(4, -7, 1, 1, H[0]); box(-2, -6, 1, 1, H[2]); box(2, -6, 1, 1, H[2]); }
  if (style === "turban") for (let i = 0; i < 6; i++) { box(-6 + i, -4 - i, 1, 1, H[2]); box(5 - i, -4 - i, 1, 1, H[2]); }
  if (style === "cap") { box(-1, -7, 2, 2, "#fff3c4"); box(-4, -8, 1, 2, H[0]); }
  if (style === "hijab") { box(-3, 9, 5, 1, H[2]); box(-4, -7, 3, 1, H[0]); }
  // The face.
  const brow = covered || style === "cap" ? "#2b1a22" : mix(hair, INK, 0.25), up = happy ? 1 : 0;
  box(-5, -2 - up, 3, 1, brow); box(2, -2 - up, 3, 1, brow);
  if (state === 10) { box(-5, 1, 3, 1, INK); box(2, 1, 3, 1, INK); } else { box(-5, 0, 3, 2, "#fffaf0"); box(2, 0, 3, 2, "#fffaf0"); box(-4, 0, 2, 2, INK); box(2, 0, 2, 2, INK); }
  box(-1, 2, 2, 1, t[2]);
  if (happy) { box(-3, 4, 6, 1, "#fffaf0"); box(-2, 5, 4, 1, "#8c2b45"); box(-5, 3, 1, 1, mix(skin, "#ff5c6c", 0.45)); box(4, 3, 1, 1, mix(skin, "#ff5c6c", 0.45)); } else if (state === 1) box(-1, 4, 2, 2, "#8c2b45"); else box(-2, 4, 4, 1, mix(skin, "#8c2b45", 0.65));
  if (glasses) { for (const a of [-6, 1]) { box(a, -1, 5, 1, INK); box(a, 2, 5, 1, INK); box(a, 0, 1, 2, INK); box(a + 4, 0, 1, 2, INK); } box(-1, 0, 2, 1, INK); }
  // Hands: four fingers and a thumb, one pixel each.
  for (const [a, b, kind, d] of hands) {
    if (kind === "open") { box(a - 4, b - 3, 9, 7, L); box(a - 3, b, 7, 3, t[1]); box(a - 2, b + 3, 5, 1, t[2]); [-3, -1, 1, 3].forEach((q, i) => { const tall = i === 0 || i === 3 ? 4 : 5; box(a + q - 1, b - tall - 1, 3, tall, L); }); [-3, -1, 1, 3].forEach((q, i) => { const tall = i === 0 || i === 3 ? 4 : 5; box(a + q, b - tall, 1, tall, i ? t[1] : t[0]); }); const u = a - d * 5; box(u - 1, b - 2, 3, 4, L); box(u, b - 1, 1, 2, t[1]); box(a - d * 4, b, 1, 2, t[1]); }
    else if (kind === "fist") { box(a - 4, b - 4, 8, 7, L); box(a - 3, b - 3, 6, 5, t[1]); box(a - 1, b - 3, 1, 3, t[2]); box(a + 1, b - 3, 1, 3, t[2]); box(a - 3, b, 4, 1, t[0]); }
    else if (kind === "clap") { box(a - 2, b - 5, 4, 9, L); box(a - 1, b - 4, 2, 7, t[1]); box(d < 0 ? a - 1 : a, b - 4, 1, 4, t[d < 0 ? 0 : 2]); }
    else { box(a - 4, b - 7, 8, 12, INK); box(a - 3, b - 6, 6, 10, "#4c4668"); box(a - 2, b - 5, 2, 2, "#8fd8e6"); for (const q of [-1, 1, 3]) box(a + 2, b + q, 3, 1, t[1]); box(a - 5, b + 1, 2, 2, t[1]); }
  }
  crowds.set(key, c); return c;
}
export const seated = (x, n, state, a, b) => x.drawImage(crowd(n, state), Math.round(a) - HX, Math.round(b) - HY);
// One cheer card. `left`, `top` is its corner, `skin` the holder's hands.
export function card(x, left, top, wide, tall, face, skin, full = true) {
  const f = (k, a, b, w, h) => { x.fillStyle = k; x.fillRect(a, b, w, h); }, [hi, mid, lo] = tones(skin), shade = mix(face, "#6d5a1c", 0.36);
  f(INK, left - 1, top - 1, wide + 2, tall + 2); if (wide < 2) return; f(face, left, top, wide, tall); f("#fdffd0", left, top, wide, 1); f(shade, left, top + tall - 1, wide, 1); if (!full) return;
  if (wide < 14) { const m = left + (wide >> 1) - 1; f(INK, m - 1, top + tall - 2, 5, 4); f(mid, m, top + tall - 1, 3, 2); f(hi, m, top + tall - 1, 1, 1); return; }
  f(mix(face, "#6d5a1c", 0.18), left + (wide >> 1), top + 1, 1, tall - 2);
  for (const a of [left - 2, left + wide - 1]) { f(INK, a - 1, top + 3, 5, 7); for (let i = 0; i < 3; i++) { f(i ? mid : hi, a, top + 4 + i * 2, 3, 1); if (i < 2) f(lo, a, top + 5 + i * 2, 3, 1); } }
}

/* ---- A canvas made of big square pixels ---- */
// The size of one pixel on the page. Every drawing uses it, so nothing looks finer or coarser than its neighbour.
export const pixel = () => { const d = devicePixelRatio || 1; return innerWidth < 700 ? (d < 1.5 ? 2 : Math.round(1.5 * d) / d) : 2; };
export function stage(canvas, draw, { fps = 30 } = {}) {
  const x = canvas.getContext("2d"); let w = 0, h = 0, frame = 0, last = 0, seen = false, clock = 0; if (!x) throw new Error("no canvas");
  const fit = () => {
    const k = pixel(), cw = Math.ceil(canvas.clientWidth / k), ch = Math.ceil(canvas.clientHeight / k);
    if (!cw || !ch || (cw === w && ch === h)) return; canvas.width = w = cw; canvas.height = h = ch; draw(x, w, h, 0, clock);
  };
  const tick = (now) => { frame = requestAnimationFrame(tick); if (!seen || document.hidden) { last = now; return; } if (now - last < 1000 / fps - 3) return; const dt = Math.min(0.06, (now - (last || now)) / 1000); last = now; clock += dt; if (w) draw(x, w, h, dt, clock); };
  new ResizeObserver(fit).observe(canvas); new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { rootMargin: "80px" }).observe(canvas); fit(); if (!still) frame = requestAnimationFrame(tick);
  return { redraw: () => w && draw(x, w, h, 0, clock), stop: () => cancelAnimationFrame(frame) };
}
