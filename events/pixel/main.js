import { NEED, hero } from "./hero.js";
import { fonts } from "./shell.js";
import { DAY, device, podium, prize, rule, skyline } from "./art.js";
import { pixel, stage, still } from "./px.js";
import { now } from "/api.js";
import { event } from "./when.js";
const $ = (s) => document.querySelector(s), phone = matchMedia("(pointer: coarse)").matches, box = $("#box");
document.documentElement.classList.toggle("phone", phone);
const LINES = ["get set type and become what you hope to be", "small steps every day make a fast pair of hands", "read the word once then let your fingers go"], NTH = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
let ready = 0, cheer = false, shout = "", line = 0, typed = "", began = 0, done = false, before = "", race, board;

// Counts down to the next real step. The times come from the organiser's settings, and these are used until they arrive.
let steps = [["2027-01-01T17:00:00+05:30", "until the race"], ["2027-01-01T21:00:00+05:30", "until the final"]];
const left = () => { const s = steps.find(([at]) => Date.parse(at) > now()); if (!s) return null; const n = Math.floor((Date.parse(s[0]) - now()) / 1000); return { d: Math.floor(n / 86400), h: Math.floor(n / 3600) % 24, m: Math.floor(n / 60) % 60, sec: n % 60, s: s[1] }; };
const count = () => { const q = left(), two = (n) => String(n).padStart(2, "0"); $("#clock").innerHTML = q ? [...(q.d ? [[q.d, q.d === 1 ? "day" : "days"]] : []), [two(q.h), "hrs"], [two(q.m), "min"], [two(q.sec), "sec"]].map(([n, u]) => `<span><b>${n}</b>${u}</span>`).join("") + `<p>${q.s}</p>` : ""; };
const tick = () => { count(); setTimeout(tick, 1000 - (now() % 1000) + 5); }; tick();
event.then(({ config: c }) => {
  const at = (key) => Date.parse(c[key]), t = now(), over = t > at("registrationClose");
  steps = [[c.registrationOpen, "until sign-up opens"], [c.qualifyStart, "until the race"], [c.finalStart, "until the final"]]; count();
  $("#join").textContent = over ? "My race" : t < at("registrationOpen") ? "See how to enter" : "Join the race";
  const live = ["practice", "final"].find((r) => t >= at(r + "Start") && t < at(r + "Start") + c[r + "Minutes"] * 60000);
  if (live) $("#join").insertAdjacentHTML("afterend", ` <a class="btn" href="/live/${live}">Watch live</a>`);
  if (c.whatsapp) { $("#channel a").href = c.whatsapp; $("#channel").hidden = false; }
}, () => {});
const message = () => ["GET", "SET", "TYPE"];

