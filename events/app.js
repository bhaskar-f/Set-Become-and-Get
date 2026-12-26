import { api, signInUrl, setClock, now, html, clock, day } from "./api.js";
import { tryHtml, tryOut } from "./try.js";
import { typingBox, score, picture, savePicture } from "./typing.js";

const main = document.getElementById("main");
const ROUND = { qualify: "Qualifying", practice: "Live practice", final: "The final" };
let clean = []; // things to stop when the page changes
const every = (ms, run) => { const id = setInterval(run, ms); clean.push(() => clearInterval(id)); };
const show = (view) => { main.innerHTML = html`<div class="wrap">${view}</div>`; };
const $ = (selector) => main.querySelector(selector);
const face = (n) => `/avatars/${n}.webp`;
const at = (config, key) => Date.parse(config[key]);
const by = (device) => (device === "phone" ? "Phone" : "Keyboard");

export function go(path) { history.pushState(null, "", path); route(); }
document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href^='/']");
  if (!link || event.metaKey || event.ctrlKey || link.target || link.hash) return;
  event.preventDefault(); go(link.getAttribute("href"));
});
addEventListener("popstate", () => route());

let shared, sharedAt = 0;
async function event(fresh) {
  if (fresh || !shared || Date.now() - sharedAt > 15000) { const sent = Date.now(); shared = await api("/event", { account: false }); sharedAt = Date.now(); if (Math.abs(shared.now - sent) > 60000) setClock(shared.now, sent); }
  return shared;
}
async function mine() {
  const sent = Date.now();
  try { const data = await api("/event/me"); setClock(data.now, sent); return data; } catch (error) { if (error.status === 401) return null; throw error; }
}
function countdown(element, until, onEnd) {
  const draw = () => {
    const left = Math.max(0, (typeof until === "function" ? until() : until) - now()), s = Math.floor(left / 1000);
    element.innerHTML = html`${[[Math.floor(s / 86400), "days"], [Math.floor(s / 3600) % 24, "hours"], [Math.floor(s / 60) % 60, "min"], [s % 60, "sec"]].map(([n, word]) => html`<div><b class="num">${String(n).padStart(2, "0")}</b><span>${word}</span></div>`)}`;
    if (!left) { clearInterval(id); onEnd?.(); }
  };
  const id = setInterval(draw, 1000); clean.push(() => clearInterval(id)); draw();
}
const signIn = () => html`<a class="btn y" href="${signInUrl}">Sign in with Google</a>`;
const whatsapp = (config) => config.whatsapp && html`<a class="btn w" href="${config.whatsapp}" target="_blank" rel="noopener">Get updates on WhatsApp</a>`;

