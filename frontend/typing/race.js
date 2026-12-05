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
  function car(percent) {
    const holder = h("span.race-car", { style: `left:${percent}%;transform:translateX(-${percent}%)`, "aria-hidden": "true" });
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
    const input = h("input", { id: "raceInput", type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", readonly: true, "aria-describedby": "raceText" });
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
      h("ol.race-track", { id: "raceTrack" }),
      h("div.race-play", { id: "racePlay", hidden: true },
        h("div.typing-paper", null, h("p.race-text", { id: "raceText", lang: "en" })),
        h("label.tool-field.typing-input", null, h("span", null, T("raceType")), input)),
      h("button.tool-action.ta-fire", { type: "button", id: "raceStart", hidden: true, onclick: () => say({ t: "start" }) }, ""),
      h("p.tool-note", null, T("raceNote")));
  }

  const words = () => (session.state?.passage ? session.state.passage.split(" ") : []);

  function paintText(wrong = false) {
    const nodes = words().map((word, i) => h(i < session.index ? "span.is-done" : i === session.index ? `span.is-now${wrong ? ".is-wrong" : ""}` : "span", null, word));
    document.querySelector("#raceText").replaceChildren(...nodes.flatMap((node) => [node, " "]));
  }

  function typed(input) {
    if (!session?.state || input.readOnly) return;
    const list = words();
    let value = input.value.replace(/ /g, " ");
    // A word counts only when it is exactly right; the last one needs no space after it.
    while (session.index < list.length) {
      const target = list[session.index];
      const last = session.index === list.length - 1;
      if (!(value.startsWith(`${target} `) || (last && value === target))) break;
      say({ t: "word", index: session.index, text: target, round: session.state.round });
      session.index += 1;
      value = value.slice(target.length + 1);
    }
    if (value !== input.value) input.value = value;
    paintText(!(list[session.index] || "").startsWith(value));
  }

  function countdown() {
    const status = document.querySelector("#raceStatus");
    const input = document.querySelector("#raceInput");
    const tick = () => {
      const wait = session.startsAt - performance.now();
      if (wait > 0) { status.textContent = T("raceGetReady", { n: Math.ceil(wait / 1000) }); return; }
      clearInterval(session.ticker);
      status.textContent = T("raceGo");
      input.readOnly = false;
      input.focus({ preventScroll: true });
    };
    clearInterval(session.ticker);
    session.ticker = setInterval(tick, 100);
    tick();
  }

  function update(state) {
    const previous = session.state;
    session.state = state;
    const me = state.racers.find((racer) => racer.id === session.me);
    const input = document.querySelector("#raceInput");
    const racing = state.phase === "countdown" || state.phase === "racing";
    const total = state.passage ? state.passage.split(" ").length : 0;
    const newRound = state.round !== session.round;

    document.querySelector("#raceShare").hidden = state.phase !== "lobby";
    document.querySelector("#racePlay").hidden = !racing || Boolean(me?.finishedAt);

    const ordered = state.phase === "finished" ? [...state.racers].sort((a, b) => a.place - b.place) : state.racers;
    const track = document.querySelector("#raceTrack");
    const before = new Map([...track.children].map((row) => [row.dataset.id, row.querySelector(".race-car").getAttribute("style")]));
    track.replaceChildren(...ordered.map((racer) => h(`li${racer.id === session.me ? ".is-me" : ""}${racer.away ? ".is-away" : ""}`, { "data-id": String(racer.id) },
      h("span.race-who", null,
        h("strong", null, racer.place ? `${racer.place}. ${racer.name}` : racer.name),
        h("small", null, [racer.id === session.me ? T("raceYou") : null, T(racer.device === "phone" ? "racePhone" : "raceKeyboard"), racer.away ? T("raceAway") : null].filter(Boolean).join(" · "))),
      h("span.race-lane", null, car(total ? Math.round((racer.words / total) * 100) : 0), h("span.race-flag", { "aria-hidden": "true" })),
      h("span.race-speed", null, state.phase === "lobby" ? "" : `${racer.wpm} ${T("wpm")}`,
        state.phase === "finished" ? h("small", null, racer.finishedAt ? T("raceSeconds", { n: (racer.finishedAt / 1000).toFixed(1) }) : T("raceUnfinished")) : null))));

    [...track.children].forEach((row) => {
      const element = row.querySelector(".race-car");
      const old = before.get(row.dataset.id);
      const next = element.getAttribute("style");
      if (!old || old === next || newRound) return;
      element.setAttribute("style", old);
      void element.offsetWidth;
      element.setAttribute("style", next);
    });

    if (racing) {
      if (newRound) {
        // Rejoining part-way carries on from the last word the server accepted.
        session.round = state.round;
        session.index = me?.words || 0;
        session.startsAt = performance.now() + state.startsIn;
        input.value = "";
        input.readOnly = true;
        paintText();
        countdown();
        document.querySelector("#raceInput").focus({ preventScroll: true });
      }
      if (me?.finishedAt) {
        clearInterval(session.ticker);
        document.querySelector("#raceStatus").textContent = T("raceWaitOthers", { n: me.place });
      }
    } else {
      clearInterval(session.ticker);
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
