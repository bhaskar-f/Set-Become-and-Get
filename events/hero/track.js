// The home page race for phones: pixel runners on a track. Your typing moves the front one.
// Every picture is worked out here from a real running stride, so there are no image files.
const INK = "#0a1030", SCALE = 2, STEP = 22, STRIDE = 64, W = 56, H = 58, FLOOR = 53, FRAMES = 20;
const KITS = {
  you: { skin: "#c98d5e", hair: "#1c1310", shirt: "#ffc81f", shorts: "#14226b", shoe: "#ffffff", style: "short" },
  slow: { skin: "#8a5534", hair: "#1c1310", shirt: "#ffffff", shorts: "#2447dd", shoe: "#ffc81f", style: "curly" },
  steady: { skin: "#e3b48a", hair: "#3a1d14", shirt: "#59c2a5", shorts: "#14226b", shoe: "#ffffff", style: "tail" },
  fast: { skin: "#a86c42", hair: "#1c1310", shirt: "#7f9bff", shorts: "#ffffff", shoe: "#ff5a45", style: "cap" },
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const shade = (hex, by) => rgb(hex).map((v, i) => Math.max(0, Math.min(255, by > 0 ? v + (255 - v) * by : v * (1 + by * [1, 1, 0.75][i]))));

// Joint angles through one full stride, starting as the foot lands. Degrees, forward is positive.
const curve = (keys) => (p) => {
  p = ((p % 1) + 1) % 1;
  const n = keys.length, k = keys.findIndex(([at], i) => p >= at && p < (keys[i + 1]?.[0] ?? 1));
  const get = (i) => [keys[((i % n) + n) % n][0] + Math.floor(i / n), keys[((i % n) + n) % n][1]];
  const [a, b, c, d] = [get(k - 1), get(k), get(k + 1), get(k + 2)], t = (p - b[0]) / (c[0] - b[0]), w = c[0] - b[0];
  const m0 = ((c[1] - a[1]) / (c[0] - a[0])) * w, m1 = ((d[1] - b[1]) / (d[0] - b[0])) * w;
  return (2 * t ** 3 - 3 * t ** 2 + 1) * b[1] + (t ** 3 - 2 * t ** 2 + t) * m0 + (3 * t ** 2 - 2 * t ** 3) * c[1] + (t ** 3 - t ** 2) * m1;
};
const HIP = curve([[0, 34], [0.12, 22], [0.24, -4], [0.36, -24], [0.48, -14], [0.62, 24], [0.76, 54], [0.9, 46]]);
const KNEE = curve([[0, 16], [0.12, 38], [0.24, 34], [0.36, 16], [0.48, 62], [0.62, 108], [0.76, 84], [0.9, 28]]);
const FOOT = curve([[0, 4], [0.12, 14], [0.24, 14], [0.36, -30], [0.48, -34], [0.62, -12], [0.76, 2], [0.9, 6]]);
const STANCE = 0.36;

const toward = ([x, y], deg, length) => { const a = (deg * Math.PI) / 180; return [x + Math.sin(a) * length, y + Math.cos(a) * length]; };
const leg = (hip, [h, k, f]) => { const knee = toward(hip, h, 10.5), ankle = toward(knee, h - k, 10.5); return { hip, knee, ankle, toe: toward(ankle, h - k + 90 + f, 4.6) }; };
const low = (l) => Math.max(l.ankle[1] + 1.6, l.toe[1] + 1.3);
const angles = (p) => [HIP(p), KNEE(p), FOOT(p)];
// How high the hips are: held up by the foot on the ground, or in the air between steps.
function hipHeight(p) {
  p = (((p * 2) % 1) + 1) % 1 / 2; // left and right steps are alike
  if (p < STANCE) return low(leg([0, 0], angles(p)));
  const t = (p - STANCE) / (0.5 - STANCE), from = low(leg([0, 0], angles(STANCE - 0.001))), to = low(leg([0, 0], angles(0)));
  return from + (to - from) * t + 4 * t * (1 - t) * 2.4;
}

function pose(kind, p) {
  if (kind === "run") {
    const hip = [27, FLOOR - hipHeight(p)], swing = (q) => 6 - 46 * Math.cos(2 * Math.PI * (q - 0.04));
    const arm = (q) => { const a = swing(q); return [a, 88 + a * 0.36]; };
    return { hip, lean: 9, near: angles(p), far: angles(p + 0.5), nearArm: arm(p), farArm: arm(p + 0.5), bounce: Math.sin(4 * Math.PI * p) };
  }
  const breathe = Math.sin(2 * Math.PI * p);
  if (kind === "cheer") { const bend = 10 + 8 * breathe; return { hip: [27, FLOOR - low(leg([0, 0], [bend / 2, bend, bend / 2]))], lean: -3, near: [bend / 2 + 4, bend, bend / 2], far: [bend / 2 - 6, bend, bend / 2 + 4], nearArm: [126 + breathe * 9, 26], farArm: [-128 - breathe * 9, -26], bounce: breathe }; }
  // Waiting at the line: weight forward, one foot ahead.
  return { hip: [26, FLOOR - 20.6 + breathe * 0.4], lean: 14 + breathe, near: [30, 38, 8], far: [-10, 22, 2], nearArm: [-28, 84], farArm: [30, 92], bounce: breathe };
}

function sprite(kit, kind, p) {
  const o = pose(kind, p), up = (from, deg, d) => { const a = (deg * Math.PI) / 180; return [from[0] + Math.sin(a) * d, from[1] - Math.cos(a) * d]; };
  const neck = up(o.hip, o.lean, 13), head = up(neck, o.lean * 0.5, 6.4), parts = [];
  const add = (a, b, ra, rb, hex, dim = 0) => parts.push({ a, b, ra, rb, tones: [shade(hex, 0.28 + dim), shade(hex, dim), shade(hex, -0.26 + dim)] });
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const drawLeg = (set, dim) => {
    const l = leg(o.hip, set);
    add(l.knee, l.ankle, 2.1, 1.4, kit.skin, dim); add(mix(l.hip, l.knee, 0.5), l.knee, 2.7, 2.1, kit.skin, dim);
    add(l.hip, mix(l.hip, l.knee, 0.62), 3.7, 3.4, kit.shorts, dim); add(mix(l.knee, l.ankle, 0.78), l.ankle, 1.7, 1.7, "#ffffff", dim);
    add(l.ankle, l.toe, 2, 1.5, kit.shoe, dim);
  };
  const drawArm = ([s, e], dim) => {
    const from = up(o.hip, o.lean, 11.4), elbow = toward(from, s, 7.2), hand = toward(elbow, s + e, 6.6);
    add(elbow, hand, 1.7, 1.3, kit.skin, dim); add(from, elbow, 2, 1.7, kit.skin, dim); add(from, mix(from, elbow, 0.55), 2.5, 2.3, kit.shirt, dim); add(hand, hand, 1.6, 1.6, kit.skin, dim);
  };
  drawArm(o.farArm, -0.3); drawLeg(o.far, -0.3);
  if (kit.style === "tail") { const root = [head[0] - 4, head[1] - 1.6]; add(root, [root[0] - 5.5, root[1] + 2.4 - o.bounce * 2.2], 2, 1, kit.hair); }
  add(up(o.hip, o.lean, 12), up(o.hip, o.lean, 15), 1.7, 1.7, kit.skin, -0.12);
  add(up(o.hip, o.lean, 10), up(o.hip, o.lean, 1.4), 4.3, 3.4, kit.shirt); add(up(o.hip, o.lean, 1), o.hip, 3.6, 3.7, kit.shorts);
  add(up(o.hip, o.lean, 6.6), up(o.hip, o.lean, 6), 1.9, 1.9, "#ffffff");
  add([head[0] + 0.4, head[1] - 0.6], [head[0] + 0.7, head[1] + 1], 4.4, 3.9, kit.skin);
  const back = [head[0] - 1.6, head[1] - 1.8];
  if (kit.style === "curly") for (const [x, y, r] of [[-2, -1, 3.3], [-0.5, -4, 3.2], [2.8, -4, 2.6], [-3, 1.6, 2.2]]) add([head[0] + x, head[1] + y], [head[0] + x, head[1] + y], r, r, kit.hair);
  else if (kit.style === "cap") { add(back, [head[0] + 1.8, head[1] - 2.8], 3.6, 2.8, "#ff5a45"); add([head[0] + 3, head[1] - 2], [head[0] + 6.4, head[1] - 1.6], 1, 0.8, "#ff5a45"); add([head[0] - 3.2, head[1] + 1], [head[0] - 3.2, head[1] + 1], 1.6, 1.6, kit.hair); }
  else { add(back, [head[0] + 2.4, head[1] - 3.6], 3.7, 2, kit.hair); add([head[0] - 3, head[1] + 0.6], [head[0] - 3, head[1] + 0.6], 1.9, 1.9, kit.hair); }
  drawLeg(o.near, 0); drawArm(o.nearArm, 0);

  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = W; c.height = H;
  const img = x.createImageData(W, H), full = new Uint8Array(W * H), put = (i, color) => { img.data.set([...color, 255], i * 4); };
  for (const { a, b, ra, rb, tones } of parts) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy || 1, r = Math.max(ra, rb) + 1;
    for (let py = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)); py < Math.min(H, Math.max(a[1], b[1]) + r); py++) for (let px = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)); px < Math.min(W, Math.max(a[0], b[0]) + r); px++) {
      const qx = px + 0.5 - a[0], qy = py + 0.5 - a[1], t = Math.max(0, Math.min(1, (qx * dx + qy * dy) / len)), nx = qx - dx * t, ny = qy - dy * t, size = ra + (rb - ra) * t;
      if (nx * nx + ny * ny > size * size) continue;
      const light = (nx * -0.45 + ny * -0.89) / size, i = py * W + px;
      full[i] = 1; put(i, tones[light > 0.42 ? 0 : light < -0.34 ? 2 : 1]);
    }
  }
  const eye = Math.round(head[1] - 0.4) * W + Math.round(head[0] + 2.6); for (const i of [eye, eye + W]) if (full[i]) put(i, rgb(INK));
  for (let i = 0; i < W * H; i++) if (!full[i] && ((i % W && full[i - 1]) || ((i + 1) % W && full[i + 1]) || full[i - W] || full[i + W])) put(i, rgb(INK));
  x.putImageData(img, 0, 0);
  return c;
}

