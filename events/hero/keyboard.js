// The keyboard from the Blender model, rebuilt in code so the page downloads no model file.
// It draws only while a key is moving, so it costs nothing while you read.
import * as T from "./three.module.min.js";

const W = (c) => ["Key" + c, c, 1, "white"], D = (n, top) => ["Digit" + n, top + " " + n, 1, "white"];
const ROWS = [
  [["Escape", "esc", 1, "yellow"], ...[..."1234567890"].map((n, i) => D(n, "!@#$%^&*()"[i])), ["Minus", "_ -", 1, "white"], ["Equal", "+ =", 1, "white"], ["Backspace", "backspace", 2, "blue"]],
  [["Tab", "tab", 1.5, "blue"], ...[..."QWERTYUIOP"].map(W), ["BracketLeft", "{ [", 1, "white"], ["BracketRight", "} ]", 1, "white"], ["Backslash", "| \\", 1.5, "blue"]],
  [["CapsLock", "caps", 1.75, "blue"], ...[..."ASDFGHJKL"].map(W), ["Semicolon", ": ;", 1, "white"], ["Quote", "\" '", 1, "white"], ["Enter", "enter", 2.25, "yellow"]],
  [["ShiftLeft", "shift", 2.25, "blue"], ...[..."ZXCVBNM"].map(W), ["Comma", "< ,", 1, "white"], ["Period", "> .", 1, "white"], ["Slash", "? /", 1, "white"], ["ShiftRight", "shift", 2.75, "blue"]],
  [["ControlLeft", "ctrl", 1.25, "blue"], ["MetaLeft", "cmd", 1.25, "blue"], ["AltLeft", "alt", 1.25, "blue"], ["Space", "GET SET TYPE", 6.25, "yellow"], ["AltRight", "alt", 1.25, "blue"], ["MetaRight", "cmd", 1.25, "blue"], ["ContextMenu", "menu", 1.25, "blue"], ["ControlRight", "ctrl", 1.25, "blue"]],
];
const GAP = 0.09, H = 0.42, WIDE = 15, DEPTH = 0.17;

