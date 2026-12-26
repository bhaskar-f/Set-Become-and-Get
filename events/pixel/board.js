// The real 3D keyboard. It falls in from the top, turning, faces you for a moment, then settles where you type.
// It draws only while something moves, so it costs nothing while you read.
import * as T from "./three.module.min.js";
const W = (c) => ["Key" + c, c, 1, "white"], D = (n, top) => ["Digit" + n, top + " " + n, 1, "white"];
const ROWS = [
  [["Escape", "esc", 1, "gold"], ...[..."1234567890"].map((n, i) => D(n, "!@#$%^&*()"[i])), ["Minus", "_ -", 1, "white"], ["Equal", "+ =", 1, "white"], ["Backspace", "backspace", 2, "violet"]],
  [["Tab", "tab", 1.5, "violet"], ...[..."QWERTYUIOP"].map(W), ["BracketLeft", "{ [", 1, "white"], ["BracketRight", "} ]", 1, "white"], ["Backslash", "| \\", 1.5, "violet"]],
  [["CapsLock", "caps", 1.75, "violet"], ...[..."ASDFGHJKL"].map(W), ["Semicolon", ": ;", 1, "white"], ["Quote", "\" '", 1, "white"], ["Enter", "enter", 2.25, "coral"]],
  [["ShiftLeft", "shift", 2.25, "violet"], ...[..."ZXCVBNM"].map(W), ["Comma", "< ,", 1, "white"], ["Period", "> .", 1, "white"], ["Slash", "? /", 1, "white"], ["ShiftRight", "shift", 2.75, "violet"]],
  [["ControlLeft", "ctrl", 1.25, "violet"], ["MetaLeft", "cmd", 1.25, "violet"], ["AltLeft", "alt", 1.25, "violet"], ["Space", "GET SET TYPE", 6.25, "teal"], ["AltRight", "alt", 1.25, "violet"], ["MetaRight", "cmd", 1.25, "violet"], ["ContextMenu", "menu", 1.25, "violet"], ["ControlRight", "ctrl", 1.25, "violet"]],
];
const GAP = 0.09, H = 0.42, WIDE = 15, SINK = 0.17, HEAD = 1.15, INK = "#241a3d";
function outline(w, d, r) { const pts = []; for (const [cx, cz, a0] of [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 90], [-w / 2 + r, -d / 2 + r, 180], [w / 2 - r, -d / 2 + r, 270]]) for (let i = 0; i <= 5; i++) { const a = ((a0 + 18 * i) * Math.PI) / 180; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } return pts; }
// Stacks rounded rectangles (width, depth, corner, height, shift back) into one solid.
function loft(rings) {
  const loops = rings.map(([w, d, r, y, back = 0]) => outline(w, d, r).map(([x, z]) => [x, y, z - back])), tri = [], n = loops[0].length;
  for (let k = 0; k < loops.length - 1; k++) for (let i = 0; i < n; i++) { const a = loops[k], b = loops[k + 1], j = (i + 1) % n; tri.push(a[i], b[i], a[j], a[j], b[i], b[j]); }
  const top = loops.at(-1), low = loops[0]; for (let i = 1; i < n - 1; i++) tri.push(top[0], top[i + 1], top[i], low[0], low[i], low[i + 1]);
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(tri.flat(), 3)); g.computeVertexNormals(); return g;
}
function words(s, w, h, color, font) { const c = document.createElement("canvas"), px = 128, x = c.getContext("2d"); c.width = Math.round(w * px); c.height = Math.round(h * px); x.fillStyle = color; x.textAlign = "center"; x.textBaseline = "middle"; x.font = font; const p = s.length > 1 && s[1] === " " ? s.split(" ") : [s]; p.forEach((q, i) => x.fillText(q, c.width / 2, p.length === 1 ? c.height / 2 : c.height / 2 + (i ? 22 : -22))); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

export function board(canvas, slot, { onPress, still, drop, small }) {
  const home = canvas.offsetParent, gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }), scene = new T.Scene(), cam = new T.PerspectiveCamera(18, 2, 1, 200);
  scene.add(new T.HemisphereLight("#ffffff", "#7a6a9c", 2.1)); const sun = new T.DirectionalLight("#fff1d6", 1.7); sun.position.set(-6, 10, 5); scene.add(sun); const rim = new T.DirectionalLight("#c9b3ff", 0.7); rim.position.set(8, 3, -6); scene.add(rim);
  const paint = (color, more) => new T.MeshStandardMaterial({ color, roughness: 0.42, ...more }), COLOR = { white: "#fbf8ff", violet: "#8d72dc", gold: "#ffc928", coral: "#ff5c6c", teal: "#28b5a4" };
  const caps = new Map(), spin = new T.Group(), body = new T.Group(); scene.add(spin); spin.add(body); body.position.z = -HEAD * 0.12;
  ROWS.forEach((row, r) => { let x = -WIDE / 2; for (const [code, name, w, kind] of row) {
    const kw = w - GAP, kd = 1 - GAP, key = new T.Group(), cap = new T.Mesh(loft([[kw, kd, 0.1, 0], [kw - 0.02, kd - 0.02, 0.11, 0.08], [kw - 0.2, kd - 0.2, 0.14, H - 0.035, 0.025], [kw - 0.23, kd - 0.23, 0.13, H, 0.025]]), paint(COLOR[kind]));
    const one = name.length === 1, pair = name[1] === " ", top = new T.Mesh(new T.PlaneGeometry(w * 0.9, 0.9), new T.MeshBasicMaterial({ map: words(name, w * 0.9, 0.9, kind === "white" || kind === "gold" ? INK : "#ffffff", code === "Space" ? '66px "Jersey 10"' : one ? '700 60px "Atkinson Hyperlegible Next", Arial' : pair ? '700 40px "Atkinson Hyperlegible Next", Arial' : '700 32px "Atkinson Hyperlegible Next", Arial'), transparent: true, depthWrite: false }));
    top.rotation.x = -Math.PI / 2; top.position.set(0, H + 0.004, -0.025); key.add(cap, top); key.position.set(x + w / 2, 0, r - 2 + HEAD / 2); cap.userData.code = top.userData.code = code; body.add(key); caps.set(code, { key, cap, kind, to: 0 }); x += w;
  } });
  const add = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); body.add(o); return o; }, CD = 5.75 + HEAD;
  add(loft([[WIDE + 0.55, CD - 0.25, 0.34, -0.66], [WIDE + 0.85, CD, 0.44, -0.5], [WIDE + 0.85, CD, 0.44, 0.06], [WIDE + 0.7, CD - 0.14, 0.4, 0.14]]), paint("#3b2f66", { roughness: 0.34, metalness: 0.15 }));
  add(loft([[WIDE + 0.12, 5.12, 0.18, 0.06], [WIDE + 0.12, 5.12, 0.18, 0.15]]), paint("#1b1333"), 0, 0, HEAD / 2);
  add(loft([[WIDE + 0.88, CD + 0.03, 0.45, -0.42], [WIDE + 0.88, CD + 0.03, 0.45, -0.34]]), new T.MeshBasicMaterial({ color: "#e9f542" }));
  // Where a maker's name would be: the host's.
  const zb = -CD / 2 + HEAD / 2 + 0.16; add(loft([[WIDE - 0.1, HEAD - 0.2, 0.2, 0.12], [WIDE - 0.1, HEAD - 0.2, 0.2, 0.2], [WIDE - 0.2, HEAD - 0.3, 0.18, 0.24]]), paint(INK, { roughness: 0.25 }), 0, 0, zb);
  const label = add(new T.PlaneGeometry(10, 0.78), new T.MeshBasicMaterial({ map: words("SET BECOME GET PRESENTS", 10, 0.78, "#e9f542", '96px "Jersey 10"'), transparent: true, depthWrite: false }), 0, 0.247, zb); label.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 3; i++) add(new T.SphereGeometry(0.09, 12, 8), new T.MeshBasicMaterial({ color: ["#ff5c6c", "#ffc928", "#28b5a4"][i] }), 6.2 + i * 0.4, 0.25, zb); for (let i = 0; i < 5; i++) add(new T.BoxGeometry(0.1, 0.05, 0.5), paint("#5d4c8e"), -7 + i * 0.24, 0.25, zb);
  for (const x of [-6.4, 6.4]) { add(new T.BoxGeometry(1.4, 0.35, 0.5), paint("#1b1333"), x, -0.75, -CD / 2 + 0.7); add(new T.BoxGeometry(1.4, 0.08, 0.5), paint("#1b1333"), x, -0.68, CD / 2 - 0.7); }

  let w = 0, h = 0, unit = 1, frame = 0, last = 0, t = drop && !still ? 0 : 9, hint = null, wideMode = false, grab = null, rx = 0, ry = 0, vx = 0, rest = 0, ripple = 9, box = { left: 0, top: 0 };
  const right = new T.Vector3(), up = new T.Vector3(), ease = (p) => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };
  // The camera is set for the keyboard's own place. While it flies or turns, the canvas opens wider around that place, so no edge ever cuts it.
  const fit = () => {
    const a = slot.getBoundingClientRect(), b = home.getBoundingClientRect(); w = a.width; h = a.height; if (!w || !h) return; box = { left: a.left - b.left, top: a.top - b.top };
    const flying = t < 3, pads = flying ? [box.left, box.top, b.width - box.left - w, Math.min(b.height - box.top - h, 260)] : grab || rest ? [box.left, Math.min(box.top, 330), b.width - box.left - w, Math.min(b.height - box.top - h, 330)] : [Math.min(box.left, 40), 8, Math.min(b.width - box.left - w, 40), 40];
    const cw = Math.round(w + pads[0] + pads[2]), ch = Math.round(h + pads[1] + pads[3]); wideMode = flying || !!grab || !!rest;
    canvas.style.left = box.left - pads[0] + "px"; canvas.style.top = box.top - pads[1] + "px"; canvas.style.width = cw + "px"; canvas.style.height = ch + "px"; canvas.style.pointerEvents = flying ? "none" : "auto"; canvas.dataset.pad = [pads[0], pads[1]];
    gl.setPixelRatio(Math.min(devicePixelRatio, wideMode ? 1.5 : 2)); gl.setSize(cw, ch, false); cam.aspect = w / h; const half = Math.tan((cam.fov * Math.PI) / 360), far = Math.max((WIDE + 1.5) / 2 / (half * cam.aspect) + 2.2, 3.1 / half); cam.position.set(0, far * 0.8, far * 0.6); cam.lookAt(0, 0, 0); cam.setViewOffset(w, h, -pads[0], -pads[1], cw, ch); cam.updateMatrixWorld(); right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1); unit = (2 * far * half) / h;
  };
  const draw = (now) => {
    frame = 0; const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; let busy = false;
    if (t < 3) {
      const was = t; t += dt; const p = Math.min(1, t / 1.25), back = 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2, q = ease((t - 2) / 0.8), view = home.getBoundingClientRect().top, mid = -view + innerHeight * 0.5 - (box.top + h / 2), dy = (-view - h - (box.top + h / 2)) * (1 - back) + mid * back;
      const y = dy * (1 - q); spin.position.copy(up).multiplyScalar(-y * unit); spin.rotation.set(-Math.PI * 2 * (1 - ease(p) ) + 0.22 * ease(p) * (1 - q) + Math.sin(t * 3) * 0.03 * (1 - q), -1.1 * (1 - p) ** 2 + Math.sin(t * 2) * 0.06 * (1 - q), 0.7 * (1 - p) ** 2); busy = true;
      if (was < 2.78 && t >= 2.78) ripple = 0; if (t >= 3) { t = 9; spin.position.set(0, 0, 0); spin.rotation.set(0, 0, 0); fit(); }
    } else {
      if (!grab && (rx || ry)) { rest -= dt; ry += vx * dt; vx *= Math.exp(-dt * 3); if (rest < 0.8) { const k = 1 - Math.exp(-dt * 6), goal = Math.round(ry / 6.2832) * 6.2832; rx += (0 - rx) * k; ry += (goal - ry) * k; vx = 0; if (Math.abs(rx) + Math.abs(ry - goal) < 0.004) { rx = ry = rest = 0; fit(); } else rest = Math.max(rest, 0.01); } busy = true; }
      if (grab) busy = true; spin.rotation.set(rx, ry, 0, "XYZ");
    }
    if (ripple < 1.2) { ripple += dt; busy = true; for (const k of caps.values()) { const d = ripple * 26 - Math.hypot(k.key.position.x, k.key.position.z * 1.6); k.wave = d > 0 && d < 3 ? -Math.sin((d / 3) * Math.PI) * SINK : 0; } if (ripple >= 1.2) for (const k of caps.values()) k.wave = 0; }
    for (const k of caps.values()) { const gap = k.to + (k.wave || 0) - k.key.position.y; if (Math.abs(gap) > 0.002) { k.key.position.y += still ? gap : gap * 0.55; busy = true; } }
    gl.render(scene, cam); if (busy) ask(); else last = 0;
  };
  const ask = () => { frame ||= requestAnimationFrame(draw); };
  new ResizeObserver(() => { fit(); ask(); }).observe(home); fit(); ask();
  const press = (code, down) => { const k = caps.get(code); if (k) { k.to = down ? -SINK : 0; ask(); } if (down && t < 2) t = 2; };
  const next = (code) => { if (hint) { hint.cap.material.color.set(COLOR[hint.kind]); hint.cap.material.emissive.set("#000000"); } hint = caps.get(code); if (hint) { hint.cap.material.color.set("#e9f542"); hint.cap.material.emissive.set("#e9f542").multiplyScalar(0.3); hint.key.children[1].material.color.set(hint.kind === "white" || hint.kind === "gold" ? "#ffffff" : INK); } ask(); };
  // A tap presses a key. A drag turns the whole keyboard, and it swings back when you let go.
  const ray = new T.Raycaster(), under = (e) => { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), cam); return ray.intersectObject(spin, true)[0]?.object; };
  let start = null;
  canvas.addEventListener("pointerdown", (e) => { const o = under(e); if (!o) return; start = { x: e.clientX, y: e.clientY, code: o.userData.code, rx, ry }; canvas.setPointerCapture(e.pointerId); if (start.code) press(start.code, true); });
  canvas.addEventListener("pointermove", (e) => { if (!start) { canvas.style.cursor = under(e) ? "grab" : ""; return; } const dx = e.clientX - start.x, dy = e.clientY - start.y; if (!grab && Math.hypot(dx, dy) > 7) { if (start.code) press(start.code, false); grab = { x: e.clientX }; rest = 1; fit(); } if (grab) { vx = (e.clientX - grab.x) * 0.3; grab.x = e.clientX; ry = start.ry + dx * 0.009; rx = Math.max(-1.3, Math.min(1.1, start.rx + dy * 0.009)); canvas.style.cursor = "grabbing"; ask(); } });
  const end = (e) => { if (!start) return; const { code } = start; start = null; if (grab) { grab = null; rest = 1.3; canvas.style.cursor = ""; ask(); return; } if (code) setTimeout(() => press(code, false), 70); if (e.type === "pointerup") onPress?.(code); };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  return { press, next, get landed() { return t >= 3; } };
}