/* ---- A band of the stand, for the pages people watch from ---- */
const stageHtml = () => html`<div class="stage" aria-hidden="true"><canvas></canvas><p class="wait">The crowd is taking their seats</p><div class="faces">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<img src="${face(n)}" alt="" width="64" height="64">`)}</div></div>`;
const band = (title, about) => html`<div class="hero short"><div class="wrap lead"><h1>${title}</h1><p>${about}</p></div>${stageHtml()}</div>`;

/* ---- Home ---- */
// The 3D stand is extra: it loads after the page, and the flat avatars stay if it cannot run.
function crowd(canvas) {
  if (navigator.connection?.saveData) return;
  const stage = canvas.parentElement;
  stage.classList.add("loading");
  let stop, left = false;
  const build = () => {
    if (left) return;
    import("/hero/stand.js").then(({ stand }) => stand(canvas, { still: matchMedia("(prefers-reduced-motion: reduce)").matches }))
      .then((done) => { stop = done; if (left) done(); }).catch(() => {}).finally(() => stage.classList.remove("loading"));
  };
  clean.push(() => { left = true; stop?.(); removeEventListener("start:done", build); });
  if (!document.querySelector("#start:not([hidden])")) return build();
  // The start line is still typing: only download for now, so nothing interrupts it.
  for (const file of ["stand.js", "three.module.min.js", "people.json", "people.bin"]) fetch(`/hero/${file}`).then((r) => r.arrayBuffer()).catch(() => {});
  addEventListener("start:done", build, { once: true });
}
async function home() {
  const { config, entries } = await event();
  const t = now(), opens = at(config, "registrationOpen"), closes = at(config, "registrationClose");
  const joined = entries.phone + entries.keyboard;
  const next = t < opens ? [opens, "until registration opens"] : t < at(config, "qualifyStart") ? [at(config, "qualifyStart"), "until the race begins"] : t < at(config, "finalStart") ? [at(config, "finalStart"), "until the final"] : null;
  const liveNow = ["practice", "final"].find((r) => t >= at(config, `${r}Start`) && t < at(config, `${r}Start`) + config[`${r}Minutes`] * 60000);
  const join = t > closes ? "My race" : t < opens ? "See how to enter" : "Join the race";
  main.innerHTML = html`<div class="hero home"><div class="wrap lead"><div class="intro"><div><h1>Get Set Type</h1><p class="sub">The typing race, ${day(config.qualifyStart)} 2027</p>
    <p>Free entry, ages 13 and above. Type on your phone or your keyboard, from anywhere. The best ten of each meet in one final.</p></div>
    <div class="side">${next ? html`<div class="clock" id="clock"></div><p style="margin-top:0">${next[1]}</p>` : ""}
    <div class="row"><a class="btn y" href="/race">${join}</a>${liveNow ? html`<a class="btn w" href="/live/${liveNow}">Watch ${ROUND[liveNow].toLowerCase()} now</a>` : ""}${whatsapp(config)}</div>
    ${joined ? html`<p>${joined} ${joined === 1 ? "person has" : "people have"} joined: ${entries.phone} on phones, ${entries.keyboard} on keyboards.</p>` : ""}
    </div></div>${tryHtml(join)}</div></div>
  <div class="hero seats"><div class="wrap"><h2>Your seat is in this stand</h2><p>Pick your avatar, take your place, and race on ${day(config.qualifyStart)}.</p></div>${stageHtml()}</div>
  <section class="shared"><div class="wrap"><h2>The first words of 2027</h2><p>Not here to race? At midnight, help type one message, a small piece at a time.</p><p><a class="btn" href="/words">See the wall</a></p></div></section>
  <section><div class="wrap cols"><div><h2>How it works</h2><dl class="when">
    <dt>Register</dt><dd>By ${day(closes)}, ${clock(closes)}</dd>
    <dt>${day(config.practiceStart)}</dt><dd>Live practice at ${clock(config.practiceStart)}, open to everyone registered</dd>
    <dt>${clock(config.qualifyStart)} to ${clock(config.qualifyEnd)}</dt><dd>Qualifying on ${day(config.qualifyStart)}. ${config.qualifyMinutes} minutes, ${config.attempts} attempts, your best one counts</dd>
    <dt>${clock(config.finalStart)}</dt><dd>The final. The best ${config.finalistsPerDevice} on phones and ${config.finalistsPerDevice} on keyboards type the same text for ${config.finalMinutes} minutes</dd></dl>
    <p><a href="/rules">Read the rules and how scoring works</a></p></div>
    <div><h2>Top 3 prizes</h2><ul class="pz">${[["keyboard", "1st", "Wired keyboard"], ["earphones", "2nd", "Wired earphones"], ["keychain", "3rd", "Keyboard keychain"], ["tshirt", "All three", "Exclusive T-shirt"]].map(([file, place, name]) => html`<li><img src="/prize/${file}.png" alt="" loading="lazy"><span><b>${place}</b>${name}</span></li>`)}</ul><p class="note">Everyone who finishes gets a result card and a certificate.</p></div></div></section>`;
  dispatchEvent(new Event("start:page"));
  clean.push(tryOut(main));
  // The crowd is a big download, so it waits until its part of the page is near.
  const near = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { near.disconnect(); crowd($(".stage canvas")); } }, { rootMargin: "300px" });
  near.observe($(".stage")); clean.push(() => near.disconnect());
  if (next) countdown($("#clock"), next[0], () => setTimeout(async () => { await event(true); route(); }, 1500));
}

/* ---- My race ---- */
async function race() {
  const failed = new URLSearchParams(location.search).get("auth") === "failed";
  const data = await mine();
  if (!data) {
    const { config } = await event();
    main.innerHTML = html`${band("Join the race", "Your seat in the stand is waiting.")}<div class="wrap"><section class="narrow"><p>Sign in with Google to enter. We use it only to keep one entry for each person and to contact winners.</p>${failed ? html`<p class="err">Google sign-in did not finish. Please try again.</p>` : ""}<div class="row">${signIn()}</div><p class="note">Registration is open from ${day(config.registrationOpen)} to ${day(config.registrationClose)}, ${clock(config.registrationClose)}. You can also <a href="/type/solo">try a one-minute practice</a> without signing in.</p></section></div>`;
    crowd($(".stage canvas"));
    return;
  }
  const { entry, config } = data;
  if (!entry) return form(data);
  const t = now(), used = data.attempts.filter((a) => a.round === "qualify"), left = config.attempts - used.length;
  const starts = at(config, "qualifyStart"), lastStart = at(config, "qualifyEnd") - config.qualifyMinutes * 60000;
  const practiceEnd = at(config, "practiceStart") + config.practiceMinutes * 60000, finalEnd = at(config, "finalStart") + config.finalMinutes * 60000;
  let action;
  if (entry.status !== "active") action = html`<div class="box"><h3>Your entry was removed</h3><p>${entry.removedReason || "It did not follow the rules."} To ask about it, contact the organiser using the details below.</p></div>`;
  else if (config.resultsPublished && entry.place) action = html`<div class="box y"><h2>You finished number ${entry.place}</h2>${entry.place <= 3 ? html`<p>You are in the top three. The organiser will contact you for a short video check before the prize is sent.</p>` : ""}</div>`;
  else if (entry.finalist && t < finalEnd) action = html`<div class="box y"><h2>You are in the final</h2><p>Be ready before ${clock(config.finalStart)}. Everyone starts together, and a late start means less time.</p><div class="clock" id="clock"></div><a class="btn" href="/type/final">Go to the final</a></div>`;
  else if (t < practiceEnd) action = html`<div class="box"><h2>Live practice, ${day(config.practiceStart)} at ${clock(config.practiceStart)}</h2><p>Everyone types the same text for ${config.practiceMinutes} minutes, just like the final. It does not count.</p><div class="clock" id="clock"></div><a class="btn" href="/type/practice">Go to live practice</a></div>`;
  else if (t < starts) action = html`<div class="box"><h2>Qualifying opens ${day(starts)}, ${clock(starts)}</h2><div class="clock" id="clock"></div></div>`;
  else if (used.some((a) => !a.finishedAt && Date.parse(a.endsAt) > t)) action = html`<div class="box y"><h2>Your attempt is still running</h2><p>The clock has not stopped. Go back now and continue where you left off.</p><button id="begin">Continue attempt ${used.length}</button></div>`;
  else if (t <= lastStart && left > 0) action = html`<div class="box y"><h2>Qualifying is open</h2><p>You have ${left} of ${config.attempts} attempts left. Start by ${clock(lastStart)}. Once an attempt starts, it is used, even if you close the page.</p><button id="begin">Start attempt ${used.length + 1}</button></div>`;
  else action = html`<div class="box"><h2>${left > 0 ? "Qualifying is over" : "All attempts used"}</h2><p>${config.finalistsLocked ? (t < finalEnd ? html`The finalists are chosen. <a href="/live/final">Watch the final at ${clock(config.finalStart)}</a>.` : html`<a href="/live/final">See the final</a>.`) : `Finalists are announced before ${clock(config.finalStart)}, after the results are checked.`}</p></div>`;
  show(html`<section><div class="who"><img src="${face(entry.avatar)}" alt=""><div><h1 style="font-size:34px">${entry.name}</h1><p style="margin:4px 0 0">${by(entry.device)} entry. You are registered.</p></div></div>${action}
    ${config.whatsapp && entry.status === "active" ? html`<div class="box"><h3>Next: follow the race on WhatsApp</h3><p>Start times, finalists and results are posted on our channel. Other followers do not see your number.</p><a class="btn" href="${config.whatsapp}" target="_blank" rel="noopener">Follow the channel</a></div>` : ""}
    <div class="row"><a class="btn w" href="/type/solo">Practise alone</a>${!config.finalistsLocked && entry.status === "active" ? html`<button class="w" id="edit">Change my details</button>` : ""}</div></section>
    ${entry.best ? html`<section><h2>Your best attempt</h2><div class="stats"><div><b class="num">${entry.best.wpm}</b>words a minute</div><div><b class="num">${entry.best.accuracy}%</b>accuracy</div>${entry.rank ? html`<div><b class="num">${entry.rank}</b>place on ${entry.device === "phone" ? "phones" : "keyboards"}</div>` : ""}</div><p class="note">Places can change until ${clock(config.qualifyEnd)}, and after checking.</p><div class="row"><button id="card">Get result card</button>${t > finalEnd ? html`<button class="w" id="cert">Get certificate</button>` : ""}</div><div id="picture"></div></section>` : ""}
    ${used.length ? html`<section><h2>Your attempts</h2><div class="scroll"><table><thead><tr><th>Attempt</th><th class="n">Speed</th><th class="n">Accuracy</th><th>Status</th></tr></thead><tbody>${used.map((a) => html`<tr><td>${a.number}, ${clock(a.startsAt)}</td><td class="n">${a.finishedAt ? a.wpm : ""}</td><td class="n">${a.finishedAt ? `${a.accuracy}%` : ""}</td><td>${!a.finishedAt ? (Date.parse(a.endsAt) > t ? "Running" : "Being scored") : a.voided ? "Removed by the organiser" : a.accuracy < config.minAccuracy ? `Not counted, below ${config.minAccuracy}%` : "Counted"}</td></tr>`)}</tbody></table></div></section>` : ""}`);
  if ($("#clock")) countdown($("#clock"), entry.finalist ? at(config, "finalStart") : t < practiceEnd ? at(config, "practiceStart") : starts, () => t < starts && t >= practiceEnd && setTimeout(route, 1000));
  $("#begin")?.addEventListener("click", () => go("/type/qualify"));
  $("#edit")?.addEventListener("click", () => form(data));
  const make = (kind) => async () => {
    // A certificate with a place on it is for the final, so it shows the final's speed.
    const final = kind === "certificate" && config.resultsPublished && entry.place && data.attempts.find((a) => a.round === "final" && a.finishedAt);
    const { wpm, accuracy } = final || entry.best;
    const canvas = await picture({ kind, ...entry, wpm, accuracy, place: config.resultsPublished ? entry.place : null, round: "Best qualifying attempt" });
    const button = Object.assign(document.createElement("button"), { textContent: "Save or share picture" });
    button.onclick = () => savePicture(canvas, `get-set-type-${kind}.png`);
    const row = Object.assign(document.createElement("div"), { className: "row" }); row.append(button);
    $("#picture").replaceChildren(canvas, row);
  };
  $("#card")?.addEventListener("click", make("card")); $("#cert")?.addEventListener("click", make("certificate"));
}

function form(data) {
  const { entry, config, account } = data, t = now();
  if (!entry && t < at(config, "registrationOpen")) return show(html`<section class="narrow"><h1>Registration opens ${day(config.registrationOpen)}</h1><p>You are signed in. Come back then to choose your name and avatar.</p><div class="row"><a class="btn" href="/type/solo">Practise alone</a>${whatsapp(config)}</div></section>`);
  if (!entry && t > at(config, "registrationClose")) return show(html`<section class="narrow"><h1>Registration is closed</h1><p>It closed on ${day(config.registrationClose)}. You can still watch the race.</p><div class="row"><a class="btn" href="/leaderboard">See the leaderboard</a></div></section>`);
  const touch = matchMedia("(pointer: coarse)").matches;
  const device = entry?.device || (touch ? "phone" : "keyboard"), avatar = entry?.avatar ?? 0;
  const raced = data.attempts.some((a) => a.round === "qualify");
  show(html`<section class="narrow"><h1>${entry ? "Change my details" : "Join the race"}</h1><form id="join" novalidate>
    <label for="name">Name on the leaderboard</label><input type="text" id="name" maxlength="20" autocomplete="nickname" value="${entry?.name || (account.name || "").split(" ")[0]}"><p class="note">Everyone can see this name.</p>
    <fieldset><legend>Your avatar</legend><div class="pick">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<label><input type="radio" name="avatar" value="${n}" ${n === avatar ? "checked" : ""}><img src="${face(n)}" alt="Avatar ${n + 1}"></label>`)}</div></fieldset>
    <fieldset ${raced ? "disabled" : ""}><legend>What will you type on?</legend><div class="two">${[["phone", "Phone", "On-screen keys. You compete with other phones."], ["keyboard", "Keyboard", "Computer or laptop keys. You compete with other keyboards."]].map(([value, title, about]) => html`<label><input type="radio" name="device" value="${value}" ${value === device ? "checked" : ""}><span><b>${title}</b>${about}</span></label>`)}</div>${raced ? html`<p class="note">You have already raced, so this can no longer be changed.</p>` : html`<p class="note">You can change this until your first qualifying attempt.</p>`}</fieldset>
    ${entry ? "" : html`<label class="check"><input type="checkbox" id="age"><span>I am 13 or older. If I am under 18, my parent or guardian agrees to my entry.</span></label><label class="check"><input type="checkbox" id="rules"><span>I will type every letter myself and I agree to the <a href="/rules" target="_blank">rules</a>.</span></label>`}
    <label class="check"><input type="checkbox" id="reminders" ${entry && !entry.reminders ? "" : "checked"}><span>Email me a reminder before the live practice and on race day.</span></label>
    <p class="err" id="problem" role="alert"></p><div class="row"><button type="submit">${entry ? "Save" : "Register"}</button>${entry ? html`<button type="button" class="w" id="back">Cancel</button>` : ""}</div></form></section>`);
  $("#back")?.addEventListener("click", race);
  $("#join").addEventListener("submit", async (e) => {
    e.preventDefault();
    const problem = $("#problem"), button = $("#join button[type=submit]"), checked = (name) => $(`input[name=${name}]:checked`).value;
    problem.textContent = "";
    if ($("#name").value.trim().length < 2) { problem.textContent = "Write a name with at least 2 letters."; return $("#name").focus(); }
    if (!entry && (!$("#age").checked || !$("#rules").checked)) { problem.textContent = "Tick both boxes to register."; return; }
    button.disabled = true;
    try { await api("/event/register", { method: "POST", body: { name: $("#name").value, avatar: Number(checked("avatar")), device: checked("device"), ageOk: true, rulesOk: true, reminders: $("#reminders").checked } }); sharedAt = 0; scrollTo(0, 0); await race(); } catch (error) { problem.textContent = error.message; button.disabled = false; }
  });
}

