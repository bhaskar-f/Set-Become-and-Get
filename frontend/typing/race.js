/* Typing Race: friends join a room by link and type the same passage.
   The race server decides the passage, the clock and the finishing order (see /race-server). */
(() => {
  const server = (window.JPEDIA_CONFIG && window.JPEDIA_CONFIG.RACE_SERVER_URL) || "";
  const T = (key, values) => (window.SetBGetPageI18n ? window.SetBGetPageI18n.t(key, values) : key);
  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const NAME_STORE = "setbget-race-name";
  const read = (store, key) => { try { return window[store].getItem(key) || ""; } catch { return ""; } };
  const write = (store, key, value) => { try { window[store].setItem(key, value); } catch { /* storage unavailable */ } };
  const randomText = (length, letters) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => letters[n % letters.length]).join("");

  function h(spec, props, ...children) {
    const [tag, ...classes] = spec.split(".");
    const node = document.createElement(tag || "div");
    if (classes.length) node.className = classes.join(" ");
    Object.entries(props || {}).forEach(([name, value]) => {
      if (value === undefined || value === null || value === false) return;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
    return node;
  }

  // A little side-on car, facing the finish.
  function car() {
    const holder = h("span.race-car", { "aria-hidden": "true" });
    holder.innerHTML = '<svg viewBox="0 0 48 24" width="44" height="22"><path class="race-body" d="M2 17v-5l7-2 6-7h15l8 7 7 2q2 1 2 3v2z"/><path class="race-glass" d="M16 5h6v5H12zM25 5h4l6 5H25z"/><circle cx="13" cy="18" r="4.5"/><circle cx="36" cy="18" r="4.5"/></svg>';
    return holder;
  }

  let session = null; // one visit to one room
  const root = () => document.querySelector("#typingRace");
  const link = (code) => `${location.origin}/typing/#race-${code}`;

  function close() {
    if (!session) return;
    session.gone = true;
    clearTimeout(session.retry);
    clearTimeout(session.moveTimer);
    cancelAnimationFrame(session.frame);
    window.removeEventListener("resize", session.resize);
    clearInterval(session.ticker);
    session.socket?.close(1000);
    session = null;
  }

  // ---------- Joining ----------
  function nameForm(code, error) {
    const input = h("input", { id: "raceName", type: "text", maxlength: "16", autocomplete: "nickname", required: true, value: read("localStorage", NAME_STORE) });
    return h("form.ta-sheet.race-join", { onsubmit: (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      write("localStorage", NAME_STORE, name);
      const room = code || randomText(5, LETTERS);
      // replaceState keeps the address in step without starting the view again.
      history.replaceState(null, "", `#race-${room}`);
      enterRoom(room, name);
    } },
      error ? h("p.race-error", { role: "alert" }, T(error)) : null,
      h("label.tool-field", null, h("span", null, T("raceName")), input),
      h("button.tool-action.ta-fire", { type: "submit" }, `${T(code ? "raceJoin" : "raceCreate")} →`));
  }

  function front(code, error) {
    close();
    root().replaceChildren(
      h("a.ta-back", { href: "#arena" }, `← ${T("typingTitle")}`),
      h("div", null, h("h1", { tabindex: "-1" }, T("raceTitle")), h("p.paper-page-lede.ta-lede", null, T(code ? "raceInvited" : "raceLede"))),
      nameForm(code, error),
      h("p.tool-note", null, T("raceNote")));
  }

  // ---------- In a room ----------
  function enterRoom(code, name) {
    close();
    const tokenKey = `setbget-race-${code}`;
    const token = read("sessionStorage", tokenKey) || randomText(24, LETTERS);
    write("sessionStorage", tokenKey, token);
    session = { code, name, token, me: 0, state: null, round: -1, index: 0, startsAt: 0, tries: 0, socket: null, gone: false };
    build();
    connect(session);
  }

  function connect(current) {
    let socket;
    try { socket = new WebSocket(`${server.replace(/\/$/, "")}/room/${current.code}`); } catch { front(current.code, "raceOffline"); return; }
    current.socket = socket;
    socket.addEventListener("open", () => socket.send(JSON.stringify({ t: "join", name: current.name, token: current.token, device: window.matchMedia("(pointer: coarse)").matches ? "phone" : "keyboard" })));
    socket.addEventListener("message", (event) => {
      if (current !== session) return;
      const message = JSON.parse(event.data);
      if (message.t === "you") { current.me = message.id; current.tries = 0; }
      else if (message.t === "error") front(message.error === "name" ? current.code : null, { full: "raceFull", started: "raceStarted", name: "raceNeedName" }[message.error] || "raceOffline");
      else if (message.t === "room") update(message);
      else if (message.t === "at") moved(message);
    });
    socket.addEventListener("close", (event) => {
      if (current !== session || current.gone) return;
      if (event.code === 4000) { front(current.code, "raceElsewhere"); return; }
      current.tries += 1;
      if (current.tries > 4) { front(current.code, "raceOffline"); return; }
      document.querySelector("#raceStatus").textContent = T("raceReconnecting");
      current.retry = setTimeout(() => connect(current), 600 * current.tries);
    });
  }

  const say = (message) => { if (session?.socket?.readyState === WebSocket.OPEN) session.socket.send(JSON.stringify(message)); };

  // The parts are made once and then updated, so the typing box keeps focus while others move.
  function build() {
    const url = link(session.code);
    const invite = `${T("raceInvite")} ${url}`;
    const copy = h("button.ta-outline", { type: "button", onclick: async () => {
      try { await navigator.clipboard.writeText(url); copy.textContent = T("raceCopied"); } catch { window.prompt(T("raceCopy"), url); }
    } }, T("raceCopy"));
    const input = h("input", { id: "raceInput", "aria-label": T("raceType"), type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", readonly: true, "aria-describedby": "raceText" });
    session.input = input;
    session.lanes = new Map();
    session.resize = () => paintAll();
    window.addEventListener("resize", session.resize);
    input.addEventListener("input", () => typed(input));
    input.addEventListener("paste", (event) => event.preventDefault());
    input.addEventListener("drop", (event) => event.preventDefault());
    const held = new Map();
    input.addEventListener("keydown", (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !window.TypingKeys || !(event.key === "Backspace" || event.key.length === 1)) return;
      const index = window.TypingKeys.down(event.key === " " ? "space" : event.key === "Backspace" ? "back" : "key");
      if (index >= 0) held.set(event.code, index);
    });
    input.addEventListener("keyup", (event) => {
      if (!held.has(event.code)) return;
      window.TypingKeys.up(held.get(event.code));
      held.delete(event.code);
    });

    root().replaceChildren(
      h("a.ta-back", { href: "#arena" }, `← ${T("raceLeave")}`),
      h("div.ta-row", null,
        h("div", null, h("h1", { tabindex: "-1" }, T("raceTitle")), h("p.paper-page-lede.ta-lede", { id: "raceStatus", "aria-live": "polite" }, T("raceConnecting"))),
        h("span.paper-stamp.ta-stamp.is-ink", null, `${T("raceRoom")} ${session.code}`)),
      h("section.ta-sheet", { id: "raceShare", hidden: true },
        h("h2.ta-small-title", null, T("raceInviteTitle")),
        h("p.race-link", null, url),
        h("div.race-share", null, copy,
          h("a.ta-outline", { href: `https://wa.me/?text=${encodeURIComponent(invite)}`, target: "_blank", rel: "noopener" }, "WhatsApp"),
          h("a.ta-outline", { href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(T("raceInvite"))}`, target: "_blank", rel: "noopener" }, "Telegram"))),
      h("div.race-sheet", { id: "raceSheet" },
        h("ol.race-track", { id: "raceTrack" }),
        h("span.race-count", { id: "raceCountdown", "aria-hidden": "true" })),
      h("p.race-hint", { id: "raceHint", hidden: true }, T("raceType")),
      h("section.race-report", { id: "raceReport", hidden: true }),
      h("button.tool-action.ta-fire", { type: "button", id: "raceStart", hidden: true, onclick: () => say({ t: "start" }) }, ""),
      h("p.tool-note", null, T("raceNote")));
  }

  const words = () => (session.state?.passage ? session.state.passage.split(" ") : []);

  // Every racer has a lane: their name, and a road with the words on it.
  function lane(racer) {
    const mine = racer.id === session.me;
    const parts = {
      row: h(`li${mine ? ".is-me" : ""}`),
      name: h("strong"),
      tags: h("small"),
      score: h("span.race-score"),
      road: h("div.race-road"),
      car: car(),
      text: h("p.race-words", mine ? { id: "raceText", lang: "en" } : { lang: "en", "aria-hidden": "true" }),
      flag: h("span.race-flag", { "aria-hidden": "true" }),
    };
    parts.road.append(parts.text, parts.car, parts.flag);
    parts.row.append(h("div.race-head", null, h("span.race-who", null, parts.name, parts.tags), parts.score), parts.road);
    if (mine) {
      parts.road.append(session.input);
      // A faint look at the stretch after this one, so you can read ahead.
      parts.next = h("p.race-next", { "aria-hidden": "true" });
      parts.row.append(parts.next);
    }
    return parts;
  }

  // The passage cut into road-sized pieces of whole words, as letter positions [start, end).
  function stretches(list, room) {
    const pieces = [];
    let start = 0;
    let at = 0;
    list.forEach((word) => {
      if (at > start && at + word.length - start > room) { pieces.push([start, at]); start = at; }
      at += word.length + 1;
    });
    if (list.length) pieces.push([start, at - 1]);
    return pieces;
  }

  /*
   * Moves a car (counted in letters) for `seconds` towards `target`. It has momentum, like a damped
   * spring: it picks up and sheds speed gradually, so it keeps rolling between one letter and the next
   * instead of dashing and stopping. `ease` is about how long, in seconds, it takes to catch up.
   */
  function drive(car, target, seconds, ease) {
    const rate = 2 / ease;
    const step = rate * seconds;
    const fade = 1 / (1 + step + 0.48 * step * step + 0.235 * step * step * step);
    const gap = car.shown - target;
    const push = (car.speed + rate * gap) * seconds;
    let shown = target + (gap + push) * fade;
    let speed = (car.speed - rate * push) * fade;
    // Never past the letter that has been typed, and never backwards.
    if (shown >= target - 0.01) { shown = target; speed = 0; }
    car.shown = Math.max(car.shown, shown);
    car.speed = Math.max(0, speed);
  }

  /*
   * The words stay where they are and the car drives through them. A road holds one stretch
   * of the passage; when the car reaches its end, the next stretch is laid and it carries on.
   * This works out where the car should get to; `animate` takes it there.
   */
  function paintLane(racer) {
    const parts = session.lanes.get(racer.id);
    const state = session.state;
    const list = words();
    const mine = racer.id === session.me;
    const live = mine ? session.mine : session.others.get(racer.id);
    const index = mine ? session.index : racer.words;
    const racing = state.phase === "countdown" || state.phase === "racing";
    const driving = racing && !racer.finishedAt && index < list.length;

    parts.row.classList.toggle("is-away", racer.away);
    parts.name.textContent = racer.place ? `${racer.place}. ${racer.name}` : racer.name;
    parts.tags.textContent = [mine ? T("raceYou") : null, T(racer.device === "phone" ? "racePhone" : "raceKeyboard"), racer.away ? T("raceAway") : null].filter(Boolean).join(" · ");
    parts.score.textContent = state.phase === "lobby" ? ""
      : [`${racer.wpm} ${T("wpm")}`, driving ? T("raceLeft", { n: list.length - index }) : null,
        state.phase === "finished" ? (racer.finishedAt ? T("raceSeconds", { n: (racer.finishedAt / 1000).toFixed(1) }) : T("raceUnfinished")) : null].filter(Boolean).join(" · ");
    parts.road.classList.toggle("is-driving", driving);

    if (!driving) {
      parts.target = null;
      parts.shown = 0;
      parts.speed = 0;
      parts.pieces = null;
      parts.drawn = "";
      parts.text.replaceChildren();
      if (parts.next) parts.next.textContent = "";
      const done = racer.finishedAt ? 1 : (list.length && state.phase !== "lobby" ? index / list.length : 0);
      parts.car.style.left = `calc((100% - 62px) * ${done})`;
      return;
    }
    // How many letters fit between the start of the road and its end, in this lane's type size.
    const size = `${state.round}:${parts.road.clientWidth}`;
    if (!parts.pieces || parts.size !== size) {
      parts.size = size;
      parts.text.textContent = "0000000000";
      const ruler = document.createRange();
      ruler.selectNodeContents(parts.text);
      parts.letter = ruler.getBoundingClientRect().width / 10 || 10;
      parts.pieces = stretches(list, Math.max(10, Math.floor((parts.road.clientWidth - 72) / parts.letter)));
      parts.drawn = "";
      parts.first = null;
    }

    const start = list.slice(0, index).reduce((sum, word) => sum + word.length + 1, 0);
    const word = list[index];
    const current = live?.index === index;
    parts.passage = state.passage;
    parts.wordEnd = start + word.length;
    parts.wrong = current ? live.wrong : 0;
    parts.target = start + Math.min(current ? live.chars : 0, word.length);
    // A new race, or joining part-way, starts the car where it belongs.
    if (parts.round !== state.round) { parts.round = state.round; parts.shown = parts.target; parts.speed = 0; }
    // Your own car keeps close behind your fingers; others are smoothed over the gaps between updates.
    parts.ease = mine ? 0.28 : 0.55;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) parts.shown = parts.target;
    parts.shown = Math.min(parts.shown, parts.target);
    draw(parts);
    animate();
  }

  // Letters disappear as the front of the car passes over them.
  function draw(parts) {
    const eaten = Math.floor(parts.shown + 0.001);
    const piece = parts.pieces.find(([, end]) => eaten < end) || parts.pieces[parts.pieces.length - 1];
    const [first, end] = piece;
    // New words fade in as the car comes back to the start of the road.
    if (parts.first !== first) {
      if (parts.first !== null && parts.first !== undefined) {
        parts.road.classList.remove("is-fresh");
        void parts.road.offsetWidth;
        parts.road.classList.add("is-fresh");
      }
      parts.first = first;
    }
    parts.car.style.left = `${Math.max(0, parts.shown - first) * parts.letter}px`;
    const arrived = parts.shown >= parts.target;
    const key = `${first}:${eaten}:${arrived ? parts.wrong : 0}:${parts.wordEnd}`;
    if (key === parts.drawn) return;
    parts.drawn = key;
    const stretch = parts.passage.slice(first, end);
    const from = Math.max(0, eaten - first);
    const wrong = arrived ? parts.wrong : 0;
    const wordEnd = Math.max(from + wrong, parts.wordEnd - first);
    parts.text.replaceChildren(
      h("span.is-eaten", null, stretch.slice(0, from)),
      h("span.is-wrong", null, stretch.slice(from, from + wrong)),
      h("span.is-now", null, stretch.slice(from + wrong, wordEnd)),
      stretch.slice(wordEnd));
    if (parts.next) parts.next.textContent = parts.passage.slice(end, end + 40).trim();
  }

  function animate() {
    if (session.frame) return;
    let before = performance.now();
    const step = (now) => {
      if (!session) return;
      const seconds = Math.min(0.05, Math.max(0, (now - before) / 1000));
      before = now;
      let moving = false;
      session.lanes.forEach((parts) => {
        if (parts.target === null || parts.target === undefined || parts.shown >= parts.target) return;
        drive(parts, parts.target, seconds, parts.ease);
        draw(parts);
        if (parts.shown < parts.target) moving = true;
      });
      session.frame = moving ? requestAnimationFrame(step) : 0;
    };
    session.frame = requestAnimationFrame(step);
  }

  const paintAll = () => session?.state?.racers.forEach((racer) => { if (session.lanes.has(racer.id)) paintLane(racer); });

  function moved(message) {
    session.others.set(message.id, message);
    const racer = session.state?.racers.find((item) => item.id === message.id);
    if (racer && session.lanes.has(racer.id)) paintLane(racer);
  }

  // Tells the others where you are, at most about three times a second.
  function shareMove() {
    if (session.moveTimer) return;
    session.moveTimer = setTimeout(() => {
      if (!session) return;
      session.moveTimer = 0;
      const key = `${session.mine.index}:${session.mine.chars}:${session.mine.wrong}`;
      if (key === session.sent || !session.state) return;
      session.sent = key;
      say({ t: "at", round: session.state.round, ...session.mine });
    }, 320);
  }

  function typed(input) {
    if (!session?.state || input.readOnly) return;
    const list = words();
    let value = input.value.replace(/\u00a0/g, " ");
    // Count each newly typed letter that is wrong, even if it is rubbed out afterwards.
    const wanted = `${list[session.index] || ""} `;
    let kept = 0;
    while (kept < value.length && value[kept] === session.typed[kept]) kept += 1;
    for (let i = kept; i < value.length && i < wanted.length; i++) {
      if (value[i] === wanted[i]) continue;
      session.errors += 1;
      const key = wanted[i] === " " ? "␣" : wanted[i].toUpperCase();
      session.missed[key] = (session.missed[key] || 0) + 1;
    }
    // A word counts only when it is exactly right; the last one needs no space after it.
    while (session.index < list.length) {
      const target = list[session.index];
      const last = session.index === list.length - 1;
      if (!(value.startsWith(`${target} `) || (last && value === target))) break;
      say({ t: "word", index: session.index, text: target, round: session.state.round, errors: session.errors });
      session.index += 1;
      value = value.slice(target.length + 1);
    }
    if (value !== input.value) input.value = value;
    session.typed = value;
    const word = list[session.index] || "";
    let chars = 0;
    while (chars < value.length && value[chars] === word[chars]) chars += 1;
    session.mine = { index: session.index, chars, wrong: Math.min(value.length - chars, 8) };
    const me = session.state.racers.find((racer) => racer.id === session.me);
    if (me) paintLane(me);
    if (word) shareMove();
  }

  function countdown() {
    const status = document.querySelector("#raceStatus");
    const big = document.querySelector("#raceCountdown");
    const tick = () => {
      const wait = session.startsAt - performance.now();
      const number = wait > 0 ? String(Math.ceil(wait / 1000)) : "";
      if (big.textContent !== number) big.replaceChildren(...(number ? [h("span", null, number)] : []));
      if (wait > 0) { status.textContent = T("raceGetReady", { n: Math.ceil(wait / 1000) }); return; }
      clearInterval(session.ticker);
      status.textContent = T("raceGo");
      session.input.readOnly = false;
      session.input.focus({ preventScroll: true });
    };
    clearInterval(session.ticker);
    session.ticker = setInterval(tick, 100);
    tick();
  }

  const place = (n) => T(`racePlace${Math.min(n, 4)}`, { n });
  const seconds = (racer) => (racer.finishedAt ? T("raceSeconds", { n: (racer.finishedAt / 1000).toFixed(1) }) : T("raceUnfinished"));
  const percent = (value) => (value === null || value === undefined ? "—" : `${value}%`);

  async function share(button, me, total) {
    const text = `${T("raceShareText", { p: place(me.place), t: total, w: me.wpm, a: percent(me.accuracy) })} ${location.origin}/typing/#race`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); button.textContent = T("raceCopiedResult"); }
    } catch { /* the share sheet was closed */ }
  }

  // Your own result slip, and how everyone did.
  function report(state, me) {
    const box = document.querySelector("#raceReport");
    const over = state.phase === "finished";
    box.hidden = !me || !(over || (state.phase === "racing" && me.finishedAt));
    if (box.hidden) { box.replaceChildren(); return; }
    const ordered = [...state.racers].sort((a, b) => (a.place || 99) - (b.place || 99));
    const total = state.racers.length;
    const leader = ordered.find((racer) => racer.finishedAt);
    const gap = me.finishedAt && leader && leader.id !== me.id ? (me.finishedAt - leader.finishedAt) / 1000 : 0;
    const missed = Object.keys(session.missed || {}).sort((a, b) => session.missed[b] - session.missed[a]).slice(0, 4);
    const shareButton = h("button.ta-outline", { type: "button", onclick: (event) => share(event.currentTarget, me, total) }, T("raceShareResult"));
    box.replaceChildren(
      h("div.race-slip", null,
        h("span.tool-result-label", null, `${T("raceCard")} · ${T("raceRoom")} ${session.code}`),
        h("div.ta-row", null,
          h("p.race-place", null, h("strong", null, me.place ? place(me.place) : "—"), ` ${T("raceOf", { t: total })}`),
          h("span.paper-stamp.ta-stamp", null, T(!me.finishedAt ? "raceStampDnf" : me.place === 1 ? "raceStampWon" : "raceStampDone"))),
        h("div.race-facts", null,
          [[T("wpm"), String(me.wpm)], [T("accuracyLabel"), percent(me.accuracy)], [T("time"), me.finishedAt ? seconds(me) : "—"], [T("errors"), me.errors === null || me.errors === undefined ? "—" : String(me.errors)]]
            .map(([label, value]) => h("div.ta-stat", null, h("span", null, label), h("strong", null, value)))),
        gap ? h("p.race-note", null, T("raceBehind", { n: gap.toFixed(1), name: leader.name })) : null,
        missed.length
          ? h("p.ta-practise", null, h("span", null, T("missedOn")), h("span.ta-keys.is-small", null, missed.map((key) => h("kbd", null, key))))
          : h("p.race-note", null, T("nothingToPractise")),
        h("div.race-share", null, shareButton, h("a.ta-outline", { href: "#" }, T("racePractise")))),
      h("div.ta-sheet", null,
        h("h2.ta-small-title", null, T("raceReportTitle")),
        h("table.race-table", null,
          h("thead", null, h("tr", null, ["#", T("raceRacer"), T("wpm"), T("accuracyLabel"), T("time")].map((label) => h("th", { scope: "col" }, label)))),
          h("tbody", null, ordered.map((racer) => h(`tr${racer.id === me.id ? ".is-me" : ""}`, null,
            [racer.place || "…", racer.name, racer.wpm, percent(racer.accuracy), racer.finishedAt ? seconds(racer) : over ? T("raceUnfinished") : "…"].map((value) => h("td", null, String(value)))))))));
  }

  function update(state) {
    const previous = session.state;
    session.state = state;
    const me = state.racers.find((racer) => racer.id === session.me);
    const input = session.input;
    const racing = state.phase === "countdown" || state.phase === "racing";
    const newRound = racing && state.round !== session.round;

    if (newRound) {
      // Rejoining part-way carries on from the last word the server accepted.
      session.round = state.round;
      session.index = me?.words || 0;
      session.errors = me?.errors || 0;
      session.missed = {};
      session.typed = "";
      session.mine = { index: session.index, chars: 0, wrong: 0 };
      session.others = new Map();
      session.sent = "";
      session.startsAt = performance.now() + state.startsIn;
      input.value = "";
      input.readOnly = true;
    }
    session.others ||= new Map();

    document.querySelector("#raceShare").hidden = state.phase !== "lobby";
    document.querySelector("#raceHint").hidden = !racing || Boolean(me?.finishedAt);

    // Your lane comes first while racing, so it stays in view above a phone keyboard.
    const ordered = [...state.racers].sort(state.phase === "finished"
      ? (a, b) => a.place - b.place
      : (a, b) => (b.id === session.me) - (a.id === session.me));
    const track = document.querySelector("#raceTrack");
    ordered.forEach((racer) => { if (!session.lanes.has(racer.id)) session.lanes.set(racer.id, lane(racer)); });
    const rows = ordered.map((racer) => session.lanes.get(racer.id).row);
    // Rows are only moved when the order really changes, because moving one drops the keyboard.
    if (rows.length !== track.children.length || rows.some((row, i) => track.children[i] !== row)) track.replaceChildren(...rows);
    // Once it is over, the report takes the place of the track.
    document.querySelector("#raceSheet").hidden = state.phase === "finished";
    paintAll();
    report(state, me);

    if (racing) {
      if (newRound) {
        document.querySelector("#raceSheet").scrollIntoView({ block: "start" });
        input.focus({ preventScroll: true });
        countdown();
      }
      if (me?.finishedAt) {
        clearInterval(session.ticker);
        document.querySelector("#raceCountdown").textContent = "";
        input.readOnly = true;
        document.querySelector("#raceStatus").textContent = T("raceWaitOthers", { n: me.place });
      }
    } else {
      clearInterval(session.ticker);
      document.querySelector("#raceCountdown").textContent = "";
      input.readOnly = true;
      document.querySelector("#raceStatus").textContent = state.phase === "finished"
        ? (me?.place ? T("raceResult", { n: me.place, t: state.racers.length }) : T("raceOver"))
        : T("raceWaiting", { n: state.racers.length });
    }

    const start = document.querySelector("#raceStart");
    const host = state.host === session.me;
    const enough = state.racers.filter((racer) => !racer.away).length >= 2;
    start.hidden = racing;
    start.disabled = !host || !enough;
    start.textContent = !host ? T("raceHostStarts") : !enough ? T("raceNeedTwo") : T(state.phase === "finished" ? "raceAgain" : "raceStartButton");
    if (previous?.phase !== state.phase && state.phase === "finished") window.scrollTo({ top: 0 });
  }

  window.TypingRace = {
    // Exposed for the tests.
    motion: { stretches, drive },
    available: /^wss?:\/\//.test(server),
    // `code` is empty when the visitor wants a new room.
    enter(code) {
      if (session && session.code === code) return;
      front(code);
    },
    leave() {
      close();
      root()?.replaceChildren();
    },
  };
})();
