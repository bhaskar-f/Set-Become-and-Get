// The student's weakness report and mistake notebook, built from their saved attempts.
(() => {
  const API = window.JPEDIA_CONFIG?.API_BASE_URL || "/api";
  const root = document.getElementById("mocks");
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const link = (text, href, cls) => { const a = el("a", cls, text); a.href = href; return a; };
  const button = (text, cls, onClick) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", onClick); return b; };
  async function api(path, options = {}) {
    const request = () => fetch(`${API}/mock-tests${path}`, { credentials: "include", ...options, ...(options.body ? { headers: { "Content-Type": "application/json" } } : {}) });
    let response = await request();
    if (response.status === 401 && (await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" })).ok) response = await request();
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw Object.assign(new Error("Request failed"), { status: response.status });
    return result.data;
  }
  function block(title, ...children) {
    const section = el("section", "mock-block");
    section.append(el("h2", "", title), ...children);
    return section;
  }
  function bars(items) {
    const card = el("div", "mock-card");
    items.forEach((item) => {
      const row = el("div", "report-row"), track = el("div", "report-track"), fill = el("span", item.accuracy < 50 ? "is-weak" : "");
      fill.style.width = `${item.accuracy}%`;
      track.append(fill);
      row.append(el("strong", "", item.name), el("span", "", item.attempted ? `${item.correct} of ${item.attempted} correct (${item.accuracy}%)` : "not answered yet"), track, el("small", "", `${item.skipped} skipped · ${item.averageSeconds}s per question`));
      card.append(row);
    });
    return card;
  }
  function mistakeCard(mistake, onLearned) {
    const card = el("article", "mock-card"), options = el("div", "report-options"), feedback = el("p");
    card.append(el("span", "mock-label", `${mistake.topic} · ${mistake.title}`), el("p", "report-question", mistake.text), options, feedback);
    mistake.options.forEach((text, i) => options.append(button(text, "mock-chip", () => {
      const right = i === mistake.answer;
      feedback.textContent = `${right ? "Correct." : `Not quite. The answer is: ${mistake.options[mistake.answer]}.`} ${mistake.explanation}`;
      if (right && !card.querySelector(".mock-button")) {
        card.append(button("I have learned this", "mock-button", async (event) => {
          event.currentTarget.disabled = true;
          try { await api("/me/learned", { method: "POST", body: JSON.stringify({ slug: mistake.slug, index: mistake.index }) }); card.remove(); onLearned(); }
          catch { feedback.textContent = "Could not save. Try again."; card.querySelector(".mock-button").disabled = false; }
        }));
      }
    })));
    return card;
  }
  function render(report) {
    if (!report.tests) {
      root.replaceChildren(el("p", "", "Take a mock test while signed in and your report appears here."), link("Go to mock tests", "/mock-tests/", "mock-button"));
      return;
    }
    const stats = el("div", "mock-grid");
    [[`${report.accuracy}%`, `accuracy over ${report.attempted} answered question${report.attempted === 1 ? "" : "s"}`], [String(report.tests), report.tests === 1 ? "test taken" : "tests taken"], [String(report.negativeLost), "marks lost to wrong answers"]].forEach(([value, text]) => {
      const card = el("div", "mock-card"); card.append(el("strong", "mock-big", value), el("p", "", text)); stats.append(card);
    });
    const parts = [stats];
    const weakest = report.topics.find((t) => t.attempted && t.accuracy < 70);
    const mistakeList = el("div", "mock-grid"), filter = el("select", "mock-select");
    filter.setAttribute("aria-label", "Topic");
    const topics = [...new Set(report.mistakes.map((m) => m.topic))];
    filter.append(new Option("All topics", ""), ...topics.map((t) => new Option(t, t)));
    let mistakes = report.mistakes;
    const count = el("p");
    const show = () => {
      const shown = mistakes.filter((m) => !filter.value || m.topic === filter.value);
      count.textContent = shown.length ? `${shown.length} to retry` : "No mistakes to retry. Well done.";
      mistakeList.replaceChildren(...shown.map((m) => mistakeCard(m, () => { mistakes = mistakes.filter((x) => x !== m); count.textContent = `${mistakes.length} to retry`; })));
    };
    filter.addEventListener("change", show);
    if (weakest) {
      const next = el("div", "mock-card");
      next.append(el("span", "mock-label", "Do this next"), el("h3", "", `Work on ${weakest.name}`), el("p", "", `${weakest.correct} of ${weakest.attempted} correct so far.`));
      if (topics.includes(weakest.name)) next.append(button("Retry my mistakes in this topic", "mock-button", () => { filter.value = weakest.name; show(); mistakeList.scrollIntoView({ behavior: "smooth" }); }));
      else next.append(link("Practise more tests", "/mock-tests/", "mock-button"));
      parts.push(next);
    }
    parts.push(block("Topics, weakest first", bars(report.topics)), block("Sections", bars(report.sections)));
    const history = el("div", "mock-card");
    report.history.forEach((h) => {
      const row = el("div", "report-row"), track = el("div", "report-track"), fill = el("span");
      fill.style.width = `${h.maxScore ? Math.max(0, Math.round((h.score / h.maxScore) * 100)) : 0}%`;
      track.append(fill);
      row.append(el("strong", "", h.title), el("span", "", `${h.score} / ${h.maxScore} · ${new Date(h.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`), track);
      history.append(row);
    });
    parts.push(block("Progress, oldest first", history), block("Mistake notebook", count, filter, mistakeList));
    root.replaceChildren(...parts);
    show();
  }
  async function load() {
    try { render(await api("/me/report")); }
    catch (error) {
      if (error.status === 401) root.replaceChildren(el("p", "", "Sign in to see your report."), link("Sign in", "/?auth=login&returnTo=/mock-tests/report.html", "mock-button"));
      else root.replaceChildren(el("p", "", "Your report could not be loaded."), button("Try again", "mock-button", load));
    }
  }
  load();
})();