// Small letters for the boards beside the track.
const FONT = { G: "0111010000101111000101110", E: "11111100001111010000 11111".replace(" ", ""), T: "1111100100001000010000100", S: "0111110000011100000111110", Y: "1000101010001000010000100", P: "1111010001111101000010000" };
const write = (x, text, left, top, color) => { x.fillStyle = color; for (const ch of text) { if (FONT[ch]) [...FONT[ch]].forEach((on, i) => { if (on === "1") x.fillRect(left + (i % 5), top + Math.floor(i / 5), 1, 1); }); left += ch === " " ? 4 : 6; } };

function crowdStrip(wide, tall, phase) {
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = wide; c.height = tall;
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const skins = ["#c98d5e", "#8a5534", "#e3b48a", "#a86c42"], shirts = ["#ffc81f", "#ffffff", "#7f9bff", "#ff7a59", "#59c2a5", "#2447dd", "#2447dd"], hair = ["#1c1310", "#36201a", "#0c1238"];
  x.fillStyle = "#101f70"; x.fillRect(0, 0, wide, tall);
  for (let row = 0, y = 3; y < tall; row++, y += 9) {
    x.fillStyle = row % 2 ? "#13247c" : "#0f1d69"; x.fillRect(0, y + 5, wide, 9);
    for (let left = row % 2 ? 4 : 0; left < wide; left += 8) {
      const shirt = shirts[Math.floor(random() * shirts.length)], skin = skins[Math.floor(random() * 4)], h = hair[Math.floor(random() * 3)], beat = random(), up = (beat < 0.5) === !!phase ? 1 : 0, arms = beat > 0.35 && beat < 0.62;
      if (random() < 0.08) continue;
      x.fillStyle = shirt; x.fillRect(left + 1, y + 5 - up, 6, 6); x.fillStyle = skin; x.fillRect(left + 2, y + 1 - up, 4, 4); x.fillStyle = h; x.fillRect(left + 2, y - up, 4, 2);
      if (arms && up) { x.fillStyle = skin; x.fillRect(left, y, 1, 5); x.fillRect(left + 7, y, 1, 5); }
    }
  }
  x.fillStyle = "rgba(11,27,102,.38)"; x.fillRect(0, 0, wide, tall);
  return c;
}

