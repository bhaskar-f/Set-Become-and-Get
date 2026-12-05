/* Typing Academy: home, stages, lessons, results and progress, all under /typing/.
   Views are chosen by the address after "#", so the back button and swipe-back work.
   Everything a learner does is saved on their own device. */
(() => {
  const { STAGES, PASS_ACCURACY, TEST_ACCURACY, TEST_SPEED } = window.TypingCourse;
  const STORE = "setbget-typing-academy";
  const BEST_STORE = "setbget-typing-best";
  const HISTORY_LIMIT = 100;

  const $ = (selector) => document.querySelector(selector);
  const T = (key, values) => (window.SetBGetPageI18n ? window.SetBGetPageI18n.t(key, values) : key);
  const two = (n) => String(n).padStart(2, "0");
  const clockText = (seconds) => `${two(Math.floor(seconds / 60))}:${two(Math.floor(seconds % 60))}`;

  // Small element builder: h("a.card", { href }, "text", child)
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
  const ICONS = {
    lock: '<rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>',
    play: '<path d="M8 5l12 7-12 7z" fill="currentColor"/>',
    pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/>',
    check: '<path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    page: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "ta-icon");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[name];
    return svg;
  }

  // ---------- Saved progress ----------
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      if (saved && typeof saved === "object") return { done: saved.done || {}, history: Array.isArray(saved.history) ? saved.history : [] };
    } catch { /* nothing saved, or storage unavailable */ }
    return { done: {}, history: [] };
  }
  let data = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(data)); } catch { /* storage unavailable */ } };
  const record = (entry) => {
    data.history.unshift({ at: Date.now(), ...entry });
    data.history.length = Math.min(data.history.length, HISTORY_LIMIT);
    save();
  };

  const isDone = (s, l) => Boolean(data.done[`${STAGES[s].id}-${l}`]);
  const doneIn = (s) => STAGES[s].lessons.filter((_, l) => isDone(s, l)).length;
  const stageDone = (s) => doneIn(s) === STAGES[s].lessons.length;
  const stageOpen = (s) => s === 0 || stageDone(s - 1);
  const lessonOpen = (s, l) => stageOpen(s) && (l === 0 || isDone(s, l - 1));
  // The first lesson not yet completed, or null when the course is finished.
  function nextLesson() {
    for (let s = 0; s < STAGES.length; s++)
      for (let l = 0; l < STAGES[s].lessons.length; l++)
        if (!isDone(s, l)) return { s, l };
    return null;
  }
  const lessonHref = (s, l) => `#lesson-${s + 1}-${l + 1}`;
  const stageHref = (s) => `#stage-${s + 1}`;
  const stageName = (s) => T(`stage_${STAGES[s].id}`);

  // ---------- Shared pieces ----------
  const keycaps = (keys, className = "") => h(`span.ta-keys${className}`, { "aria-hidden": "true" }, keys.map((key) => h("kbd", null, key)));
  const stamp = (text, extra = "") => h(`span.paper-stamp.ta-stamp${extra}`, null, text);
  const back = (href, text) => h("a.ta-back", { href }, `← ${text}`);
  const bar = (value, total) => h("span.ta-bar", { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-valuenow": String(value), "aria-label": T("lessonsDone", { n: value, t: total }) },
    h("span", { style: `width:${total ? (value / total) * 100 : 0}%` }));
  const stat = (label, value, id) => h("div.ta-stat", null, h("span", null, label), h("strong", { id }, value));
  const heading = (title, lede) => h("div", null, h("h1", { tabindex: "-1" }, title), lede ? h("p.paper-page-lede.ta-lede", null, lede) : null);

  // ---------- Academy home ----------
  function home() {
    const next = nextLesson();
    const started = Object.keys(data.done).length > 0;
    const title = T("heroTitle");
    const mark = T("heroMark");
    const at = title.indexOf(mark);
    const hero = h("section.ta-hero", null,
      h("div", null,
        h("p.ta-eyebrow", null, T("academyEyebrow")),
        h("h1", { tabindex: "-1" }, at < 0 ? title : [title.slice(0, at), h("mark", null, mark), title.slice(at + mark.length)]),
        h("p.ta-lede", null, T("heroLede"))),
      next
        ? h("a.ta-first", { href: lessonHref(next.s, next.l) },
          h("span.ta-eyebrow", null, T(started ? "heroNext" : "heroFirst")),
          h("strong", null, T(STAGES[next.s].lessons[next.l].title)),
          STAGES[next.s].preview.length ? keycaps(STAGES[next.s].preview) : null,
          stamp(T(started ? "stampContinue" : "stampStart")))
        : h("a.ta-first", { href: "#arena" },
          h("span.ta-eyebrow", null, T("heroDone")),
          h("strong", null, T("heroDoneText")),
          stamp(T("stampDone"))));

    const cards = STAGES.map((item, s) => {
      const open = stageOpen(s);
      const body = [
        h("span.ta-number", null, two(s + 1)),
        h("strong", null, stageName(s)),
        item.preview.length ? keycaps(item.preview, ".is-small") : h("span.ta-keys", null, icon("page")),
        open
          ? h("span.ta-foot", null, h("span", null, T("lessonsDone", { n: doneIn(s), t: item.lessons.length })), bar(doneIn(s), item.lessons.length))
          : h("span.ta-foot.is-locked", null, h("span", null, icon("lock"), ` ${T("lockedUntil", { n: two(s) })}`)),
        stageDone(s) ? stamp(T("stampDone"), ".is-ink") : (next && next.s === s ? stamp(T("stampNext")) : null),
      ];
      return h("li", null, open ? h("a.ta-card", { href: stageHref(s) }, body) : h("div.ta-card.is-locked", null, body));
    });

    return [
      hero,
      h("section.ta-path", null,
        h("div.ta-row", null,
          h("div", null, h("h2", null, T("pathTitle")), h("p.ta-lede", null, T("pathLede")))),
        h("ol.ta-cards", null, cards)),
      h("p.tool-note", null, T("academyNote")),
    ];
  }

  // ---------- Stage overview ----------
  function stageView(s) {
    const item = STAGES[s];
    const rows = item.lessons.map((entry, l) => {
      const open = lessonOpen(s, l);
      const done = isDone(s, l);
      const current = open && !done;
      const body = [
        h("span.ta-dot", null, icon(done ? "check" : open ? "play" : "lock")),
        h("span.ta-lesson-no", null, T("lessonNumber", { n: l + 1 })),
        h("span.ta-lesson-text", null, h("strong", null, T(entry.title)), h("span", null, T(`${entry.title}_about`))),
        open ? h("span.ta-go", null, T(done ? "again" : "start")) : h("span.visually-hidden", null, T("locked")),
      ];
      return h("li", null, open
        ? h(`a.ta-lesson${current ? ".is-current" : ""}${done ? ".is-done" : ""}`, { href: lessonHref(s, l) }, body)
        : h("div.ta-lesson.is-locked", null, body));
    });
    return [
      back("#", T("academy")),
      h("div.ta-row", null, heading(`${two(s + 1)}. ${stageName(s)}`, T(`stage_${item.id}_about`)), stamp(`${T("stage")} ${two(s + 1)}`)),
      h("section.ta-sheet", null,
        h("div.ta-row", null, h("h2.ta-small-title", null, T("stageProgress")), h("span", null, T("lessonsDone", { n: doneIn(s), t: item.lessons.length }))),
        bar(doneIn(s), item.lessons.length)),
      h("ol.ta-lessons", null, rows),
    ];
  }

  // ---------- Lesson ----------
  const KEY_ROWS = ["1234567890-=", "qwertyuiop", "asdfghjkl;'", "zxcvbnm,./"];
  const SHIFTED = { "!": "1", "@": "2", "#": "3", $: "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0", _: "-", "+": "=", "?": "/", '"': "'", ":": ";", "<": ",", ">": "." };
  const FINGERS = [["fingerLeftLittle", "1qaz"], ["fingerLeftRing", "2wsx"], ["fingerLeftMiddle", "3edc"], ["fingerLeftIndex", "45rtfgvb"],
    ["fingerRightIndex", "67yuhjnm"], ["fingerRightMiddle", "8ik,"], ["fingerRightRing", "9ol."], ["fingerRightLittle", "0-=p;'/"]];
  const keyFor = (character) => {
    if (character === " ") return { key: " ", shift: false };
    if (SHIFTED[character]) return { key: SHIFTED[character], shift: true };
    const lower = character.toLowerCase();
    return { key: lower, shift: character !== lower };
  };
  const fingerFor = (key) => (key === " " ? "fingerThumb" : (FINGERS.find(([, keys]) => keys.includes(key)) || [])[0]);

  // Where each fingertip sits on the hand picture, as percentages across and down.
  const TIPS = {
    fingerLeftLittle: [[19.7, 38.5]], fingerLeftRing: [[25.2, 30]], fingerLeftMiddle: [[30.3, 26.5]], fingerLeftIndex: [[36.2, 31.5]],
    fingerRightIndex: [[55.9, 35.5]], fingerRightMiddle: [[61.2, 27.8]], fingerRightRing: [[66.6, 29.8]], fingerRightLittle: [[73.1, 36]],
    fingerThumb: [[46.9, 68], [48.5, 73.5]],
    shiftLeft: [[19.7, 38.5]], shiftRight: [[73.1, 36]],
  };
  const GUIDE_STORE = "setbget-typing-hands";
  const guideWanted = () => { try { return localStorage.getItem(GUIDE_STORE) !== "off"; } catch { return true; } };
  function handGuide() {
    const figure = h("figure.ta-hands", { id: "taHands" },
      h("span.ta-hands-picture", null,
        h("img", { src: "/typing/hands.jpg", width: "1128", height: "635", alt: T("handsAlt") }),
        h("span.ta-tip", { "data-tip": "0", hidden: true }),
        h("span.ta-tip", { "data-tip": "1", hidden: true })),
      h("figcaption", null,
        h("a", { href: "https://commons.wikimedia.org/wiki/File:Hands_position_on_a_keyboard.jpg", target: "_blank", rel: "noopener" }, T("handsCredit")),
        " · ",
        h("a", { href: "https://creativecommons.org/licenses/by-sa/4.0/", target: "_blank", rel: "noopener" }, "CC BY-SA 4.0")));
    figure.hidden = !guideWanted();
    return figure;
  }
  // Rings the finger to use; capitals also ring the little finger that holds Shift on the other hand.
  function showFinger(finger, shift) {
    let places = (finger && TIPS[finger]) || [];
    if (shift && finger) places = [places[0], TIPS[finger.startsWith("fingerLeft") ? "shiftRight" : "shiftLeft"][0]];
    document.querySelectorAll(".ta-tip").forEach((dot, i) => {
      dot.hidden = !places[i];
      if (places[i]) { dot.style.left = `${places[i][0]}%`; dot.style.top = `${places[i][1]}%`; }
    });
  }

  let run = null; // the lesson being typed
  let ticker = null;

  function stopLesson() {
    clearInterval(ticker);
    ticker = null;
    run = null;
  }
  const elapsed = () => (run.since ? run.banked + (performance.now() - run.since) / 1000 : run.banked);
  const speed = () => (run.keys ? Math.round(run.right / 5 / (Math.max(elapsed(), 3) / 60)) : 0);
  const accuracy = () => (run.keys ? Math.round((run.right / run.keys) * 100) : 100);

  function keyboard(item, parts) {
    const used = new Set(parts.join("").split("").map((c) => keyFor(c).key));
    const learnt = new Set(item.focus.split("").map((c) => keyFor(c).key));
    const rows = KEY_ROWS.map((row, index) => {
      if (index === 0 && ![...row].some((key) => used.has(key))) return null;
      // Punctuation keys at the ends of the rows appear only when the lesson uses them.
      const keys = [...row].filter((key) => index === 0 || /[a-z;]/.test(key) || used.has(key));
      return h("div.ta-kb-row", null, keys.map((key) => h(`kbd${learnt.has(key) ? ".is-learning" : ""}`, { "data-key": key }, key.toUpperCase())));
    });
    return h("div.ta-keyboard", { "aria-hidden": "true" }, rows,
      h("div.ta-kb-row", null, h("kbd.is-wide", { "data-key": "shift" }, "Shift"), h("kbd.is-space", { "data-key": " " }, T("spaceKey"))));
  }

  function paintLesson() {
    const text = run.parts[run.part];
    const nodes = [];
    // Words stay whole when the line wraps.
    let word = h("span.ta-word");
    [...text].forEach((character, i) => {
      const letter = h("span", null, character === " " ? " " : character);
      if (i < run.at) letter.className = "is-typed";
      if (i === run.at) letter.className = run.wrong ? "is-caret is-wrong" : "is-caret";
      word.append(letter);
      if (character === " ") { nodes.push(word, document.createElement("wbr")); word = h("span.ta-word"); }
    });
    nodes.push(word);
    $("#taText").replaceChildren(...nodes);
    $("#taPart").textContent = `${run.part + 1} / ${run.parts.length}`;

    const expected = text[run.at];
    const need = expected === undefined ? null : keyFor(expected);
    document.querySelectorAll(".ta-keyboard kbd").forEach((cap) => {
      cap.classList.toggle("is-next", Boolean(need) && (cap.dataset.key === need.key || (need.shift && cap.dataset.key === "shift")));
    });
    const finger = need && fingerFor(need.key);
    showFinger(finger, Boolean(need?.shift));
    $("#taFinger").textContent = finger ? `${T(finger)}${need.shift ? ` + ${T("holdShift")}` : ""}` : "";
  }
  function paintStats() {
    if (!run) return;
    $("#taTime").textContent = clockText(elapsed());
    $("#taWpm").textContent = speed();
    $("#taAcc").textContent = `${accuracy()}%`;
  }

  function type(character) {
    if (!run || run.paused || run.finished) return;
    const expected = run.parts[run.part][run.at];
    const now = performance.now();
    if (!run.since) {
      run.since = now;
      ticker = setInterval(paintStats, 250);
    }
    run.keys += 1;
    if (character !== expected) {
      // The cursor waits for the right key, so fingers learn the correct movement.
      run.errors += 1;
      run.wrong = true;
      const key = expected === " " ? "␣" : expected;
      run.missed[key] = (run.missed[key] || 0) + 1;
    } else {
      run.right += 1;
      if (run.lastAt && !run.wrong && expected !== " ") {
        const slot = run.timing[expected] || (run.timing[expected] = { total: 0, count: 0 });
        slot.total += Math.min(now - run.lastAt, 3000);
        slot.count += 1;
      }
      run.lastAt = now;
      run.wrong = false;
      run.at += 1;
      if (run.at >= run.parts[run.part].length) {
        run.part += 1;
        run.at = 0;
        run.lastAt = 0;
        if (run.part >= run.parts.length) { finishLesson(); return; }
      }
    }
    paintLesson();
    paintStats();
  }

  function setPaused(paused) {
    if (!run || run.finished) return;
    if (paused && run.since) { run.banked = elapsed(); run.since = 0; clearInterval(ticker); }
    if (!paused && run.paused && run.keys) { run.since = performance.now(); ticker = setInterval(paintStats, 250); }
    run.paused = paused;
    run.lastAt = 0;
    const button = $("#taPause");
    button.replaceChildren(icon(paused ? "play" : "pause"));
    button.setAttribute("aria-label", T(paused ? "resume" : "pause"));
    $("#taPaper").classList.toggle("is-paused", paused);
    if (!paused) $("#taInput").focus({ preventScroll: true });
  }

  function lessonView(s, l) {
    const item = STAGES[s];
    const entry = item.lessons[l];
    run = { s, l, parts: entry.parts, part: 0, at: 0, keys: 0, right: 0, errors: 0, missed: {}, timing: {}, banked: 0, since: 0, lastAt: 0, wrong: false, paused: false, finished: false };

    const input = h("input", { id: "taInput", type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": T("typeHereLesson"), "aria-describedby": "taText" });
    // Phone keyboards may rewrite the whole box, so only what is new since last time is typed.
    let seen = "";
    let heard = false;
    let composing = false;
    const held = new Map();
    input.addEventListener("input", () => {
      const value = input.value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/ /g, " ");
      let same = 0;
      while (same < value.length && same < seen.length && value[same] === seen[same]) same += 1;
      const added = value.slice(same);
      seen = value;
      if (added && !heard) window.TypingKeys?.tap("key");
      heard = false;
      [...added].forEach(type);
      if (!composing && (value.endsWith(" ") || value.length > 40)) { input.value = ""; seen = ""; }
    });
    input.addEventListener("compositionstart", () => { composing = true; });
    input.addEventListener("compositionend", () => { composing = false; });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); show(); return; }
      if (event.ctrlKey || event.metaKey || event.altKey || !event.key || event.key.length !== 1) return;
      heard = true;
      if (event.repeat || !window.TypingKeys) return;
      const index = window.TypingKeys.down(event.key === " " ? "space" : "key");
      if (index >= 0) held.set(event.code, index);
    });
    input.addEventListener("keyup", (event) => {
      if (!held.has(event.code)) return;
      window.TypingKeys.up(held.get(event.code));
      held.delete(event.code);
    });
    input.addEventListener("paste", (event) => event.preventDefault());
    input.addEventListener("drop", (event) => event.preventDefault());

    return [
      back(stageHref(s), stageName(s)),
      h("div.ta-row", null,
        heading(T(entry.title), T(`${entry.title}_about`)),
        h("p.ta-part", null, h("strong", { id: "taPart" }, ""), h("span", null, T(`kind${l + 1}`)))),
      h("div.ta-paper", { id: "taPaper", "data-paused": T("paused") },
        h("p", { id: "taText", lang: "en" }),
        input),
      h("div.ta-finger-row", null,
        h("p.ta-finger", { id: "taFinger", "aria-live": "off" }),
        h("button.tool-chip", { type: "button", "aria-controls": "taHands", onclick: (event) => {
          const on = $("#taHands").hidden;
          $("#taHands").hidden = !on;
          event.currentTarget.textContent = T(on ? "hideHands" : "showHands");
          try { localStorage.setItem(GUIDE_STORE, on ? "on" : "off"); } catch { /* storage unavailable */ }
          $("#taInput").focus({ preventScroll: true });
        } }, T(guideWanted() ? "hideHands" : "showHands"))),
      h("div.ta-guides", null, handGuide(), keyboard(item, entry.parts)),
      h("div.ta-statbar", null,
        stat(T("time"), "00:00", "taTime"),
        stat(T("wpm"), "0", "taWpm"),
        stat(T("accuracyLabel"), "100%", "taAcc"),
        h("span.ta-actions", null,
          h("button.ta-round", { type: "button", id: "taPause", "aria-label": T("pause"), onclick: () => setPaused(!run.paused) }, icon("pause")),
          h("button.ta-outline", { type: "button", onclick: () => show() }, `↻ ${T("restartLesson")}`))),
      h("p.tool-note.ta-touch-note", null, T("keyboardNote")),
    ];
  }

  function finishLesson() {
    run.finished = true;
    clearInterval(ticker);
    run.banked = elapsed();
    run.since = 0;
    const { s, l } = run;
    const item = STAGES[s];
    const isTest = l === item.lessons.length - 1;
    const wpm = speed();
    const acc = accuracy();
    const needAccuracy = isTest ? TEST_ACCURACY : PASS_ACCURACY;
    const needSpeed = isTest ? TEST_SPEED[s] : 0;
    const passed = acc >= needAccuracy && wpm >= needSpeed;
    const missed = Object.keys(run.missed).sort((a, b) => run.missed[b] - run.missed[a]).slice(0, 4);
    const average = (key) => run.timing[key].total / run.timing[key].count;
    const slow = Object.keys(run.timing).filter((key) => run.timing[key].count >= 2).sort((a, b) => average(b) - average(a)).slice(0, 2);
    const practise = missed.length ? missed : slow;

    const key = `${item.id}-${l}`;
    if (passed) {
      const before = data.done[key];
      data.done[key] = { wpm: Math.max(wpm, before?.wpm || 0), acc: Math.max(acc, before?.acc || 0) };
    }
    record({ type: "lesson", s, l, wpm, acc, passed });

    const next = nextLesson();
    const following = l + 1 < item.lessons.length ? { s, l: l + 1 } : (s + 1 < STAGES.length ? { s: s + 1, l: 0 } : null);
    const main = $("#typingAcademy");
    main.replaceChildren(
      back(stageHref(s), stageName(s)),
      h("div.ta-row", null,
        heading(T(passed ? "lessonComplete" : "lessonAlmost"), passed
          ? (next === null ? T("courseComplete") : isTest ? T("stageComplete", { s: stageName(s) }) : T("lessonPassed"))
          : (needSpeed ? T("needBoth", { a: needAccuracy, w: needSpeed }) : T("needAccuracy", { a: needAccuracy }))),
        stamp(T(passed ? "stampCompleted" : "stampAgain"), passed ? "" : ".is-pencil")),
      h("div.ta-statbar", null, stat(T("wpm"), String(wpm)), stat(T("accuracyLabel"), `${acc}%`), stat(T("errors"), String(run.errors))),
      h("section.ta-sheet", null,
        h("h2.ta-small-title", null, T("practiseTitle")),
        practise.length
          ? h("p.ta-practise", null, h("span", null, T(missed.length ? "missedOn" : "slowOn")), keycaps(practise.map((k) => k.toUpperCase())))
          : h("p.ta-practise", null, T("nothingToPractise"))),
      h("div.ta-sheet.ta-row", null,
        h("span.ta-result-line", null, passed ? [icon("check"), T("lessonDoneLine", { n: l + 1 })] : T("lessonNotDone", { n: l + 1 })),
        h("span.ta-actions", null,
          h("button.ta-outline", { type: "button", onclick: () => show() }, `↻ ${T("tryAgain")}`),
          passed
            ? h("a.tool-action.ta-fire", { href: following ? lessonHref(following.s, following.l) : "#arena", id: "taNext" }, `${T(following ? "nextLessonButton" : "openArena")} →`)
            : null)),
    );
    stopLesson();
    $("#typingTabs").hidden = false;
    (main.querySelector("#taNext") || main.querySelector("h1")).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  // ---------- Progress ----------
  let tab = "learning";
  function progressView() {
    const stagesDone = STAGES.filter((_, s) => stageDone(s)).length;
    const lessonsTotal = STAGES.reduce((sum, item) => sum + item.lessons.length, 0);
    const lessonsFinished = STAGES.reduce((sum, _, s) => sum + doneIn(s), 0);
    const percent = Math.round((lessonsFinished / lessonsTotal) * 100);
    const tests = data.history.filter((entry) => entry.type === "test");
    let best = 0;
    try { best = Number(localStorage.getItem(BEST_STORE)) || 0; } catch { /* storage unavailable */ }
    best = Math.max(best, ...tests.map((entry) => entry.wpm), 0);
    const bestAccuracy = tests.length ? `${Math.max(...tests.map((entry) => entry.acc))}%` : "—";

    const date = (at) => new Date(at).toLocaleDateString(window.SetBGetPageI18n?.locale || "en", { day: "numeric", month: "short" });
    const log = (entries, empty) => entries.length
      ? h("ul.ta-log", null, entries.map((entry) => h("li", null,
        h("span", null, h("strong", null, entry.type === "race"
          ? T("raceName_", { p: entry.place, t: entry.total })
          : entry.type === "test"
          ? T("testName", { t: clockText(entry.seconds) })
          : (STAGES[entry.s] ? `${stageName(entry.s)} · ${T("lessonNumber", { n: entry.l + 1 })}` : T("academy"))), h("small", null, date(entry.at))),
        h("span", null, `${entry.wpm} ${T("wpm")} · ${entry.acc}%`))))
      : h("p.tool-note", null, empty);

    const panels = {
      learning: () => [
        h("h2.ta-small-title", null, T("stageProgress")),
        h("ol.ta-table", null, STAGES.map((item, s) => h("li", null,
          h("span.ta-number", null, two(s + 1)),
          stageOpen(s) ? h("a", { href: stageHref(s) }, stageName(s)) : h("span", null, stageName(s)),
          h("span", null, `${doneIn(s)} / ${item.lessons.length}`),
          bar(doneIn(s), item.lessons.length),
          h("span.ta-state", null, stageDone(s) ? icon("check") : (stageOpen(s) ? null : icon("lock")))))),
      ],
      tests: () => [h("h2.ta-small-title", null, T("tabTests")), log(tests, T("noTests"))],
      races: () => [h("h2.ta-small-title", null, T("tabRaces")), log(data.history.filter((entry) => entry.type === "race"), T("noRaces"))],
      history: () => [h("h2.ta-small-title", null, T("tabHistory")), log(data.history, T("noHistory"))],
    };
    const panel = h("section.ta-sheet", { id: "taPanel" }, panels[tab]());
    const tabs = h("div.tool-chips", { role: "group", "aria-label": T("progressTitle") },
      [["learning", "tabLearning"], ["tests", "tabTests"], ["races", "tabRaces"], ["history", "tabHistory"]].map(([name, label]) => h("button.tool-chip", {
        type: "button", "aria-pressed": String(tab === name), "data-tab": name,
        onclick: () => {
          tab = name;
          tabs.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.tab === tab)));
          panel.replaceChildren(...panels[tab]());
        },
      }, T(label))));

    return [
      h("div.ta-row", null, heading(T("progressTitle"), T("progressLede")), tabs),
      h("div.ta-summary", null,
        h("div.ta-sheet.ta-ring-card", null,
          h("span.ta-ring", { style: `--value:${percent}` }, h("strong", null, `${percent}%`)),
          h("strong", null, T("academyProgress")),
          h("span", null, T("stagesDone", { n: stagesDone, t: STAGES.length }))),
        h("div.ta-statbar", null,
          stat(T("bestSpeed"), best ? `${best} ${T("wpm")}` : "—"),
          stat(T("bestAccuracy"), bestAccuracy),
          stat(T("testsTaken"), String(tests.length)))),
      panel,
      h("p.tool-note", null, T("academyNote")),
    ];
  }

  // ---------- Routing ----------
  function route() {
    const hash = location.hash.slice(1);
    let match;
    if (hash === "arena") return { name: "arena" };
    if (hash === "progress") return { name: "progress" };
    if (window.TypingRace?.available && (match = hash.match(/^race(?:-([A-HJ-NP-Z2-9]{5,6}))?$/i))) return { name: "race", code: (match[1] || "").toUpperCase() };
    if ((match = hash.match(/^stage-([1-9])$/))) {
      const s = Number(match[1]) - 1;
      if (STAGES[s] && stageOpen(s)) return { name: "stage", s };
    }
    if ((match = hash.match(/^lesson-([1-9])-([1-9])$/))) {
      const s = Number(match[1]) - 1;
      const l = Number(match[2]) - 1;
      if (STAGES[s]?.lessons[l] && lessonOpen(s, l)) return { name: "lesson", s, l };
    }
    return { name: "home" };
  }

  let shown = "";
  function show({ moveFocus = false } = {}) {
    const view = route();
    const main = $("#typingAcademy");
    const arena = $("#typingArena");
    stopLesson();
    if (shown === "arena" && view.name !== "arena") document.dispatchEvent(new CustomEvent("typing:leave"));
    if (shown === "race" && view.name !== "race") window.TypingRace.leave();
    // The same tabs on every typing page, put away while a lesson is being typed.
    const tabsBar = $("#typingTabs");
    const section = view.name === "arena" || view.name === "race" || view.name === "progress" ? view.name : "learn";
    tabsBar.hidden = view.name === "lesson";
    tabsBar.querySelector('[data-tab="race"]').hidden = !window.TypingRace?.available;
    tabsBar.querySelectorAll("a").forEach((link) => {
      if (link.dataset.tab === section) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    shown = view.name;
    const race = $("#typingRace");
    race.hidden = view.name !== "race";
    arena.hidden = view.name !== "arena";
    main.hidden = view.name === "arena" || view.name === "race";
    if (view.name === "race") {
      main.replaceChildren();
      window.TypingRace.enter(view.code);
      if (moveFocus) race.querySelector("h1")?.focus({ preventScroll: true });
      return;
    }
    if (view.name === "arena") {
      main.replaceChildren();
      document.dispatchEvent(new CustomEvent("typing:enter"));
    } else {
      main.dataset.view = view.name;
      main.replaceChildren(...(view.name === "stage" ? stageView(view.s)
        : view.name === "lesson" ? lessonView(view.s, view.l)
          : view.name === "progress" ? progressView() : home()));
    }
    if (view.name === "lesson") {
      paintLesson();
      $("#taInput").focus({ preventScroll: true });
    } else if (moveFocus) {
      (view.name === "arena" ? arena : main).querySelector("h1")?.focus({ preventScroll: true });
    }
  }

  document.addEventListener("typing:race", (event) => record({ type: "race", ...event.detail }));
  document.addEventListener("typing:result", (event) => record({ type: "test", ...event.detail }));
  window.addEventListener("hashchange", () => { show({ moveFocus: true }); window.scrollTo(0, 0); });
  window.addEventListener("storage", (event) => { if (event.key === STORE) data = load(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && run && run.since) setPaused(true); });
  // A lesson in progress restarts when the language changes; its labels are built with the view.
  document.addEventListener("setbget:localechange", () => { if (shown !== "arena" && shown !== "race") show(); });
  document.addEventListener("DOMContentLoaded", () => {
    $("#typingTabs").addEventListener("click", (event) => {
      const link = event.target.closest("a");
      if (link && link.getAttribute("href") === (location.hash || "#")) { event.preventDefault(); window.TypingRace?.leave(); show(); }
    });
    show();
  });
})();
