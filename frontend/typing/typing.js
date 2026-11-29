/* Typing Arena: a timed English typing test on paper. */
(() => {
  const BANK = "the public service notice says that every candidate should read the rules with care before the last date and keep a copy of the form with the fee receipt for future use during the selection process of the board time work home state exam paper date office result list post apply skill study learn today water light river train school number answer letter report record order people country city village value level point focus steady quick simple clear right begin finish keep make take give read write type speed practice target goal daily morning evening change power field group member support system detail section rule law court bank road health energy market food plan test rank score merit seat vacancy".split(" ");
  const $ = (selector) => document.querySelector(selector);
  const T = (key, values) => (window.SetBGetPageI18n ? window.SetBGetPageI18n.t(key, values) : key);
  const STORE = "setbget-typing-best";
  const readBest = () => { try { return Number(localStorage.getItem(STORE)) || 0; } catch { return 0; } };
  const saveBest = (value) => { try { localStorage.setItem(STORE, String(value)); } catch { /* storage unavailable */ } };

  let length = 60;
  let state;
  let timer = null;

  function fresh() {
    const list = [];
    for (let i = 0; i < 300; i++) {
      let word = BANK[Math.floor(Math.random() * BANK.length)];
      if (word === list[i - 1]) word = BANK[(BANK.indexOf(word) + 1) % BANK.length];
      list.push(word);
    }
    return { list, index: 0, typed: "", results: [], good: 0, keys: 0, wrong: 0, miss: {}, started: 0, elapsed: 0, over: false };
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
    $("#typingInput").disabled = true;
    $("#typingStage").hidden = true;
    $("#typingResult").hidden = false;
    $("#typingAgain").focus();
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
  function onInput(value) {
    if (state.over) return;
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