/* ---- Typing ---- */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function type(round) {
  if (round === "solo") return solo();
  const data = await mine();
  if (!data?.entry) return go("/race");
  let stopped = false; clean.push(() => { stopped = true; });
  const { config, entry } = data;
  let attempt;
  const live = round !== "qualify";
  const start = async () => { const sent = Date.now(); const got = await api(`/event/start/${round}`, { method: "POST" }); setClock(got.now, sent); return got; };
  if (live) {
    if (round === "final" && !entry.finalist) return go("/live/final");
    const begins = () => at(config, `${round}Start`), text = () => begins() - 3500;
    if (now() >= begins() + config[`${round}Minutes`] * 60000) return go(`/live/${round}`);
    if (now() < text()) {
      show(html`<section class="narrow"><h1>${ROUND[round]}</h1><p>Starts ${day(begins())} at ${clock(begins())}. Keep this page open: the text appears by itself, a few seconds before the start.</p><div class="clock" id="clock"></div><p class="note" id="place" role="status"></p><p class="note">Turn on "Do not disturb" and keep your screen awake.</p></section>`);
      countdown($("#clock"), begins);
      await keepAwake();
      // Places open five minutes before. People take them at different moments, so nobody waits in a queue at the start.
      let join = Math.max(now(), begins() - 280000); join += Math.random() * Math.max(0, Math.min(120000, begins() - 20000 - join));
      let asked = now();
      while (!stopped && now() < text()) {
        if (!attempt && now() >= join) {
          try { attempt = await start(); if (!stopped) $("#place").textContent = "Your place is ready."; } catch (error) {
            if (stopped) return;
            if (!["TOO_EARLY", "OFFLINE"].includes(error.code) && error.status < 500) return show(html`<section class="narrow"><h1>${ROUND[round]}</h1><p class="err">${error.message}</p><div class="row"><a class="btn" href="/race">Back to my race</a></div></section>`);
            join = now() + 3000 + Math.random() * 4000;
          }
        }
        if (now() - asked > 20000) {
          asked = now();
          // The organiser may move the start, and every screen must agree on the time.
          try { const sent = Date.now(), fresh = await api("/event/clock", { account: false }); setClock(fresh.now, sent); Object.assign(config, { practiceStart: fresh.practiceStart, finalStart: fresh.finalStart }); } catch { /* asked again soon */ }
        }
        await wait(Math.max(50, Math.min(1000, text() - now())));
      }
      await wait(Math.random() * 400);
      if (stopped) return;
    }
  }
  show(html`<p>Getting your text.</p>`);
  for (let tries = 0; !attempt?.text; tries++) {
    try {
      if (attempt) Object.assign(attempt, await api(`/event/live/${round}/text`, { account: false }));
      else attempt = await start();
    } catch (error) {
      if (stopped) return;
      if ((["TOO_EARLY", "OFFLINE"].includes(error.code) || error.status >= 500) && tries < 20) { await wait(700); continue; }
      return show(html`<section class="narrow"><h1>${ROUND[round]}</h1><p class="err">${error.message}</p><div class="row"><a class="btn" href="/race">Back to my race</a></div></section>`);
    }
    if (stopped) return;
    if (!attempt.text) await wait(400);
  }
  if (!stopped) run(attempt, config, () => stopped);
}
async function keepAwake() { try { const lock = await navigator.wakeLock?.request("screen"); if (lock) clean.push(() => lock.release().catch(() => {})); } catch { /* not every browser allows it */ } }

