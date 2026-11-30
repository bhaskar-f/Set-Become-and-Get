/* Typing Arena: a timed English typing test on paper. */
(() => {
  const BANK = "the public service notice says that every candidate should read the rules with care before the last date and keep a copy of the form with the fee receipt for future use during the selection process of the board time work home state exam paper date office result list post apply skill study learn today water light river train school number answer letter report record order people country city village value level point focus steady quick simple clear right begin finish keep make take give read write type speed practice target goal daily morning evening change power field group member support system detail section rule law court bank road health energy market food plan test rank score merit seat vacancy".split(" ");
  const $ = (selector) => document.querySelector(selector);
  const T = (key, values) => (window.SetBGetPageI18n ? window.SetBGetPageI18n.t(key, values) : key);
  const STORE = "setbget-typing-best";
  const readBest = () => { try { return Number(localStorage.getItem(STORE)) || 0; } catch { return 0; } };
  const saveBest = (value) => { try { localStorage.setItem(STORE, String(value)); } catch { /* storage unavailable */ } };

  // Office-style sample writing. Every run mixes the sentences and fills in new names, numbers and dates.
  const HOME = "as ask dad sad lad all fall hall shall glad flag flash salad had has gas half dash lash fads asks adds jag sag".split(" ");
  const PLAIN = [
    "The clerk checked every file before sending it to the section officer.", "Please keep a copy of the receipt for your own record.",
    "All staff members are requested to reach the office on time.", "The meeting was moved to Friday because the hall was not free.",
    "Candidates must carry a photo identity card to the examination centre.", "The report should be clear, short and easy to understand.",
    "Our team will visit the district office next week.", "He prepared the draft letter, and she corrected the spelling.",
    "The new register is kept in the record room near the main gate.", "Applications received after the last date will not be accepted.",
  ];
  const NUMBERS = [
    "The office received {n} applications between {date} and {date}.", "File number {ref} was sent to {name} on {date}.",
    "A total of {n} candidates appeared at {n} centres in {place}.", "Please collect form {ref} from counter {d} before 4:30 pm.",
    "The budget for stationery is Rs. {money} for the year 2026-27.", "{name} joined the {place} branch on {date} as a junior assistant.",
    "Room {n} on floor {d} will remain closed until {date}.", "The helpline received {n} calls, of which {n} were resolved the same day.",
  ];
  const EXAM = [
    "Ref. No. {ref}: The undersigned is directed to state that {n} posts (including {d} reserved) have been sanctioned.",
    "A fee of Rs. {money}/- must be paid online on or before {date}; late payment will attract a 5% charge.",
    "Shri/Smt. {name}, Assistant (Grade-II), is transferred to {place} with effect from {date}.",
    "Kindly submit the following: (a) age proof, (b) caste certificate, if any, and (c) {d} recent photographs.",
    "Subject: Release of Rs. {money}/- for repair work at the {place} office - reg.",
    "The e-mail dated {date} [Ref. {ref}] may please be treated as urgent & confidential.",
    "Note: Candidates scoring below {n} marks (out of 200) shall not be called for the skill test.",
    "This issues with the approval of the competent authority vide Order No. {ref}, dated {date}.",
  ];
  const pick = (items) => items[Math.floor(Math.random() * items.length)];
  const between = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
  const FILL = {
    n: () => between(12, 4800), d: () => between(2, 9), money: () => `${between(1, 95)},${between(100, 999)}`,
    date: () => `${String(between(1, 28)).padStart(2, "0")}/${String(between(1, 12)).padStart(2, "0")}/2026`,
    ref: () => `${pick(["ADM", "EST", "FIN", "REC"])}-${between(100, 999)}/${between(10, 99)}`,
    name: () => pick(["A. Das", "R. Sharma", "S. Khatun", "P. Mondal", "K. Singh", "M. Roy"]),
    place: () => pick(["Nadia", "Patna", "Ranchi", "Siliguri", "Cuttack", "Guwahati"]),
  };
  function words(next) {
    const list = [];
    while (list.length < 300) {
      let word = next();
      if (word === list[list.length - 1]) continue;
      list.push(word);
    }
    return list;
  }
  function passage(bank) {
    const list = [];
    let queue = [];
    while (list.length < 300) {
      if (!queue.length) queue = bank.map((text) => [Math.random(), text]).sort((a, b) => a[0] - b[0]).map((item) => item[1]);
      list.push(...queue.pop().replace(/\{(\w+)\}/g, (match, key) => FILL[key]()).split(" "));
    }
    return list;
  }
  // Each level asks for more of the keyboard than the one before.
  const LEVELS = [
    { speed: 15, accuracy: 90, make: () => words(() => pick(HOME)) },
    { speed: 22, accuracy: 90, make: () => words(() => pick(BANK)) },
    { speed: 25, accuracy: 92, make: () => passage(PLAIN) },
    { speed: 28, accuracy: 93, make: () => passage(NUMBERS) },
    { speed: 30, accuracy: 95, make: () => passage(EXAM) },
  ];
  const LEVEL_STORE = "setbget-typing-level";
  const readUnlocked = () => { try { return Math.min(LEVELS.length, Math.max(1, Number(localStorage.getItem(LEVEL_STORE)) || 1)); } catch { return 1; } };
  let unlocked = readUnlocked();
  let level = unlocked;
  function showLevels() {
    document.querySelectorAll("[data-level]").forEach((chip) => {
      const number = Number(chip.dataset.level);
      chip.disabled = number > unlocked;
      chip.setAttribute("aria-pressed", String(number === level));
    });
    const goal = LEVELS[level - 1];
    $("#typingGoal").textContent = `${T(`level${level}`)} · ${T("levelGoal", { w: goal.speed, a: goal.accuracy })}`;
  }

  // Where a speed stands, from the lowest words per minute of each rank.
  const RANKS = [["rankBeginner", 0], ["rankAverage", 25], ["rankIntermediate", 40], ["rankAdvanced", 55]];
  const LAST_STORE = "setbget-typing-last";
  function showRank(score) {
    const at = RANKS.reduce((found, rank, i) => (score >= rank[1] ? i : found), 0);
    $("#slipRank").replaceChildren(...RANKS.map(([key], i) => {
      const step = document.createElement("li");
      step.append(Object.assign(document.createElement("span"), { textContent: T(key) }));
      if (i <= at) step.className = "is-reached";
      if (i === at) step.setAttribute("aria-current", "true");
      return step;
    }));
    const next = RANKS[at + 1];
    const notes = [next ? T("rankNext", { w: next[1] - score, rank: T(next[0]) }) : T("rankTop")];
    let last = null;
    try {
      last = localStorage.getItem(LAST_STORE);
      localStorage.setItem(LAST_STORE, String(score));
    } catch { /* storage unavailable */ }
    if (last !== null) {
      const change = score - Number(last);
      notes.push(T("sinceLast", { w: change > 0 ? `+${change}` : String(change) }));
    }
    $("#slipRankNote").textContent = notes.join(" ");
  }

  let length = 60;
  let state;
  let timer = null;

  function fresh() {
    return { list: LEVELS[level - 1].make(), index: 0, typed: "", results: [], good: 0, keys: 0, wrong: 0, miss: {}, started: 0, elapsed: 0, over: false };
  }
  const wpm = () => (state.elapsed < 1 ? 0 : Math.round(state.good / 5 / (Math.max(state.elapsed, 3) / 60)));
  const accuracy = () => (state.keys ? Math.max(0, Math.round(((state.keys - state.wrong) / state.keys) * 100)) : 100);

  function renderWords() {
    const start = Math.floor(state.index / 14) * 14;
    const box = $("#typingWords");
    box.replaceChildren(...state.list.slice(start, start + 28).map((word, offset) => {
      const position = start + offset;
      const current = position === state.index;
      const span = document.createElement("span");
      span.className = "typing-word";
      if (position < state.index) span.classList.add(state.results[position] ? "is-right" : "is-wrong");
      const extra = current && state.typed.length > word.length ? state.typed.slice(word.length) : "";
      [...(word + extra)].forEach((character, i) => {
        const letter = document.createElement("span");
        letter.textContent = character;
        if (current && i < state.typed.length) letter.className = i < word.length && state.typed[i] === character ? "is-typed" : "is-miss";
        if (current && i === state.typed.length) letter.classList.add("is-caret");
        span.append(letter);
      });
      if (current && state.typed.length >= word.length + extra.length) span.classList.add("caret-end");
      return span;
    }));
  }
  function renderStats() {
    $("#typingTime").textContent = Math.ceil(length - state.elapsed);
    $("#typingWpm").textContent = wpm();
    $("#typingAcc").textContent = accuracy();
  }
  function reset(focus = true) {
    clearInterval(timer);
    state = fresh();
    $("#typingStage").hidden = false;
    $("#typingResult").hidden = true;
    const input = $("#typingInput");
    input.value = "";
    input.disabled = false;
    renderWords();
    renderStats();
    if (focus) input.focus({ preventScroll: true });
  }
  function finish() {
    clearInterval(timer);
    state.elapsed = length;
    state.over = true;
    const score = wpm();
    const best = readBest();
    const isBest = score > best && score > 0;
    if (isBest) saveBest(score);
    $("#typingBest").textContent = Math.max(best, score);
    $("#slipLabel").textContent = T("resultSlip", { n: length });
    $("#slipWpm").textContent = score;
    $("#slipAcc").textContent = `${accuracy()}%`;
    $("#slipWords").textContent = state.results.filter(Boolean).length;
    $("#slipWeak").textContent = Object.keys(state.miss).sort((a, b) => state.miss[b] - state.miss[a]).slice(0, 4).join("  ") || T("none");
    $("#slipBest").hidden = !isBest;
    showRank(score);
    const goal = LEVELS[level - 1];
    const passed = score >= goal.speed && accuracy() >= goal.accuracy;
    if (passed && level === unlocked && unlocked < LEVELS.length) {
      unlocked += 1;
      try { localStorage.setItem(LEVEL_STORE, String(unlocked)); } catch { /* storage unavailable */ }
    }
    $("#slipLevel").textContent = passed ? T(level === LEVELS.length ? "allPassed" : "levelPassed") : T("levelFailed", { w: goal.speed, a: goal.accuracy });
    $("#typingNext").hidden = !passed || level === LEVELS.length;
    showLevels();
    $("#typingInput").disabled = true;
    $("#typingStage").hidden = true;
    $("#typingResult").hidden = false;
    $($("#typingNext").hidden ? "#typingAgain" : "#typingNext").focus();
  }
  function start() {
    const begin = Date.now();
    state.started = begin;
    timer = setInterval(() => {
      state.elapsed = (Date.now() - begin) / 1000;
      if (state.elapsed >= length) finish();
      else renderStats();
    }, 100);
  }
  // Count new keystrokes in `value` (beyond what was already counted) against the current word.
  function countKeys(value) {
    const target = state.list[state.index] || "";
    for (let i = state.typed.length; i < value.length; i++) {
      state.keys += 1;
      if (value[i] !== target[i]) {
        state.wrong += 1;
        if (target[i]) state.miss[target[i]] = (state.miss[target[i]] || 0) + 1;
      }
    }
  }
  function commitWord(word) {
    countKeys(word);
    const target = state.list[state.index];
    const correct = word === target;
    state.results.push(correct);
    state.good += correct ? target.length + 1 : 0;
    state.index += 1;
    state.typed = "";
  }
  function onInput(raw) {
    if (state.over) return;
    // Phones may swap in curly quotes or long dashes; count them as the plain keys.
    const value = raw.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-");
    if (!state.started && value.trim()) start();
    // Handles one key at a time as well as fast typing, autocorrect and paste.
    const parts = value.split(/\s/);
    const rest = parts.pop();
    parts.forEach((word) => { if (word) commitWord(word); });
    if (parts.length) $("#typingInput").value = rest;
    if (rest.length < state.typed.length) state.typed = rest;
    else { countKeys(rest); state.typed = rest; }
    renderWords();
    renderStats();
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("#typingBest").textContent = readBest();
    document.querySelectorAll("[data-length]").forEach((chip) => chip.addEventListener("click", () => {
      length = Number(chip.dataset.length);
      document.querySelectorAll("[data-length]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
      reset();
    }));
    const choose = (number) => { level = number; showLevels(); reset(); };
    document.querySelectorAll("[data-level]").forEach((chip) => chip.addEventListener("click", () => choose(Number(chip.dataset.level))));
    $("#typingNext").addEventListener("click", () => choose(level + 1));
    $("#localeSelector").addEventListener("change", () => setTimeout(showLevels, 0));
    showLevels();
    const input = $("#typingInput");
    input.addEventListener("input", () => onInput(input.value));
    input.addEventListener("keydown", (event) => { if (event.key === "Escape") reset(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && state.over) reset(); });
    $("#typingRestart").addEventListener("click", () => reset());
    $("#typingAgain").addEventListener("click", () => reset());
    $("#typingWords").addEventListener("click", () => input.focus());
    reset(false);
  });
})();
