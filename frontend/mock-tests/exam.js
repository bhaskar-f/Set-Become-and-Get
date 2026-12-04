// Computer-based mock test. The paper arrives without answers; the server scores the attempt.
// Progress is kept in this browser so a reload does not lose it; the clock keeps running.
(() => {
  const API = window.JPEDIA_CONFIG?.API_BASE_URL || "/api";
  const app = document.getElementById("app");
  const slug = new URLSearchParams(location.search).get("test") || "";
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const button = (text, cls, onClick) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", onClick); return b; };
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(examName())); } catch { return null; } },
    set(value) { try { localStorage.setItem(examName(), JSON.stringify(value)); } catch { /* storage unavailable */ } },
    clear() { try { localStorage.removeItem(examName()); } catch { /* storage unavailable */ } },
  };
  async function api(path, options = {}) {
    const request = () => fetch(`${API}/mock-tests${path}`, { credentials: "include", ...options, ...(options.body ? { headers: { "Content-Type": "application/json" } } : {}) });
    let response = await request();
    if (response.status === 401 && (await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" })).ok) response = await request();
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw Object.assign(new Error(result.error?.message || "Request failed."), { status: response.status, code: result.error?.code });
    return result.data;
  }
  const examName = () => `sbg-mock:${slug}`;
  const when = (value) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const mmss = (seconds) => `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  // Button labels and rules for each kind of exam screen. Anything unknown uses the general screen.
  // Full screen keeps distractions away. Browsers allow it only from a click, and some
  // (iPhone Safari) not at all; the test carries on either way.
  const canFullscreen = () => Boolean(document.documentElement.requestFullscreen && document.fullscreenEnabled);
  const enterFullscreen = () => { if (canFullscreen() && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); };
  const leaveFullscreen = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  const SCREENS = {
    tcs: { mark: "Mark for Review & Next", clear: "Clear Response", back: "Back", next: "Save & Next" },
    banking: { mark: "Mark for Review & Next", clear: "Clear Response", back: "Previous", next: "Save & Next" },
    nta: { mark: "Mark for Review & Next", clear: "Clear", back: "<< Back", next: "Save & Next", saveMark: "Save & Mark for Review" },
    general: { mark: "Flag for later", clear: "Clear answer", back: "Previous", next: "Next", autoSave: true },
  };
  const bar = (title, ...extra) => {
    const header = el("header", "bar");
    header.append(el("h1", "", title), ...extra);
    return header;
  };
  const link = (text, href) => { const a = el("a", "", text); a.href = href; return a; };
  const fail = (message, retry) => {
    const page = el("main", "page");
    page.append(el("p", "", message), button("Try again", "btn", retry), document.createTextNode(" "), link("All mock tests", "/mock-tests/"));
    app.replaceChildren(bar("Mock Tests", link("Home", "/")), page);
  };

  function legendItem(state, text) {
    const li = el("li");
    li.append(el("span", `q ${state}`), el("span", "", text));
    return li;
  }
  const STATES = [["", "You have not visited the question yet."], ["unanswered", "You have not answered the question."], ["answered", "You have answered the question."], ["marked", "Not answered, marked for review."], ["answered-marked", "Answered and marked for review (it will be evaluated)."]];

  function showInstructions(test) {
    const page = el("main", "page");
    page.append(el("h2", "", "Instructions"));
    const rules = el("ol");
    [`Total questions: ${test.questions}. Duration: ${test.durationMinutes} minutes.`, `Each correct answer: +${test.marksCorrect}. Each wrong answer: −${test.negativeMarks}. Unanswered: 0.`, "The clock counts down at the top. The test is submitted by itself when it reaches zero.", "Choose an option, then use Save & Next to keep your answer.", "You can move between sections and questions using the palette.", ...(test.instructions || [])].forEach((text) => rules.append(el("li", "", text)));
    const legend = el("ul", "legend");
    STATES.forEach(([state, text]) => legend.append(legendItem(state, text)));
    const agree = el("input"); agree.type = "checkbox"; agree.id = "agree";
    const label = el("label"); label.htmlFor = "agree"; label.append(agree, document.createTextNode(" I have read and understood the instructions."));
    const message = el("p");
    const begin = button("I am ready to begin", "btn primary", async () => {
      enterFullscreen(); // must happen during the click, before any waiting
      const fresh = { current: 0, answers: {}, marked: {}, visited: { 0: true } };
      if (!test.locked) return runTest(test, { ...fresh, endsAt: Date.now() + test.durationMinutes * 60000 });
      begin.disabled = true;
      try {
        const started = await api(`/${encodeURIComponent(slug)}/start`, { method: "POST" });
        // Server time decides the deadline, whatever the device clock says.
        const endsAt = Date.now() + (new Date(started.attempt.deadline) - new Date(started.attempt.serverNow));
        runTest({ ...started, ranked: true }, { ...fresh, ...(store.get() || {}), endsAt });
      } catch (error) {
        begin.disabled = false;
        leaveFullscreen();
        if (error.status === 401) message.replaceChildren(el("span", "", "Sign in to take a ranked test. "), link("Sign in", `/?auth=login&returnTo=${encodeURIComponent(location.pathname + location.search)}`));
        else if (error.code === "ALREADY_ATTEMPTED") showMine(test);
        else message.textContent = error.message;
      }
    });
    begin.disabled = true;
    agree.addEventListener("change", () => { begin.disabled = !agree.checked; });
    const bottom = el("p"); bottom.append(begin);
    if (test.locked) page.append(el("p", "", "This is a ranked test: you need to sign in, you get one attempt, and the clock keeps running once you start. Your first name and last initial appear on the leaderboard."));
    page.append(rules, el("p", "", "The palette shows the status of each question:"), legend, label, bottom, message);
    app.replaceChildren(bar(test.title, link("All mock tests", "/mock-tests/")), page);
  }

  function runTest(test, state) {
    const questions = test.sections.flatMap((section, s) => section.questions.map((q) => ({ ...q, section: s })));
    const firstOf = (s) => questions.findIndex((q) => q.section === s);
    const stateOf = (i) => {
      const answered = state.answers[i] !== undefined;
      if (state.marked[i]) return answered ? "answered-marked" : "marked";
      if (answered) return "answered";
      return state.visited[i] ? "unanswered" : "";
    };
    const screen = SCREENS[test.interface] || SCREENS.general;
    // Sectional timing: a paper that gives every section its own minutes opens them one at a time, in order.
    const sectional = test.sections.every((section) => section.minutes);
    const totalMs = sectional ? test.sections.reduce((sum, section) => sum + section.minutes * 60000, 0) : 0;
    const sectionAt = () => {
      let elapsed = totalMs - (state.endsAt - Date.now()), i = 0;
      while (i < test.sections.length - 1 && elapsed >= test.sections[i].minutes * 60000) { elapsed -= test.sections[i].minutes * 60000; i += 1; }
      return { index: i, left: Math.max(0, Math.round((test.sections[i].minutes * 60000 - elapsed) / 1000)) };
    };
    if (sectional && !state.sectional) { state.sectional = true; state.endsAt = Date.now() + Math.min(totalMs, state.endsAt - Date.now()); }
    let openSection = sectional ? sectionAt().index : -1;
    let picked = state.answers[state.current];
    let finished = false;
    const clock = el("span", "timer");
    const side = el("aside", "side");
    const toggle = button("Question palette", "btn toggle", () => side.classList.toggle("open"));
    const sections = el("nav", "sections"); sections.setAttribute("aria-label", "Sections");
    const qhead = el("div", "qhead"), qbody = el("div", "qbody"), actions = el("div", "actions");
    const counts = el("ul", "counts"), paletteTitle = el("h2"), palette = el("div", "palette");
    const main = el("div", "main"); main.append(qhead, qbody, actions);
    side.append(counts, paletteTitle, palette, button("Submit", "btn primary submit", confirmSubmit));
    const body = el("div", "body"); body.append(main, side);
    const fullscreen = button("Full screen", "btn fullscreen", enterFullscreen);
    const syncFullscreen = () => { fullscreen.hidden = !canFullscreen() || Boolean(document.fullscreenElement); };
    document.addEventListener("fullscreenchange", syncFullscreen);
    syncFullscreen();
    const shell = el("div", `exam screen-${test.interface || "general"}`); shell.append(bar(test.title, clock, fullscreen, toggle), sections, body);
    app.replaceChildren(shell);

    const save = () => store.set(state);
    // Seconds spent on each question, for the student's report.
    state.times = state.times || {};
    let shownAt = Date.now();
    const clockQuestion = () => { state.times[state.current] = (state.times[state.current] || 0) + (Date.now() - shownAt) / 1000; shownAt = Date.now(); };
    function go(index) {
      let target = Math.max(0, Math.min(questions.length - 1, index));
      if (sectional && questions[target].section !== openSection) target = questions[state.current].section === openSection ? state.current : firstOf(openSection);
      clockQuestion();
      state.current = target;
      state.visited[state.current] = true;
      picked = state.answers[state.current];
      side.classList.remove("open");
      save();
      render();
    }
    // Only Save & Next (or Mark for Review) records the choice, as in the real exam.
    function record(mark) {
      if (picked === undefined) delete state.answers[state.current];
      else state.answers[state.current] = picked;
      if (mark) state.marked[state.current] = true; else delete state.marked[state.current];
      const last = state.current === questions.length - 1;
      go(last ? state.current : state.current + 1);
    }
    function render() {
      const q = questions[state.current];
      sections.replaceChildren(...test.sections.map((section, s) => {
        const tab = button(section.name, "", () => go(firstOf(s)));
        tab.setAttribute("aria-pressed", String(s === q.section));
        tab.disabled = sectional && s !== openSection;
        return tab;
      }));
      qhead.replaceChildren(el("span", "", `Question No. ${state.current + 1}`), el("span", "", `Marks: +${test.marksCorrect}, −${test.negativeMarks}`));
      const options = el("div", "options"); options.setAttribute("role", "radiogroup");
      q.options.forEach((text, i) => {
        const label = el("label"), radio = el("input");
        radio.type = "radio"; radio.name = "option"; radio.checked = picked === i;
        radio.addEventListener("change", () => { picked = i; if (screen.autoSave) { state.answers[state.current] = i; save(); } });
        label.append(radio, el("span", "", text));
        options.append(label);
      });
      qbody.replaceChildren(el("div", "", q.text), ...figure(q), options);
      qbody.scrollTop = 0;
      const left = el("div"), right = el("div");
      // The last question has nowhere to go next; its buttons only save. Submit Test is the one way to finish.
      const last = state.current === questions.length - 1;
      left.append(button(last ? screen.mark.replace(" & Next", "") : screen.mark, "btn purple", () => record(true)), button(screen.clear, "btn", () => { picked = undefined; delete state.answers[state.current]; save(); render(); }));
      const back = button(screen.back, "btn light", () => go(state.current - 1)); back.disabled = state.current === 0;
      if (screen.saveMark) left.append(button(screen.saveMark, "btn purple", () => { if (picked !== undefined) record(true); }));
      right.append(back, button(last ? (screen.autoSave ? "Done" : "Save") : screen.next, "btn green", () => record(Boolean(screen.autoSave && state.marked[state.current]))));
      // The side panel (with its Submit button) is hidden on narrow screens, so offer Submit here too.
      right.append(button("Submit Test", "btn primary narrow-only", confirmSubmit));
      actions.replaceChildren(left, right);
      const tally = {};
      questions.forEach((_, i) => { tally[stateOf(i)] = (tally[stateOf(i)] || 0) + 1; });
      counts.replaceChildren(...[["answered", "Answered"], ["unanswered", "Not Answered"], ["", "Not Visited"], ["marked", "Marked"], ["answered-marked", "Answered & Marked"]].map(([name, text]) => {
        const li = el("li"); li.append(el("span", `q ${name}`, String(tally[name] || 0)), el("span", "", text)); return li;
      }));
      paletteTitle.textContent = test.sections[q.section].name;
      palette.replaceChildren(...questions.map((item, i) => {
        if (item.section !== q.section) return null;
        const b = button(String(i + 1), `q ${stateOf(i)}${i === state.current ? " current" : ""}`, () => go(i));
        b.setAttribute("aria-label", `Question ${i + 1}`);
        return b;
      }).filter(Boolean));
    }
    function confirmSubmit() {
      const dialog = el("dialog"), table = el("table"), head = el("tr");
      ["Section", "Questions", "Answered", "Not answered", "Marked"].forEach((t) => head.append(el("th", "", t)));
      table.append(head);
      test.sections.forEach((section, s) => {
        const ids = questions.map((q, i) => (q.section === s ? i : -1)).filter((i) => i >= 0);
        const answered = ids.filter((i) => state.answers[i] !== undefined).length;
        const row = el("tr");
        [section.name, ids.length, answered, ids.length - answered, ids.filter((i) => state.marked[i]).length].forEach((v) => row.append(el("td", "", String(v))));
        table.append(row);
      });
      const buttons = el("p");
      buttons.append(button("Yes, submit", "btn primary", () => { dialog.close(); finish(); }), document.createTextNode(" "), button("No, go back", "btn", () => dialog.close()));
      dialog.append(el("h2", "", "Submit the test?"), table, buttons);
      dialog.addEventListener("close", () => dialog.remove());
      document.body.append(dialog);
      dialog.showModal();
    }
    async function finish() {
      if (finished) return;
      finished = true;
      clockQuestion();
      clearInterval(timer);
      leaveFullscreen();
      document.querySelectorAll("dialog").forEach((d) => d.remove());
      app.replaceChildren(el("p", "wait", "Submitting your answers…"));
      try {
        const result = await api(`/${encodeURIComponent(slug)}/${test.ranked ? "finish" : "submit"}`, { method: "POST", body: JSON.stringify({ answers: state.answers, times: state.times }) });
        store.clear();
        showResult(test, result, state.times);
      } catch (error) {
        if (error.code === "ALREADY_ATTEMPTED") { store.clear(); return showMine(test); }
        save();
        finished = false;
        fail("Your answers could not be submitted. They are saved on this device.", () => { finished = false; finish(); });
      }
    }
    function tick() {
      const seconds = Math.max(0, Math.round((state.endsAt - Date.now()) / 1000));
      const part = (n) => String(n).padStart(2, "0");
      clock.textContent = `Time Left: ${part(Math.floor(seconds / 3600))}:${part(Math.floor(seconds / 60) % 60)}:${part(seconds % 60)}`;
      clock.classList.toggle("low", seconds <= 60);
      if (!seconds) return finish();
      if (sectional) {
        const now = sectionAt();
        clock.textContent = `Section Time Left: ${part(Math.floor(now.left / 60))}:${part(now.left % 60)}`;
        if (now.index !== openSection) { openSection = now.index; go(firstOf(openSection)); }
      }
    }
    const timer = setInterval(tick, 1000);
    save();
    if (sectional) go(questions[state.current].section === openSection ? state.current : firstOf(openSection));
    else render();
    tick();
  }

  const figure = (q) => {
    if (!q.image || !/^https:\/\//i.test(q.image)) return [];
    const img = el("img", "figure"); img.src = q.image; img.alt = "Figure for this question";
    return [img];
  };
  // A ring of coloured parts: each is [share of the circle from 0 to 1, colour].
  function ring(parts, big, small) {
    const NS = "http://www.w3.org/2000/svg", size = 2 * Math.PI * 52;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 120 120"); svg.setAttribute("class", "ring"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", `${big} ${small}`);
    const circle = (colour, length, offset) => {
      const c = document.createElementNS(NS, "circle");
      for (const [key, value] of Object.entries({ cx: 60, cy: 60, r: 52, fill: "none", stroke: colour, "stroke-width": 11, "stroke-dasharray": `${length} ${size}`, "stroke-dashoffset": -offset, transform: "rotate(-90 60 60)" })) c.setAttribute(key, value);
      svg.append(c);
    };
    circle("#e4e4e4", size, 0);
    let used = 0;
    parts.forEach(([share, colour]) => { if (share > 0) circle(colour, share * size, used * size); used += share; });
    [[big, 62, "ring-big"], [small, 80, "ring-small"]].forEach(([text, y, cls]) => {
      const node = document.createElementNS(NS, "text");
      node.setAttribute("x", 60); node.setAttribute("y", y); node.setAttribute("text-anchor", "middle"); node.setAttribute("class", cls); node.textContent = text;
      svg.append(node);
    });
    return svg;
  }
  const table = (headings, rows) => {
    const wrap = el("div", "scroll"), t = el("table"), head = el("tr");
    headings.forEach((h) => head.append(el("th", "", h)));
    t.append(head);
    rows.forEach((cells) => { const row = el("tr"); cells.forEach((v) => row.append(el("td", "", String(v)))); t.append(row); });
    wrap.append(t);
    return wrap;
  };
  const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

  // `times` (seconds per question) is only known right after submitting.
  function showResult(test, result, times) {
    const page = el("main", "page");
    const attempted = result.correct + result.wrong;
    const questions = result.sections.flatMap((s) => s.questions.map((q) => ({ ...q, section: s.name }))).map((q, i) => ({ ...q, number: i + 1, seconds: Math.round(times?.[i] || 0) }));
    page.append(el("h2", "", "Your report"), el("p", "score", `${result.score} / ${result.maxScore}`));
    const rings = el("div", "rings");
    rings.append(
      ring([[result.correct / result.total, "#2e9e5b"], [result.wrong / result.total, "#e0453a"]], `${result.correct}/${result.total}`, "correct"),
      ring([[attempted ? result.correct / attempted : 0, "#337ab7"]], percent(result.correct, attempted), "accuracy"),
      ring([[attempted / result.total, "#e8a317"]], `${attempted}/${result.total}`, "attempted"),
    );
    page.append(rings, el("p", "", `${result.correct} correct · ${result.wrong} wrong · ${result.skipped} not answered`));
    const lost = Math.round(result.wrong * test.marksCorrect * 100) / 100, penalty = Math.round(result.wrong * test.negativeMarks * 100) / 100;
    if (result.wrong) page.append(el("p", "", `Wrong answers: ${penalty} mark${penalty === 1 ? "" : "s"} lost to negative marking, and ${lost} mark${lost === 1 ? "" : "s"} you could have earned.`));
    if (times) {
      const total = Math.round(Object.values(times).reduce((a, b) => a + b, 0));
      page.append(el("p", "", `Time used: ${mmss(total)} of ${test.durationMinutes}m, about ${Math.round(total / Math.max(1, attempted))}s per answered question.`));
    }
    if (result.late) page.append(el("p", "", "Submitted after the time limit, so it is not ranked."));
    page.append(el("h2", "", "Sections"), table(["Section", "Correct", "Wrong", "Not answered", "Accuracy"], result.sections.map((s) => [s.name, s.correct, s.wrong, s.skipped, percent(s.correct, s.correct + s.wrong)])));
    const group = (key, fallback) => {
      const map = new Map();
      questions.forEach((q) => {
        const name = q[key] || fallback(q);
        const g = map.get(name) || { name, total: 0, correct: 0, tried: 0, seconds: 0 };
        g.total += 1; g.seconds += q.seconds;
        if (q.chosen !== null) g.tried += 1;
        if (q.chosen === q.answer) g.correct += 1;
        map.set(name, g);
      });
      return [...map.values()];
    };
    const rows = (groups) => groups.map((g) => [g.name, `${g.correct} of ${g.total}`, percent(g.correct, g.tried), ...(times ? [`${Math.round(g.seconds / g.total)}s`] : [])]);
    const headings = (first) => [first, "Correct", "Accuracy", ...(times ? ["Avg time"] : [])];
    if (questions.length) {
      const topics = group("topic", (q) => q.section).sort((a, b) => a.correct / a.total - b.correct / b.total);
      page.append(el("h2", "", "Topics, weakest first"), table(headings("Topic"), rows(topics)));
      if (questions.some((q) => q.difficulty)) page.append(el("h2", "", "Difficulty"), table(headings("Level"), rows(group("difficulty", () => "not rated"))));
    }
    const board = el("div");
    page.append(board);
    if (test.kind && test.kind !== "practice") showBoard(board);
    const links = el("p", "links");
    if (!test.locked && !test.ranked) links.append(button("Take the test again", "btn primary", () => showInstructions(test)));
    links.append(link("See your overall report", "/mock-tests/report.html"));
    // Shares only the test name and score, never answers or account details.
    const share = button("Share my score", "btn", async () => {
      const text = `I scored ${result.score}/${result.maxScore} in ${test.title} on Set Become Get.`;
      const url = `${location.origin}/mock-tests/exam.html?test=${encodeURIComponent(slug)}`;
      try {
        if (navigator.share) await navigator.share({ text, url });
        else { await navigator.clipboard.writeText(`${text} ${url}`); share.textContent = "Copied"; }
      } catch (error) { if (error.name !== "AbortError") share.textContent = "Could not share"; }
    });
    links.append(share);
    page.append(links);
    if (result.solutionsHidden) page.append(el("p", "", "Correct answers, topics and explanations open when this test closes."));
    else {
      const list = el("div"), filters = el("div", "filters");
      const kinds = [["All", () => true], ["Wrong", (q) => q.chosen !== null && q.chosen !== q.answer], ["Not answered", (q) => q.chosen === null], ["Correct", (q) => q.chosen === q.answer]];
      const show = (name, test_) => {
        filters.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.name === name)));
        const shown = questions.filter(test_);
        list.replaceChildren(...shown.map((q) => {
          const item = el("div", "review");
          item.append(el("strong", "", `Q${q.number}. `), document.createTextNode(q.text), ...figure(q));
          item.append(el("div", "meta", [q.section, q.topic, q.difficulty, times ? `${q.seconds}s` : ""].filter(Boolean).join(" · ")));
          item.append(el("div", q.chosen === q.answer ? "right" : q.chosen === null ? "" : "wrong", `Your answer: ${q.chosen === null ? "not answered" : q.options[q.chosen]}`));
          item.append(el("div", "right", `Correct answer: ${q.options[q.answer]}`));
          if (q.explanation) item.append(el("div", "", q.explanation));
          item.append(reportControl(q.number - 1));
          return item;
        }));
        if (!shown.length) list.append(el("p", "", "Nothing here."));
      };
      kinds.forEach(([name, match]) => {
        const b = button(`${name} (${questions.filter(match).length})`, "btn", () => show(name, match));
        b.dataset.name = name;
        filters.append(b);
      });
      page.append(el("h2", "", "Solutions"), filters, list);
      show("All", kinds[0][1]);
    }
    app.replaceChildren(bar(test.title, link("All mock tests", "/mock-tests/")), page);
    scrollTo(0, 0);
  }

  // Lets a student flag a wrong or unclear question for the admin.
  function reportControl(index) {
    const box = el("div");
    const open = button("Report this question", "btn", () => {
      const input = el("input"), note = el("span");
      input.placeholder = "What is wrong?"; input.maxLength = 300; input.setAttribute("aria-label", "What is wrong with this question?");
      const send = button("Send", "btn primary", async () => {
        if (input.value.trim().length < 3) { note.textContent = " Describe the problem."; return; }
        send.disabled = true;
        try {
          await api(`/${encodeURIComponent(slug)}/report`, { method: "POST", body: JSON.stringify({ question: index, reason: input.value.trim() }) });
          box.replaceChildren(el("span", "", "Thank you. We will check this question."));
        } catch (error) {
          send.disabled = false;
          note.textContent = error.status === 401 ? " Sign in to report a question." : ` ${error.message}`;
        }
      });
      box.replaceChildren(input, document.createTextNode(" "), send, note);
      input.focus();
    });
    box.append(open);
    return box;
  }
  async function showBoard(host) {
    let data;
    try { data = await api(`/${encodeURIComponent(slug)}/leaderboard`); } catch { return; }
    if (!data.available) return;
    host.append(el("h2", "", data.final ? "Final leaderboard" : "Leaderboard so far"));
    if (data.myRank) host.append(el("p", "", `Your rank: ${data.myRank}${data.percentile === null ? "" : ` · ahead of ${data.percentile}% of candidates`}`));
    if (!data.entries.length) return host.append(el("p", "", "No ranked attempts yet."));
    const table = el("table"), head = el("tr");
    ["Rank", "Name", "Score", "Time"].forEach((t) => head.append(el("th", "", t)));
    table.append(head);
    data.entries.forEach((e) => { const row = el("tr", e.me ? "me" : ""); [e.rank, e.me ? `${e.name} (you)` : e.name, `${e.score} / ${e.maxScore}`, mmss(e.timeSeconds)].forEach((v) => row.append(el("td", "", String(v)))); table.append(row); });
    host.append(table);
  }
  async function showMine(test) {
    try {
      const result = await api(`/${encodeURIComponent(slug)}/result`);
      if (result) return showResult(test, result, result.times);
    } catch { /* signed out or no attempt: fall through to the instructions */ }
    showInstructions(test);
  }
  async function open() {
    let test;
    try { test = await api(`/${encodeURIComponent(slug)}`); } catch { return fail("This mock test could not be opened.", open); }
    document.title = `${test.title} | Set Become Get`;
    if (test.phase === "upcoming") {
      const page = el("main", "page");
      page.append(el("h2", "", test.title), el("p", "", `Opens ${when(test.opensAt)} (India time).`), el("p", "", `${test.questions} questions · ${test.durationMinutes} minutes`));
      return app.replaceChildren(bar(test.title, link("All mock tests", "/mock-tests/")), page);
    }
    if (test.kind !== "practice") {
      try { const mine = await api(`/${encodeURIComponent(slug)}/result`); if (mine) return showResult(test, mine, mine.times); } catch { /* not signed in */ }
    }
    const saved = store.get();
    // A ranked attempt is resumed through start(), which returns the server's deadline.
    if (!test.locked) {
      const total = test.sections.reduce((n, s) => n + s.questions.length, 0);
      if (saved?.endsAt && saved.endsAt > Date.now() && saved.current < total) return runTest(test, saved);
    }
    showInstructions(test);
  }
  if (slug) open(); else location.replace("/mock-tests/");
})();