async function run(attempt, config, stopped) {
  document.body.classList.add("racing"); clean.push(() => document.body.classList.remove("racing"));
  await keepAwake();
  const saved = `gst-${attempt.id}`, stored = localStorage.getItem(saved) || "";
  const minutes = (attempt.endsAt - attempt.startsAt) / 60000;
  main.innerHTML = html`<div class="typing"><div class="bar"><span>${ROUND[attempt.round]}${attempt.round === "qualify" ? `, attempt ${attempt.number}` : ""}</span><b class="num" id="left"></b></div><div id="box"></div><p class="note" id="state">Type each word and press space. You can correct only the word you are on.</p></div>`;
  let changed = false;
  const box = typingBox($("#box"), { text: attempt.text, typed: stored.length > attempt.typed.length ? stored : attempt.typed, onChange: (typed) => { changed = true; try { localStorage.setItem(saved, typed); } catch { /* storage is full or off */ } } });
  clean.push(() => box.close());
  addEventListener("beforeunload", warn); clean.push(() => removeEventListener("beforeunload", warn));
  box.ready();
  const clockAt = $("#left"), state = $("#state");
  let begun = false;
  const body = () => ({ token: attempt.token, typed: box.value(), signals: box.signals });
  const pace = attempt.round === "final" ? 3000 : 20000;
  let sending = false, lastSend = now() + Math.random() * pace * 0.5;
  async function save() {
    if (sending || !changed) return;
    sending = true; lastSend = now(); changed = false;
    try { await api("/event/progress", { method: "POST", body: body(), account: false, timeout: 8000 }); state.textContent = "Saved. If your connection drops, keep typing."; } catch (error) { changed = true; if (error.code === "OFFLINE") state.textContent = "Connection lost. Keep typing: your words are sent when it returns."; }
    sending = false;
  }
  let over = false; clean.push(() => { if (!over) save(); }); // leaving the page sends the last words
  const away = () => { if (document.hidden) save(); };
  document.addEventListener("visibilitychange", away); clean.push(() => document.removeEventListener("visibilitychange", away));
  await new Promise((resolve) => {
    const tick = () => {
      if (stopped()) { clearInterval(id); return resolve(); }
      const t = now();
      if (t < attempt.startsAt) { clockAt.textContent = `Starts in ${Math.ceil((attempt.startsAt - t) / 1000)}`; return; }
      if (!begun) { begun = true; box.open(); }
      const left = Math.max(0, Math.ceil((attempt.endsAt - t) / 1000));
      clockAt.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (t >= attempt.endsAt) { clearInterval(id); return resolve(); }
      if (t - lastSend > pace) save();
    };
    const id = setInterval(tick, 100); clean.push(() => clearInterval(id)); tick();
  });
  if (stopped()) return;
  over = true;
  const last = body(); box.close(); removeEventListener("beforeunload", warn);
  state.textContent = "Time is up. Sending your result.";
  if (attempt.round === "practice") await wait(Math.random() * 3000); // everyone stops together, so results go out one after another
  let result;
  while (!result && !stopped()) {
    try { result = await api("/event/finish", { method: "POST", body: last, account: false, timeout: 8000 }); } catch (error) {
      if (["ATTEMPT", "NOT_FOUND"].includes(error.code)) break;
      state.textContent = "Sending your result. Keep this page open."; await wait(1200);
    }
  }
  if (stopped()) return;
  try { localStorage.removeItem(saved); } catch { /* nothing to remove */ }
  document.body.classList.remove("racing");
  if (!result) return go("/race");
  show(html`<section class="narrow"><h1>${result.wpm} words a minute</h1><p>${result.accuracy}% accuracy. ${attempt.round === "practice" ? "This was practice, so it does not count." : result.counted ? "This attempt counts." : `It does not count, because accuracy must be at least ${result.minAccuracy}%.`}</p><div class="row">${attempt.round === "qualify" ? html`<a class="btn" href="/race">Back to my race</a><a class="btn w" href="/leaderboard">See the leaderboard</a>` : html`<a class="btn" href="/live/${attempt.round}">See the board</a><a class="btn w" href="/race">Back to my race</a>`}</div><p class="note">Speed counts only correct words, five letters to a word, over the full ${minutes} minutes.</p></section>`);
  scrollTo(0, 0); sharedAt = 0;
}
function warn(event) { event.preventDefault(); }