export function track(canvas, { length, still = false }) {
  const view = canvas.getContext("2d"), page = document.createElement("canvas"), x = page.getContext("2d");
  const sheets = Object.fromEntries(Object.entries(KITS).map(([id, kit]) => [id, { run: Array.from({ length: FRAMES }, (_, i) => sprite(kit, "run", i / FRAMES)), wait: Array.from({ length: 4 }, (_, i) => sprite(kit, "wait", i / 4)), cheer: Array.from({ length: 6 }, (_, i) => sprite(kit, "cheer", i / 6)) }]));
  const runner = (id, name, wpm) => ({ id, name, wpm, at: 0, gone: 0, speed: 0, done: 0 });
  // Lanes from far to near. The three others are computer runners; the line above the track says so.
  const others = [runner("fast", "Last Bus", 42), runner("steady", "Daily Jog", 28), runner("slow", "Chai Break", 17)], you = runner("you", "You", 0), all = [...others, you];
  let chars = length, typed = 0, began = 0, camera = -999, frame = 0, last = 0, seen = true, w = 0, h = 0, crowd = [], clock = 0, trip = 0;
  const TRACK = 64, LANE = 14, BOARD = 11, SLANT = 1.15; // the lines slant, so lanes start level but runners do not overlap

  const size = () => {
    const cw = canvas.clientWidth, ch = canvas.clientHeight, d = Math.min(3, Math.max(1, Math.round(devicePixelRatio || 1)));
    if (!cw || !ch || (canvas.width === cw * d && canvas.height === ch * d)) return;
    canvas.width = cw * d; canvas.height = ch * d; view.setTransform(d, 0, 0, d, 0, 0);
    page.width = w = Math.ceil(cw / SCALE); page.height = h = Math.ceil(ch / SCALE);
    crowd = [0, 1].map((p) => crowdStrip(256, Math.max(8, h - TRACK - BOARD), p)); camera = -999;
  };
  const draw = () => {
    if (!w) return;
    const end = chars * STEP, top = h - TRACK, line = Math.round(w * 0.3);
    const goal = Math.max(-line, Math.min(end - w * 0.55, you.at - w * 0.34));
    camera = camera === -999 ? goal : camera + (goal - camera) * 0.16;
    const cam = Math.round(camera), busy = began && !you.done;
    const people = crowd[!still && Math.floor(clock * (busy || you.done ? 5 : 1.6)) % 2 ? 1 : 0], shift = -((Math.round(cam * 0.6) % 256) + 256) % 256;
    for (let left = shift; left < w; left += 256) x.drawImage(people, left, 0);
    // Boards, then the track itself.
    x.fillStyle = "#2447dd"; x.fillRect(0, top - BOARD, w, BOARD); x.fillStyle = "#6f8bff"; x.fillRect(0, top - BOARD, w, 1); x.fillStyle = "#14226b"; x.fillRect(0, top - 1, w, 1);
    for (let i = Math.floor(cam / 96) - 1; i * 96 < cam + w; i++) { write(x, "GET SET TYPE", i * 96 - cam + 8, top - 8, "#ffffff"); x.fillStyle = "#ffc81f"; x.fillRect(i * 96 - cam + 84, top - BOARD + 1, 5, BOARD - 2); }
    x.fillStyle = "#d9573f"; x.fillRect(0, top, w, TRACK);
    for (let i = 0; i < 90; i++) { const px = (((i * 53 - cam) % (w + 20)) + w + 20) % (w + 20); x.fillStyle = i % 2 ? "#e16b52" : "#c84a35"; x.fillRect(px, top + ((i * 29) % TRACK), 2, 1); }
    x.fillStyle = "#ffe3d8"; for (let i = 0; i <= 4; i++) x.fillRect(0, top + 6 + i * LANE, w, 1);
    // Start and finish.
    const slant = (down) => Math.round((LANE * 4 - down) * SLANT), start = -cam + 8; x.fillStyle = "#ffffff"; for (let i = 0; i < LANE * 4; i++) x.fillRect(start + slant(i), top + 6 + i, 2, 1);
    const finish = Math.round(end - cam + 8); for (let i = 0; i < LANE * 2; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? "#ffffff" : INK; x.fillRect(finish + slant(i * 2) + j * 2, top + 6 + i * 2, 2, 2); }
    x.fillStyle = "#ffffff"; const pole = finish + slant(0) + 1; x.fillRect(pole, top - 34, 2, 40); x.fillStyle = "#ffc81f"; x.fillRect(pole + 2, top - 34, 46, 13); write(x, "GET SET", pole + 6, top - 30, INK);
    // Runners, far lane first.
    all.forEach((r, lane) => {
      const floor = top + 6 + (lane + 1) * LANE - 4, left = Math.round(r.at - cam) + slant((lane + 1) * LANE - 4), moving = r.speed > 9;
      if (left < -W || left > w + W) return;
      const phase = still ? 0.1 : r.gone / STRIDE, set = sheets[r.id];
      const pic = r.done && !moving ? set.cheer[still ? 0 : Math.floor(clock * 9 + lane) % 6] : moving ? set.run[Math.floor((((phase % 1) + 1) % 1) * FRAMES)] : set.wait[still ? 0 : Math.floor(clock * 3 + lane) % 4];
      x.fillStyle = "rgba(60,10,20,.42)"; x.fillRect(left - 9, floor - 1, 19, 3); x.fillRect(left - 6, floor - 2, 13, 5);
      const wobble = r === you && trip > 0 && !still ? Math.round(Math.sin(trip * 60)) : 0;
      x.drawImage(pic, left - 27 + wobble, floor - FLOOR);
      if (r === you) { x.fillStyle = INK; x.fillRect(left - 3, floor - 60, 9, 6); x.fillStyle = "#ffc81f"; x.fillRect(left - 2, floor - 59, 7, 2); x.fillRect(left - 1, floor - 57, 5, 1); x.fillRect(left, floor - 56, 3, 1); x.fillRect(left + 1, floor - 55, 1, 1); }
    });
    view.imageSmoothingEnabled = false; view.drawImage(page, 0, 0, w * SCALE, h * SCALE);
    // Names stay sharp, painted at the edge of each lane.
    view.font = '600 14px "Instrument Sans", system-ui, sans-serif'; view.textBaseline = "alphabetic";
    all.forEach((r, lane) => { const y = (top + 6 + (lane + 1) * LANE) * SCALE - 8, wide = view.measureText(r.name).width; view.fillStyle = r === you ? "#ffc81f" : "#0a1030"; view.fillRect(6, y - 14, wide + 12, 19); view.fillStyle = r === you ? "#0a1030" : "#ffffff"; view.fillText(r.name, 12, y); });
  };
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    if (!seen || document.hidden) { last = now; return; }
    if (last && now - last < 14) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; clock += dt; trip = Math.max(0, trip - dt);
    const end = chars * STEP;
    for (const r of all) {
      const before = r.at;
      if (r === you) r.at += (typed * STEP + (r.done ? 34 : 0) - r.at) * (1 - Math.exp(-dt * (still ? 20 : 4.5)));
      else if (began) {
        const time = (performance.now() - began) / 1000, aim = ((time * r.wpm * 5) / 60 + Math.sin(time * 1.1 + r.wpm) * 0.5) * STEP;
        if (aim >= end && !r.done) r.done = performance.now();
        r.at += (Math.max(0, Math.min(aim, end + 26 + r.wpm / 3)) - r.at) * (1 - Math.exp(-dt * 5));
      }
      r.at = Math.max(before, r.at);
      const v = dt ? (r.at - before) / dt : 0; r.speed += (v - r.speed) * Math.min(1, dt * 9); r.gone += r.at - before;
    }
    draw();
  };
  const watcher = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }), sizer = new ResizeObserver(() => { size(); draw(); });
  watcher.observe(canvas); sizer.observe(canvas); size(); draw(); frame = requestAnimationFrame(tick);
  const place = () => 1 + others.filter((r) => (you.done ? r.done && r.done < you.done : r.at > typed * STEP)).length;
  return {
    place,
    move(count, wrong) { if (!began && count) began = performance.now(); typed = count; if (wrong) trip = 0.25; if (count >= chars && !you.done) { you.done = performance.now(); } },
    reset(count) { chars = count; typed = began = 0; for (const r of all) Object.assign(r, { at: 0, gone: 0, speed: 0, done: 0 }); camera = -999; },
    stop() { cancelAnimationFrame(frame); watcher.disconnect(); sizer.disconnect(); },
  };
}