function outline(w, d, r) {
  const pts = [];
  for (const [cx, cz, a0] of [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 90], [-w / 2 + r, -d / 2 + r, 180], [w / 2 - r, -d / 2 + r, 270]])
    for (let i = 0; i <= 5; i++) { const a = ((a0 + 18 * i) * Math.PI) / 180; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
  return pts;
}
// Stacks rounded rectangles (width, depth, corner, height, shift back) into one solid.
function loft(rings) {
  const loops = rings.map(([w, d, r, y, back = 0]) => outline(w, d, r).map(([x, z]) => [x, y, z - back]));
  const tri = [], n = loops[0].length;
  for (let k = 0; k < loops.length - 1; k++)
    for (let i = 0; i < n; i++) { const a = loops[k], b = loops[k + 1], j = (i + 1) % n; tri.push(a[i], b[i], a[j], a[j], b[i], b[j]); }
  const top = loops.at(-1), low = loops[0];
  for (let i = 1; i < n - 1; i++) tri.push(top[0], top[i + 1], top[i], low[0], low[i], low[i + 1]);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(tri.flat(), 3));
  g.computeVertexNormals();
  return g;
}
function legend(text, w, color) {
  const c = document.createElement("canvas"), px = 128;
  c.width = Math.round(w * px); c.height = px;
  const x = c.getContext("2d"), parts = text.length > 1 && text[1] === " " ? text.split(" ") : [text];
  x.fillStyle = color; x.textAlign = "center"; x.textBaseline = "middle";
  const size = parts[0].length === 1 ? (parts.length === 1 ? 56 : 38) : 28;
  x.font = `700 ${size}px "Instrument Sans", Arial, sans-serif`;
  parts.forEach((p, i) => x.fillText(p, c.width / 2, parts.length === 1 ? px / 2 : px / 2 + (i ? 20 : -20)));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function keyboard(canvas, { onPress } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 2, 1, 100);
  scene.add(new T.HemisphereLight("#ffffff", "#3a4796", 2.1));
  const sun = new T.DirectionalLight("#fff4df", 1.5); sun.position.set(-6, 10, 6); scene.add(sun);
  const paint = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.45, ...extra });
  const COLOR = { white: "#f4f6ff", blue: "#2447dd", yellow: "#ffc81f" };

  const caps = new Map(), board = new T.Group(); scene.add(board);
  ROWS.forEach((row, r) => {
    let x = -WIDE / 2;
    for (const [code, text, w, kind] of row) {
      const kw = w - GAP, kd = 1 - GAP;
      const key = new T.Group(), body = new T.Mesh(loft([[kw, kd, 0.1, 0], [kw - 0.02, kd - 0.02, 0.11, 0.08], [kw - 0.2, kd - 0.2, 0.14, H - 0.035, 0.025], [kw - 0.23, kd - 0.23, 0.13, H, 0.025]]), paint(COLOR[kind]));
      const top = new T.Mesh(new T.PlaneGeometry(w * 0.9, 0.9), new T.MeshBasicMaterial({ map: legend(text, w * 0.9, kind === "blue" ? "#ffffff" : "#0b1b66"), transparent: true, depthWrite: false }));
      top.rotation.x = -Math.PI / 2; top.position.set(0, H + 0.004, -0.025);
      key.add(body, top); key.position.set(x + w / 2, 0, r - 2);
      body.userData.code = code; top.userData.code = code;
      board.add(key); caps.set(code, { key, body, kind, to: 0 });
      x += w;
    }
  });
  board.add(new T.Mesh(loft([[WIDE + 0.55, 5.55, 0.34, -0.62], [WIDE + 0.8, 5.8, 0.42, -0.48], [WIDE + 0.8, 5.8, 0.42, 0.04], [WIDE + 0.68, 5.68, 0.38, 0.1]]), paint("#1d2f8f", { roughness: 0.35, metalness: 0.2 })));
  const plate = new T.Mesh(loft([[WIDE + 0.14, 5.14, 0.2, 0.05], [WIDE + 0.14, 5.14, 0.2, 0.11]]), paint("#060f3d")); board.add(plate);
  board.add(new T.Mesh(loft([[WIDE + 0.83, 5.83, 0.43, -0.42], [WIDE + 0.83, 5.83, 0.43, -0.36]]), new T.MeshBasicMaterial({ color: "#ffc81f" })));

  let frame = 0, hint = null;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const draw = () => {
    frame = 0;
    let moving = false;
    for (const k of caps.values()) {
      const gap = k.to - k.key.position.y;
      if (Math.abs(gap) > 0.002) { k.key.position.y += still ? gap : gap * 0.55; moving = true; } else k.key.position.y = k.to;
    }
    renderer.render(scene, camera);
    if (moving) ask();
  };
  const ask = () => { frame ||= requestAnimationFrame(draw); };

  // Stand far enough back that the whole case fits, whatever the width.
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const half = Math.tan((camera.fov * Math.PI) / 360), far = Math.max((WIDE + 1.6) / 2 / (half * camera.aspect), 2.95 / half);
    camera.position.set(0, far * 0.78, far * 0.63 + 1); camera.lookAt(0, 0, 0.25); ask();
  };
  const sizer = new ResizeObserver(fit); sizer.observe(canvas); fit();

  const press = (code, down) => { const k = caps.get(code); if (k) { k.to = down ? -DEPTH : 0; ask(); } };
  // The key to press next turns yellow and glows (white, if it is yellow already).
  const next = (code) => {
    if (hint) { hint.body.material.color.set(COLOR[hint.kind]); hint.body.material.emissive.set("#000000"); }
    hint = caps.get(code);
    if (hint) { const c = hint.kind === "yellow" ? "#ffffff" : "#ffc81f"; hint.body.material.color.set(c); hint.body.material.emissive.set(c).multiplyScalar(0.35); }
    ask();
  };

  const ray = new T.Raycaster();
  const point = (e) => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera);
    const code = ray.intersectObjects([...caps.values()].flatMap((k) => k.key.children))[0]?.object.userData.code;
    if (!code) return;
    press(code, true); setTimeout(() => press(code, false), 110); onPress?.(code);
  };
  canvas.addEventListener("pointerdown", point);
  const stop = () => {
    cancelAnimationFrame(frame); sizer.disconnect(); canvas.removeEventListener("pointerdown", point);
    scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    renderer.dispose(); renderer.forceContextLoss();
  };
  return { press, next, stop };
}