async function solo() {
  const texts = (await import("./practice-texts.js")).default;
  const text = [...texts].sort(() => Math.random() - 0.5).join(" "), minutes = 1, bots = [["Slow bot", 25], ["Steady bot", 40], ["Fast bot", 60]], longest = 100;
  document.body.classList.add("racing"); clean.push(() => document.body.classList.remove("racing"));
  let stopped = false; clean.push(() => { stopped = true; });
  main.innerHTML = html`<div class="typing"><div class="bar"><span>Practice, one minute</span><b class="num" id="left">1:00</b></div><div id="box"></div><div>${[["You", 0], ...bots].map(([name], i) => html`<div class="lane ${i ? "" : "you"}"><span>${name}</span><div><i></i></div><b>0</b></div>`)}</div><p class="note">The clock starts with your first letter. The bots type at a steady speed. <a href="/race">Leave practice</a></p></div>`;
  let started = 0, box;
  const start = () => { if (!started) started = performance.now(); };
  box = typingBox($("#box"), { text, onChange: start }); clean.push(() => box.close()); box.open();
  const lanes = [...main.querySelectorAll(".lane")];
  while (!stopped) {
    const spent = started ? performance.now() - started : 0;
    if (spent >= minutes * 60000) break;
    if (started) {
      const mine = score(text, box.value(), Math.max(spent, 4000) / 60000).wpm;
      [mine, ...bots.map(([, wpm]) => wpm)].forEach((wpm, i) => { lanes[i].querySelector("i").style.width = `${Math.min(100, (wpm * spent) / (longest * 600))}%`; lanes[i].querySelector("b").textContent = Math.round(wpm); });
      const left = Math.ceil((minutes * 60000 - spent) / 1000); $("#left").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    }
    await wait(200);
  }
  if (stopped) return;
  const result = score(text, box.value(), minutes); box.close(); document.body.classList.remove("racing");
  show(html`<section class="narrow"><h1>${result.wpm} words a minute</h1><p>${result.accuracy}% accuracy. ${result.accuracy < 90 ? "In the race, accuracy must be at least 90% to count." : "This would count in the race."}</p><div class="row"><button id="again">Practise again</button><a class="btn w" href="/race">My race</a></div></section>`);
  $("#again").onclick = () => route(); scrollTo(0, 0);
}