const code = (c) => (c === " " ? "Space" : /[a-z]/i.test(c) ? "Key" + c.toUpperCase() : /\d/.test(c) ? "Digit" + c : "");
const show = () => { const s = LINES[line]; $("#line").innerHTML = `<span class="hide">${s}</span><span aria-hidden="true">${[...s].map((c, i) => `<span class="${i < typed.length ? (typed[i] === c ? "ok" : "no") : i === typed.length ? "cur" : ""}">${c}</span>`).join("")}</span>`; board?.next(done ? "" : code(s[typed.length] || "")); };
const score = () => { const right = [...typed].filter((c, i) => c === LINES[line][i]).length; return { wpm: Math.round(right / 5 / (Math.max(performance.now() - began, 1000) / 60000)), acc: Math.round((right / Math.max(1, typed.length)) * 100) }; };
function reset(another) { if (another) line = (line + 1) % LINES.length; typed = ""; shout = ""; began = 0; done = cheer = false; $(".try").classList.remove("cheer"); box.value = before = ""; race?.party(false); $("#result").hidden = true; $("#hint").hidden = false; $("#live").textContent = ""; race?.reset(LINES[line].length); show(); }
// Once the race is over, whatever you type goes up on the crowd's cards.
const say = (t) => { shout = t.replace(/^\s+/, "").slice(-60); const w = shout.trim().split(/\s+/).pop().slice(-(race?.longest() || 12)); $("#line").innerHTML = shout ? `<span class="work">Crowd work: <b>${w.replace(/[&<]/g, "")}</b></span><span class="cur"></span>` : '<span class="cur">Type your name!</span>'; $("#ask").textContent = shout ? "They are cheering for you. Type your name!" : "They are cheering for you."; race?.spell(w, true); board?.next(""); };
const party = () => { if (!done || cheer) return; cheer = true; $(".try").classList.add("cheer"); race?.party(true); ready = performance.now() + 900; box.value = before = ""; say(""); };
function add(c) {
  if (cheer) return performance.now() > ready && say(shout + c); if (done) return; if (!began && !phone) focus(); began ||= performance.now(); typed += c.toLowerCase(); const s = LINES[line], i = typed.length - 1; race?.move(typed.length, typed[i] !== s[i]); $("#hint").hidden = true;
  if (s[i] === " " || typed.length === s.length) { const w = typed.trim().split(" ").pop(); if (race?.fits(w.toUpperCase())) race.spell(w); } // the crowd holds up the word you just typed
  if (typed.length >= s.length) { done = true; const { wpm, acc } = score(), p = race?.place(); $("#said").innerHTML = `${p ? `<b>${NTH[p - 1]}</b> of 8 &ensp;` : ""}<b>${wpm}</b> ${phone ? 'words/min' : 'words a minute'} &ensp;<b>${acc}%</b> correct`; $("#result").hidden = false; $("#live").textContent = ""; setTimeout(() => done && race?.spell(p ? NTH[p - 1] + "!" : "YES!"), 700); setTimeout(party, 3000); }
  else if (typed.length > 4) $("#live").textContent = `${NTH[(race?.place() || 1) - 1]} of 8, ${score().wpm} words a minute`;
  show();
}
const back = () => { if (cheer) return say(shout.slice(0, -1)); if (!done && typed) { typed = typed.slice(0, -1); race?.move(typed.length); show(); } };
addEventListener("keydown", (e) => { if ($("#start")) return; board?.press(e.code, true); if (e.metaKey || e.ctrlKey || e.altKey || e.target === box || e.target.closest?.("a,button,input") || $(".try").getBoundingClientRect().bottom < 120) return; if (e.key === "Backspace" && (typed || cheer)) { e.preventDefault(); back(); } else if (e.key === "Enter" && done) reset(true); else if (e.key.length === 1 && (typed || cheer || e.key !== " ")) { e.preventDefault(); if (!e.repeat) add(e.key); } });
addEventListener("keyup", (e) => board?.press(e.code, false));
box.addEventListener("beforeinput", (e) => { if (/Paste|Drop|Replacement/.test(e.inputType)) e.preventDefault(); });
box.addEventListener("input", () => { const v = box.value; if (done && (!cheer || performance.now() < ready)) { box.value = before = ""; return; } if (cheer) return say(v); let same = 0; while (same < v.length && v[same] === before[same]) same++; const more = v.slice(same), gone = before.length - same; before = v; if (more.length > gone + 2) { box.value = before = typed; return; } for (let i = 0; i < gone; i++) back(); for (const c of more) add(c); });
box.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); box.blur(); } });
// With a phone's keyboard open, keep the runners and the line just above it.
const place = () => { const v = visualViewport, end = $("#line").getBoundingClientRect().bottom + 52, off = end - v.offsetTop - v.height; if (document.activeElement === box && Math.abs(off) > 6) scrollBy({ top: off, behavior: still ? "auto" : "smooth" }); };
// While you type, only the crowd, the track, the line and the keyboard stay. Scrolling away or pressing Esc brings the rest back.
let focused = 0;
const focus = () => {
  const root = document.documentElement; if (!root.classList.contains("focus")) { root.classList.add("focus"); focused = performance.now(); } if (phone) return; race?.low(innerHeight < 740);
  const top = $("#stadium").getBoundingClientRect().top + scrollY + (race?.standTop() || 0) + (innerHeight < 740 ? 62 : innerHeight < 900 ? 18 : -8), line = $("#slot").getBoundingClientRect().top + scrollY - top; root.style.setProperty("--kw", Math.max(420, Math.min(1040, (innerHeight - line - 22) * 2.95)) + "px");
  const all = line + $("#slot").offsetHeight + 22; scrollTo({ top: Math.max(0, top - Math.max(0, innerHeight - all) / 2), behavior: still ? "auto" : "smooth" }); focused = performance.now();
};
const unfocus = () => { race?.low(false); document.documentElement.classList.remove("focus"); };
addEventListener("wheel", () => performance.now() - focused > 300 && unfocus(), { passive: true }); addEventListener("touchmove", (e) => e.target !== $("#keys") && unfocus(), { passive: true }); addEventListener("keydown", (e) => { if (e.key === "Escape") { unfocus(); box.blur(); scrollTo({ top: 0, behavior: still ? "auto" : "smooth" }); } });
box.addEventListener("blur", () => phone && unfocus());
const open = () => { focus(); box.focus({ preventScroll: true }); if (phone) for (const t of [380, 800, 1300]) setTimeout(place, t); };
for (const s of ["#line", "#hint"]) $(s).addEventListener("click", () => (phone ? open() : focus()));
$("#again").addEventListener("click", () => { reset(true); phone ? open() : focus(); });
$("#hint").textContent = phone ? "Tap and type to outrun the computer" : "Start typing to outrun the computer";
// The sky is always tall enough for the title, so words never sit on top of the crowd.
const tall = () => { $("#stadium").style.height = Math.max($(".title").offsetHeight + 12 + NEED * pixel(), Math.min(660, innerHeight - 300)) + "px"; }; tall(); new ResizeObserver(tall).observe($(".title")); addEventListener("resize", tall);
try { race = hero($("#stadium"), { length: LINES[0].length, message }); } catch (e) { console.error(e); }
fonts.then(() => document.fonts.load('40px "Jersey 10"')).catch(() => 0).then(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))])).then(() => {
  // Everything you see first has loaded, so the keyboard may download now. It is built only after the start line has gone.
  for (const f of ["three.module.min.js", "board.js"]) document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href: "/pixel/" + f }));
  dispatchEvent(new Event("start:page")); // the start line may finish now
  return $("#start") && new Promise((go) => addEventListener("start:done", go, { once: true }));
}).then(() => import("./board.js")).then(({ board: make }) => {
  board = make($("#keys"), $("#slot"), { still, drop: scrollY < 200, onPress: (c) => { if (phone) return open(); if (c === "Backspace") back(); else if (c === "Space") { if (typed || cheer) add(" "); } else if (/^(Key|Digit)/.test(c || "")) add(c.at(-1).toLowerCase()); } }); show();
}).catch(async (e) => { console.warn("Showing the flat keyboard:", e); const { keys } = await import("./keys.js"); const c = $("#keys").cloneNode(); $("#keys").remove(); $("#slot").append(c); c.className = "flat"; board = keys(c, (k) => { if (k === "Backspace") back(); else if (k === "Space") add(" "); else if (/^(Key|Digit)/.test(k)) add(k.at(-1)); }); show(); });
show();
for (const c of document.querySelectorAll("[data-device]")) device(c, c.dataset.device);
for (const c of document.querySelectorAll("[data-day]")) stage(c, DAY[c.dataset.day]());
for (const c of document.querySelectorAll("[data-rule]")) rule(c, c.dataset.rule, c.dataset.rule === "hands");
podium($("#podium")); prize($("#tee")); skyline($("#skyline"));

// The title types itself: a block runs along and fills each letter, then goes back and starts again.
{ const h = $("h1"), t = h.textContent; h.setAttribute("aria-label", t); h.innerHTML = [...t].map((c) => `<span aria-hidden="true">${c === " " ? "&nbsp;" : c}</span>`).join(""); const all = [...h.children]; let n = 0, back = false; const step = () => { all.forEach((e, i) => { e.className = i < n ? "in" : i === n ? "at" : ""; }); if (n === all.length && !back) { h.classList.add("full"); return setTimeout(() => { back = true; h.classList.remove("full"); step(); }, 7000); } n += back ? -1 : 1; if (n <= 0 && back) back = false; setTimeout(step, back ? 45 : t[n - 1] === " " ? 330 : 95 + Math.random() * 110); }; if (still) { all.forEach((e) => { e.className = "in"; }); } else setTimeout(step, 500); }
