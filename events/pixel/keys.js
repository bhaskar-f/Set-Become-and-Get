// The keyboard, now drawn like everything else. Nothing to download, and it draws only when a key moves.
import { INK, mix, sheet, text, textWidth } from "./px.js";
import { rect } from "./city.js";
const L = (s) => [...s].map((c) => ["Key" + c, c, 1, "w"]);
const ROWS = [[["Escape", "ESC", 1, "y"], ...[..."1234567890"].map((c) => ["Digit" + c, c, 1, "w"]), ["Minus", "-", 1, "w"], ["Equal", "=", 1, "w"], ["Backspace", "BACK", 2, "p"]], [["Tab", "TAB", 1.5, "p"], ...L("QWERTYUIOP"), ["BracketLeft", "[", 1, "w"], ["BracketRight", "]", 1, "w"], ["Backslash", "/", 1.5, "p"]], [["CapsLock", "CAPS", 1.75, "p"], ...L("ASDFGHJKL"), ["Semicolon", ";", 1, "w"], ["Quote", "'", 1, "w"], ["Enter", "ENTER", 2.25, "r"]], [["ShiftLeft", "SHIFT", 2.25, "p"], ...L("ZXCVBNM"), ["Comma", ",", 1, "w"], ["Period", ".", 1, "w"], ["Slash", "/", 1, "w"], ["ShiftRight", "SHIFT", 2.75, "p"]], [["ControlLeft", "CTRL", 1.5, "p"], ["AltLeft", "ALT", 1.25, "p"], ["MetaLeft", "CMD", 1.25, "p"], ["Space", "GET SET TYPE", 7, "t"], ["MetaRight", "CMD", 1.25, "p"], ["AltRight", "ALT", 1.25, "p"], ["ControlRight", "CTRL", 1.5, "p"]]];
const C = { w: "#ffffff", y: "#ffc928", p: "#a98bf0", r: "#ff5c6c", t: "#28b5a4" }, U = 28, V = 22, PAD = 7, WIDE = 15 * U + PAD * 2, TALL = 5 * V + PAD * 2 + 10;
export function keys(canvas, onPress) {
  canvas.width = WIDE; canvas.height = TALL; const x = canvas.getContext("2d"), all = new Map(); let next = "", frame = 0;
  ROWS.forEach((row, r) => { let a = PAD; for (const [code, label, w, k] of row) { all.set(code, { a: Math.round(a), b: PAD + r * V, w: Math.round(a + w * U) - Math.round(a) - 2, label, k, to: 0, y: 0 }); a += w * U; } });
  const draw = () => {
    frame = 0; let moving = false; x.clearRect(0, 0, WIDE, TALL);
    rect(x, INK, 2, 0, WIDE - 4, TALL); rect(x, INK, 0, 2, WIDE, TALL - 4); rect(x, "#5d4c8e", 2, 2, WIDE - 4, TALL - 10); rect(x, "#8a78bd", 3, 2, WIDE - 6, 1); rect(x, "#3b2f66", 2, TALL - 9, WIDE - 4, 6); rect(x, "#2e2452", PAD - 2, PAD - 2, WIDE - PAD * 2 + 2, 5 * V + 2);
    for (const [code, q] of all) {
      if (q.y !== q.to) { q.y += Math.sign(q.to - q.y) * Math.min(2, Math.abs(q.to - q.y)); moving = true; }
      const base = code === next ? "#e9f542" : C[q.k], side = mix(base, "#4b2466", 0.42), y = q.b + q.y, h = V - 3;
      rect(x, INK, q.a, q.b + 1, q.w, V - 2); rect(x, side, q.a + 1, y + 3, q.w - 2, h - 2 - q.y); rect(x, mix(side, INK, 0.35), q.a + 1, q.b + h - 1, q.w - 2, 1);
      rect(x, base, q.a + 1, y, q.w - 2, h - 5); rect(x, mix(base, "#4b2466", 0.14), q.a + 3, y + 2, q.w - 6, h - 9); rect(x, base, q.a + 4, y + 3, q.w - 8, h - 10); rect(x, mix(base, "#ffffff", 0.7), q.a + 2, y, q.w - 4, 1);
      if (code === next) { rect(x, "#ffffff", q.a - 1, q.b - 1, q.w + 2, 1); rect(x, "#ffffff", q.a - 1, q.b - 1, 1, V); rect(x, "#ffffff", q.a + q.w, q.b - 1, 1, V); rect(x, "#ffffff", q.a - 1, q.b + V - 1, q.w + 2, 1); }
      text(x, q.label, Math.round(q.a + (q.w - textWidth(q.label)) / 2), y + 4, INK);
    }
    if (moving) ask();
  };
  const ask = () => { frame ||= requestAnimationFrame(draw); }, press = (code, down) => { const q = all.get(code); if (q) { q.to = down ? 4 : 0; ask(); } };
  canvas.addEventListener("pointerdown", (e) => { const box = canvas.getBoundingClientRect(), a = ((e.clientX - box.left) / box.width) * WIDE, b = ((e.clientY - box.top) / box.height) * TALL; for (const [code, q] of all) if (a >= q.a && a <= q.a + q.w && b >= q.b && b <= q.b + V) { press(code, true); setTimeout(() => press(code, false), 120); onPress(code); } });
  draw(); return { press, next: (code) => { next = code; ask(); } };
}