/* ---- Boards ---- */
async function leaderboard() {
  let device = matchMedia("(pointer: coarse)").matches ? "phone" : "keyboard";
  main.innerHTML = html`${band("Leaderboard", "The fastest so far, on phones and on keyboards.")}<div class="wrap" id="board"><p>Loading.</p></div>`;
  crowd($(".stage canvas"));
  const draw = async () => {
    const { config, board, finalists } = await event(true), rows = board[device], t = now();
    $("#board").innerHTML = html`<section><p>${t < at(config, "qualifyStart") ? `Qualifying runs on ${day(config.qualifyStart)}, ${clock(config.qualifyStart)} to ${clock(config.qualifyEnd)}. Results appear here as people finish.` : config.finalistsLocked ? "Qualifying is over and the finalists are chosen." : `The best ${config.finalistsPerDevice} on each device go to the final. Results are checked before they are confirmed.`}</p>
      ${config.finalistsLocked ? html`<div class="row"><a class="btn" href="/live/final">${config.resultsPublished ? "See the final result" : "The final"}</a></div>` : ""}
      <div class="tabs">${["phone", "keyboard"].map((d) => html`<button data-device="${d}" aria-pressed="${d === device}">${by(d)}s</button>`)}</div>
      ${rows.length ? html`<div class="scroll"><table><thead><tr><th>Place</th><th>Name</th><th class="n">Words a minute</th><th class="n">Accuracy</th></tr></thead><tbody>${rows.map((r, i) => html`<tr><td>${i + 1}</td><td><img class="face" src="${face(r.avatar)}" alt="">${r.name}</td><td class="n"><b>${r.wpm}</b></td><td class="n">${r.accuracy}%</td></tr>`)}</tbody></table></div>` : html`<div class="box"><p>No results on ${device}s yet.</p></div>`}</section>`;
    main.querySelectorAll("[data-device]").forEach((b) => { b.onclick = () => { device = b.dataset.device; draw(); }; });
  };
  await draw(); every(20000, () => { if (!document.hidden) draw().catch(() => {}); });
}

