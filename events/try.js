// "Try your speed" on the home page: a 3D keyboard on computers, a race between runners on phones.
// Nothing here is saved or sent, and it never counts.
import { html } from "./api.js";

const LINES = ["get set type and become what you hope to be", "small steps every day make a fast pair of hands", "read the word once then let your fingers go"];
const PLACE = ["first", "second", "third", "fourth"];
const touch = () => matchMedia("(pointer: coarse)").matches;
const codeFor = (c) => (c === " " ? "Space" : /[a-z]/i.test(c) ? `Key${c.toUpperCase()}` : /\d/.test(c) ? `Digit${c}` : "");

export const tryHtml = (join) => html`<div class="try${touch() ? " run" : ""}">
  <p class="line" id="line"></p>
  <input id="box" type="text" aria-label="Try your speed: type the line shown" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done">
  <div class="under"><p id="hint">${touch() ? "Tap here and type to outrun the computer." : "Try your speed: just start typing. This does not count."}</p><p id="live"></p>
    <div id="result" role="status" hidden><span id="said"></span><a class="btn y" href="/race">${join}</a><button type="button" class="plain" id="again">Another line</button></div></div>
  <canvas id="board" aria-hidden="true"></canvas></div>`;

export function tryOut(root) {
  const $ = (s) => root.querySelector(s), box = $("#box"), canvas = $("#board"), off = new AbortController(), on = (el, name, run) => el.addEventListener(name, run, { signal: off.signal });
  const phone = root.querySelector(".try").classList.contains("run"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let line = 0, typed = "", began = 0, done = false, board, race, stopped = false;

  const show = () => {
    const text = LINES[line];
    $("#line").innerHTML = html`<span class="hide">${text}</span><span aria-hidden="true">${[...text].map((c, i) => html`<span class="${i < typed.length ? (typed[i] === c ? "ok" : "no") : i === typed.length ? "cur" : ""}">${c}</span>`)}</span>`;
    board?.next(done ? null : codeFor(text[typed.length] || ""));
  };
  const reset = (another) => {
    if (another) line = (line + 1) % LINES.length;
    typed = ""; began = 0; done = false; box.value = before = "";
    $("#result").hidden = true; $("#hint").hidden = false; $("#live").textContent = "";
    race?.reset(LINES[line].length); show();
  };
  const score = () => {
    const right = [...typed].filter((c, i) => c === LINES[line][i]).length, minutes = Math.max(performance.now() - began, 1000) / 60000;
    return { wpm: Math.round(right / 5 / minutes), accuracy: Math.round((right / Math.max(1, typed.length)) * 100) };
  };
  const add = (c) => {
    if (done) return;
    began ||= performance.now();
    typed += c.toLowerCase();
    const at = typed.length - 1;
    race?.move(typed.length, typed[at] !== LINES[line][at]);
    $("#hint").hidden = true;
    if (typed.length >= LINES[line].length) {
      done = true;
      const { wpm, accuracy } = score(), place = race?.place();
      $("#said").innerHTML = html`${place ? html`You came <b>${PLACE[place - 1]}</b> of four. ` : ""}<b>${wpm}</b> words a minute, <b>${accuracy}%</b> correct`;
      $("#result").hidden = false; $("#live").textContent = "";
      if (phone) box.blur();
    } else if (typed.length > 4) $("#live").textContent = `${race ? `Running ${PLACE[race.place() - 1]}, ` : ""}${score().wpm} words a minute`;
    show();
  };
  const back = () => { if (!done && typed) { typed = typed.slice(0, -1); race?.move(typed.length); show(); } };

  // A real keyboard works anywhere near the top of the page. A space still scrolls until you have begun.
  on(window, "keydown", (e) => {
    if (document.querySelector("#start:not([hidden])")) return;
    board?.press(e.code, true);
    if (e.metaKey || e.ctrlKey || e.altKey || e.target === box || e.target.closest?.("a,button,select,textarea,input") || scrollY > 420) return;
    if (e.key === "Backspace" && typed) { e.preventDefault(); back(); }
    else if (e.key.length === 1 && (typed || e.key !== " ")) { e.preventDefault(); if (!e.repeat) add(e.key); }
  });
  on(window, "keyup", (e) => board?.press(e.code, false));
  on(window, "blur", () => ["ShiftLeft", "ShiftRight", "MetaLeft", "MetaRight", "AltLeft", "AltRight", "ControlLeft", "ControlRight", "Tab"].forEach((c) => board?.press(c, false)));

  // A phone's keyboard changes whole words at a time, so compare the box with what it held before.
  let before = "";
  const tap = (code) => { board?.press(code, true); setTimeout(() => board?.press(code, false), 110); };
  on(box, "beforeinput", (e) => { if (/Paste|Drop|Replacement/.test(e.inputType)) e.preventDefault(); });
  on(box, "input", () => {
    const value = box.value; let same = 0;
    while (same < value.length && value[same] === before[same]) same++;
    const added = value.slice(same), gone = before.length - same;
    before = value;
    if (added.length > gone + 2) { box.value = before = typed; return; } // a whole word at once is a suggestion, not typing
    for (let i = 0; i < gone; i++) { tap("Backspace"); back(); }
    for (const c of added) { tap(codeFor(c)); add(c); }
  });
  on(box, "keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); box.blur(); } });
  const open = () => { if (done) return; box.focus({ preventScroll: true }); };
  on($("#line"), "click", open); on($("#hint"), "click", open); if (phone) on(canvas, "click", open);
  // Bring the line and the runners above the phone's keyboard.
  on(box, "focus", () => { root.querySelector(".try").classList.add("on"); if (phone) setTimeout(() => root.querySelector(".try").scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" }), 300); });
  on(box, "blur", () => root.querySelector(".try").classList.remove("on"));
  on($("#again"), "click", () => { reset(true); if (phone) open(); });
  show();

  const build = async () => {
    try {
      if (phone) {
        const { track } = await import("/hero/track.js");
        if (!stopped) race = track(canvas, { length: LINES[line].length, still });
        if (race && typed) race.move(typed.length);
      } else {
        if (navigator.connection?.saveData) throw new Error("saving data");
        const [{ keyboard }] = await Promise.all([import("/hero/keyboard.js"), Promise.race([document.fonts.load('700 56px "Instrument Sans"').catch(() => {}), new Promise((go) => setTimeout(go, 2000))])]);
        if (stopped) return;
        board = keyboard(canvas, { onPress: (code) => { if (code === "Backspace") back(); else if (code === "Space") { if (typed) add(" "); } else if (/^(Key|Digit)/.test(code)) add(code.at(-1)); } });
        show();
      }
      canvas.classList.add("ready");
    } catch { canvas.remove(); } // the line still works without the picture
  };
  if (document.querySelector("#start:not([hidden])")) on(window, "start:done", build); else build();
  return () => { stopped = true; off.abort(); board?.stop(); race?.stop(); };
}
