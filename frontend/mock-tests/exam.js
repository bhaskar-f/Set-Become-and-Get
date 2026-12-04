// Computer-based mock test. The paper arrives without answers; the server scores the attempt.
// Progress is kept in this browser so a reload does not lose it; the clock keeps running.
(() => {
  const API = window.JPEDIA_CONFIG?.API_BASE_URL || "/api";
  const app = document.getElementById("app");
  const slug = new URLSearchParams(location.search).get("test");
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const button = (text, cls, onClick) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", onClick); return b; };
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(`sbg-mock:${slug}`)); } catch { return null; } },
    set(value) { try { localStorage.setItem(`sbg-mock:${slug}`, JSON.stringify(value)); } catch { /* storage unavailable */ } },
    clear() { try { localStorage.removeItem(`sbg-mock:${slug}`); } catch { /* storage unavailable */ } },
  };
  async function api(path, options) {
    const response = await fetch(`${API}/mock-tests${path}`, options);
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.error?.message || "Request failed.");
    return result.data;
  }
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

  // Tests grouped by exam. The address keeps the choice (?category=ssc&exam=SSC+CGL).
  async function showList() {
    let tests, catalogue;
    try {
      [tests, catalogue] = await Promise.all([api(""), fetch("/data/exam-catalogue.json").then((r) => { if (!r.ok) throw new Error("catalogue"); return r.json(); })]);
    } catch { return fail("Mock tests could not be loaded.", showList); }
    const params = new URLSearchParams(location.search);
    const categoryOf = (test) => catalogue.categories.find((c) => c.exams.includes(test.exam))?.id || "general";
    let category = catalogue.categories.some((c) => c.id === params.get("category")) ? params.get("category") : "";
    let exam = params.get("exam") || "";
    const page = el("main", "page"), chips = el("div", "chips"), list = el("div", "list");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Exam category");
    const select = el("select");
    select.setAttribute("aria-label", "Exam");
    page.append(el("p", "", "Choose your exam and practise on a screen like the real computer-based test."), chips, select, list);
    function render() {
      const query = new URLSearchParams();
      if (category) query.set("category", category);
      if (exam) query.set("exam", exam);
      history.replaceState(null, "", query.toString() ? `?${query}` : location.pathname);
      chips.replaceChildren(...[{ id: "", name: "All" }, ...catalogue.categories].map((c) => {
        const count = tests.filter((t) => !c.id || categoryOf(t) === c.id).length;
        const chip = button(`${c.name} (${count})`, "chip", () => { category = c.id; exam = ""; render(); });
        chip.setAttribute("aria-pressed", String(c.id === category));
        return chip;
      }));
      const group = catalogue.categories.find((c) => c.id === category);
      select.hidden = !group;
      if (group) {
        select.replaceChildren(new Option(`All ${group.name} exams`, ""), ...group.exams.map((name) => new Option(`${name} (${tests.filter((t) => t.exam === name).length})`, name)));
        select.value = group.exams.includes(exam) ? exam : "";
        exam = select.value;
      }
      const shown = tests.filter((t) => (!category || categoryOf(t) === category) && (!exam || t.exam === exam));
      list.replaceChildren();
      if (!shown.length) list.append(el("p", "", `No mock tests for ${exam || group?.name || "this choice"} yet.`));
      shown.forEach((test) => {
        const card = el("article", "card"), info = el("div");
        info.append(el("h2", "", test.title), el("p", "", `${test.exam || "General Practice"} · ${test.questions} questions · ${test.durationMinutes} minutes · +${test.marksCorrect} / −${test.negativeMarks}`));
        const start = link("Open test", `/mock-tests/?test=${encodeURIComponent(test.slug)}`);
        start.className = "btn primary";
        start.style.cssText = "display:inline-flex;align-items:center;text-decoration:none";
        card.append(info, start);
        list.append(card);
      });
    }
    select.addEventListener("change", () => { exam = select.value; render(); });
    app.replaceChildren(bar("Mock Tests", link("Home", "/")), page);
    render();
  }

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
    const begin = button("I am ready to begin", "btn primary", () => {
      runTest(test, { endsAt: Date.now() + test.durationMinutes * 60000, current: 0, answers: {}, marked: {}, visited: { 0: true } });
    });
    begin.disabled = true;
    agree.addEventListener("change", () => { begin.disabled = !agree.checked; });
    const bottom = el("p"); bottom.append(begin);
    page.append(rules, el("p", "", "The palette shows the status of each question:"), legend, label, bottom);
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
    const shell = el("div", "exam"); shell.append(bar(test.title, clock, toggle), sections, body);
    app.replaceChildren(shell);

    const save = () => store.set(state);
    function go(index) {
      state.current = Math.max(0, Math.min(questions.length - 1, index));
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
        return tab;
      }));
      qhead.replaceChildren(el("span", "", `Question No. ${state.current + 1}`), el("span", "", `Marks: +${test.marksCorrect}, −${test.negativeMarks}`));
      const options = el("div", "options"); options.setAttribute("role", "radiogroup");
      q.options.forEach((text, i) => {
        const label = el("label"), radio = el("input");
        radio.type = "radio"; radio.name = "option"; radio.checked = picked === i;
        radio.addEventListener("change", () => { picked = i; });
        label.append(radio, el("span", "", text));
        options.append(label);
      });
      qbody.replaceChildren(el("div", "", q.text), options);
      qbody.scrollTop = 0;
      const left = el("div"), right = el("div");
      // The last question has nowhere to go next; its buttons only save. Submit Test is the one way to finish.
      const last = state.current === questions.length - 1;
      left.append(button(last ? "Mark for Review" : "Mark for Review & Next", "btn purple", () => record(true)), button("Clear Response", "btn", () => { picked = undefined; delete state.answers[state.current]; save(); render(); }));
      const back = button("Back", "btn light", () => go(state.current - 1)); back.disabled = state.current === 0;
      right.append(back, button(last ? "Save" : "Save & Next", "btn green", () => record(false)));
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
      clearInterval(timer);
      document.querySelectorAll("dialog").forEach((d) => d.remove());
      app.replaceChildren(el("p", "wait", "Submitting your answers…"));
      try {
        const result = await api(`/${encodeURIComponent(slug)}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: state.answers }) });
        store.clear();
        showResult(test, result);
      } catch {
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
      if (!seconds) finish();
    }
    const timer = setInterval(tick, 1000);
    save();
    render();
    tick();
  }

  function showResult(test, result) {
    const page = el("main", "page");
    page.append(el("h2", "", "Your result"), el("p", "score", `${result.score} / ${result.maxScore}`), el("p", "", `${result.correct} correct · ${result.wrong} wrong · ${result.skipped} not answered`));
    const table = el("table"), head = el("tr");
    ["Section", "Correct", "Wrong", "Not answered"].forEach((t) => head.append(el("th", "", t)));
    table.append(head);
    result.sections.forEach((s) => { const row = el("tr"); [s.name, s.correct, s.wrong, s.skipped].forEach((v) => row.append(el("td", "", String(v)))); table.append(row); });
    const again = button("Take the test again", "btn primary", () => showInstructions(test));
    page.append(table, again, el("h2", "", "Solutions"));
    let number = 0;
    result.sections.forEach((s) => s.questions.forEach((q) => {
      number += 1;
      const item = el("div", "review");
      item.append(el("strong", "", `Q${number}. `), document.createTextNode(q.text));
      item.append(el("div", q.chosen === q.answer ? "right" : q.chosen === null ? "" : "wrong", `Your answer: ${q.chosen === null ? "not answered" : q.options[q.chosen]}`));
      item.append(el("div", "right", `Correct answer: ${q.options[q.answer]}`));
      if (q.explanation) item.append(el("div", "", q.explanation));
      page.append(item);
    }));
    app.replaceChildren(bar(test.title, link("All mock tests", "/mock-tests/")), page);
    scrollTo(0, 0);
  }

  async function open() {
    let test;
    try { test = await api(`/${encodeURIComponent(slug)}`); } catch { return fail("This mock test could not be opened.", open); }
    document.title = `${test.title} | Set Become Get`;
    const saved = store.get();
    const total = test.sections.reduce((n, s) => n + s.questions.length, 0);
    if (saved?.endsAt && saved.current < total) runTest(test, saved);
    else showInstructions(test);
  }
  if (slug) open(); else showList();
})();