async function live(round) {
  const { config } = await event();
  const start = at(config, `${round}Start`);
  if (now() < start) {
    show(html`<section class="narrow"><h1>${ROUND[round]}</h1><p>Starts ${day(start)} at ${clock(start)}. This page shows it live.</p><div class="clock" id="clock"></div></section>`);
    return countdown($("#clock"), start, () => setTimeout(route, 1500));
  }
  main.innerHTML = html`${band(ROUND[round], "Watch it as it happens.")}<div class="wrap" id="rows"><p>Loading.</p></div>`;
  crowd($(".stage canvas"));
  const load = async () => {
    const { rows, end, published } = await api(`/event/live/${round}`, { account: false }), t = now(), left = Math.max(0, Math.ceil((end - t) / 1000)), over = t > end + 25000;
    const top = Math.max(1, ...rows.map((r) => r.score));
    $("#rows").innerHTML = html`<section><p>${left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left. ` : ""}${over && round === "final" ? (published ? "These are the confirmed results." : "The race is over. Results are being checked and are not final yet.") : ""}</p>
      ${rows.length ? rows.map((r, i) => html`<div class="live-row ${i < 3 ? "led" : ""}"><b>${i + 1}</b><img src="${face(r.avatar)}" alt=""><span>${r.name}<small>${by(r.device)}, ${r.wpm} wpm, ${r.accuracy}%</small></span><div class="track"><i style="width:${Math.round((r.score / top) * 100)}%"></i></div><b>${r.score}</b></div>`) : html`<div class="box"><p>${left ? "Waiting for the first words." : "Nobody raced in this round."}</p></div>`}
      <p class="note">The number on the right is the race score, which lets phones and keyboards share one list. <a href="/rules">How it is worked out</a></p></section>`;
    return over;
  };
  let over = await load();
  every(3000, async () => { if (!document.hidden && !over) over = await load().catch(() => false); });
}

/* ---- Rules ---- */
async function stopMail() {
  const token = new URLSearchParams(location.search).get("t") || "";
  show(html`<section class="narrow"><h1>Stop reminder emails</h1><p>You stay registered. Only the emails stop.</p><div class="row"><button id="stop">Stop the emails</button></div><p id="said" role="status"></p></section>`);
  $("#stop").onclick = async () => {
    try { await api("/event/unsubscribe", { method: "POST", body: { token }, account: false }); $("#said").textContent = "Done. You will not get more reminders."; $("#stop").disabled = true; }
    catch (error) { $("#said").textContent = error.message; }
  };
}
async function rules() {
  const { config } = await event(); const m = config.markers;
  show(html`<div class="narrow"><section><h1>Rules</h1><h2 style="margin-top:28px">Who can enter</h2><ul><li>Anyone aged 13 or above. Entry is free. If you are under 18, your parent or guardian must agree.</li><li>One entry for each person. Choose phone or keyboard; you cannot change it after your first qualifying attempt.</li><li>Phone entries use the on-screen keys. Do not connect a keyboard to the phone.</li></ul></section>
    <section><h2>The rounds</h2><ul><li>Qualifying: ${day(config.qualifyStart)}, ${clock(config.qualifyStart)} to ${clock(config.qualifyEnd)}. Each attempt is ${config.qualifyMinutes} minutes. You get ${config.attempts}, and your best one counts. Start your last attempt ${config.qualifyMinutes} minutes before the end.</li><li>An attempt is used as soon as it starts. If you lose connection, reopen the page: the same attempt continues, but the clock does not stop.</li><li>The final: ${clock(config.finalStart)}, ${config.finalMinutes} minutes, everyone on the same text. The best ${config.finalistsPerDevice} phones and ${config.finalistsPerDevice} keyboards take part.</li></ul></section>
    <section><h2>How speed is counted</h2><ul><li>Only fully correct words count. Five letters or spaces make one "word", over the full time.</li><li>A wrong word earns nothing and lowers your accuracy. You can fix a word until you press space.</li><li>Accuracy must be at least ${config.minAccuracy}% or the attempt does not count.</li><li>If two people have the same speed, higher accuracy goes first, then the earlier result.</li></ul><h3 style="margin-top:24px">Phones and keyboards in one final</h3><p>Keyboards are usually faster, so the final does not compare plain speed. On each device, the middle qualifying speed scores 100, and the speed that beats 9 in 10 people scores 200. Your score is where you land on your own device's scale. This makes the two much closer, though no method can make them perfectly equal.</p>${m ? html`<p>For this final: phones ${m.phone.mid} = 100 and ${m.phone.fast} = 200. Keyboards ${m.keyboard.mid} = 100 and ${m.keyboard.fast} = 200.</p>` : html`<p>The two speeds for each device are fixed and shown here when the finalists are chosen. If too few people qualify on a device, the organiser sets them.</p>`}</section>
    <section><h2>Fair play</h2><ul><li>Type every letter yourself. Pasting, voice typing, swipe typing, word suggestions, autocorrect, scripts and help from another person are not allowed.</li><li>The page blocks most of these and marks unusual attempts. A person checks them; the computer never removes anyone by itself.</li><li>The top three join a short video call and type a little before prizes are confirmed. Someone who cannot come close to their result, or does not reply within 48 hours, loses the place to the next person.</li><li>The organiser's decision is final. If something breaks for many people, a round may be repeated or moved, and this site will say so.</li></ul></section>
    <section><h2>Prizes</h2><p>1st: wired keyboard. 2nd: wired earphones. 3rd: keyboard keychain. All three also get an exclusive T-shirt. Everyone who finishes gets a result card and a certificate.</p></section>
    <section id="privacy"><h2>What we store</h2><p>Your Google name and email, the name, avatar and device you choose, what you type in the race, and typing signs such as key timing and leaving the page, which we use only to check fairness. If you leave reminders ticked, we email you up to two of them, and every one has a link to stop them. The shared message stores only which pieces were typed, not who typed them. Your chosen name, avatar and results are public. Your email is seen only by the organiser, and we do not ask for a phone number.</p><p>To have your entry deleted, write to <a href="mailto:events.sbg@gmail.com">events.sbg@gmail.com</a>.</p></section></div>`);
}

/* ---- Pages ---- */
async function route() {
  clean.forEach((stop) => stop()); clean = [];
  const path = location.pathname.replace(/\/$/, "") || "/";
  const pages = { "/": home, "/race": race, "/leaderboard": leaderboard, "/rules": rules, "/words": async () => (await import("./words.js")).default({ main, api, clean, countdown, band, crowd }), "/unsubscribe": stopMail, "/live/practice": () => live("practice"), "/live/final": () => live("final"), "/type/solo": () => type("solo"), "/type/qualify": () => type("qualify"), "/type/practice": () => type("practice"), "/type/final": () => type("final"), "/admin": async () => (await import("./admin.js")).default({ main, api, mine, go, clean }) };
  // Google sends people back to the front page; take them on to their race.
  const back = new URLSearchParams(location.search).get("auth");
  if (path === "/" && back) { history.replaceState(null, "", back === "success" ? "/race" : "/race?auth=failed"); return route(); }
  if (!location.hash) scrollTo(0, 0);
  try { await (pages[path] || (() => show(html`<section><h1>Page not found</h1><div class="row"><a class="btn" href="/">Go to the start</a></div></section>`)))(); if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); } catch (error) {
    show(html`<section class="narrow"><h1>That did not load</h1><p class="err">${error.message || "Something went wrong."}</p><div class="row"><button id="retry">Try again</button></div></section>`); $("#retry").onclick = route;
    dispatchEvent(new Event("start:page")); // nothing more is coming, so leave the start line
    if (!error.status && error.code !== "OFFLINE") console.error(error);
  }
}
route();
