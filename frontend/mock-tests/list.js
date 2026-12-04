// Mock test list in the website's design: streak, daily challenge, weekly contest and practice by exam.
(() => {
  const API = window.JPEDIA_CONFIG?.API_BASE_URL || "/api";
  const params = new URLSearchParams(location.search);
  // Older links pointed here with ?test=; the exam screen now has its own page.
  if (params.get("test")) { location.replace(`/mock-tests/exam.html?test=${encodeURIComponent(params.get("test"))}`); return; }
  const root = document.getElementById("mocks");
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const link = (text, href, cls) => { const a = el("a", cls, text); a.href = href; return a; };
  const examUrl = (slug) => `/mock-tests/exam.html?test=${encodeURIComponent(slug)}`;
  const istDate = (time = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(time);
  const when = (value) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const wait = (value) => { const minutes = Math.max(0, Math.round((new Date(value) - Date.now()) / 60000)); const d = Math.floor(minutes / 1440), h = Math.floor(minutes / 60) % 24; return d ? `${d}d ${h}h` : h ? `${h}h ${minutes % 60}m` : `${minutes}m`; };
  async function api(path) {
    let response = await fetch(`${API}${path}`, { credentials: "include" });
    if (response.status === 401 && (await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" })).ok) response = await fetch(`${API}${path}`, { credentials: "include" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw Object.assign(new Error("Request failed"), { status: response.status });
    return result.data;
  }

  function card(test, done, eyebrow) {
    const node = el("article", "mock-card");
    node.append(el("span", "mock-label", eyebrow || test.exam || "General Practice"), el("h3", "", test.title), el("p", "", `${test.questions} questions · ${test.durationMinutes} minutes · +${test.marksCorrect} / −${test.negativeMarks}`));
    if (test.phase === "upcoming") node.append(el("p", "mock-when", `Opens ${when(test.opensAt)} · in ${wait(test.opensAt)}`));
    if (test.phase === "live") node.append(el("p", "mock-when", done ? "Done. Solutions open after it closes." : `Closes in ${wait(test.closesAt)}`));
    const label = test.phase === "upcoming" ? "See details" : done ? "Result and leaderboard" : test.phase === "live" ? "Start ranked test" : "Practise";
    node.append(link(label, examUrl(test.slug), `mock-button${test.phase === "live" && !done ? " is-main" : ""}`));
    return node;
  }

  function streakCard(me) {
    const node = el("aside", "mock-card mock-streak");
    if (!me) {
      node.append(el("span", "mock-label", "Your streak"), el("p", "", "Sign in to keep a streak and appear on the leaderboard."), link("Sign in", "/?auth=login&returnTo=/mock-tests/", "mock-button"));
      return node;
    }
    node.append(el("span", "mock-label", "Daily streak"), el("strong", "mock-big", String(me.streak)), el("p", "", me.streak === 1 ? "day in a row" : "days in a row"));
    const today = istDate(), first = `${today.slice(0, 7)}-01`;
    const grid = el("div", "mock-month");
    const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
    for (let i = 0; i < lead; i++) grid.append(el("span"));
    const length = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
    for (let day = 1; day <= length; day++) {
      const date = `${today.slice(0, 8)}${String(day).padStart(2, "0")}`;
      const cell = el("span", `${me.days.includes(date) ? "is-done" : ""}${date === today ? " is-today" : ""}`.trim(), String(day));
      if (me.days.includes(date)) cell.setAttribute("aria-label", `${day}, completed`);
      grid.append(cell);
    }
    node.append(grid);
    return node;
  }

  function block(title, ...children) {
    const section = el("section", "mock-block");
    section.append(el("h2", "", title), ...children);
    return section;
  }

  async function load() {
    let tests, catalogue, me = null;
    try {
      [tests, catalogue] = await Promise.all([api("/mock-tests"), fetch("/data/exam-catalogue.json").then((r) => { if (!r.ok) throw new Error("catalogue"); return r.json(); })]);
    } catch {
      const retry = el("button", "mock-button", "Try again"); retry.type = "button"; retry.addEventListener("click", load);
      root.replaceChildren(el("p", "", "Mock tests could not be loaded."), retry);
      return;
    }
    try { me = await api("/mock-tests/me"); } catch { me = null; }
    const done = new Set(me?.attempted || []);
    const grid = (items) => { const g = el("div", "mock-grid"); items.forEach((i) => g.append(i)); return g; };
    const current = (kind) => {
      const live = tests.filter((t) => t.kind === kind && t.phase === "live");
      const next = tests.filter((t) => t.kind === kind && t.phase === "upcoming").sort((a, b) => a.opensAt.localeCompare(b.opensAt)).slice(0, 1);
      return live.length ? live : next;
    };
    const daily = current("daily"), weekly = current("weekly");
    const top = el("div", "mock-top"), now = el("div", "mock-now");
    now.append(block("Today's challenge", daily.length ? grid(daily.map((t) => card(t, done.has(t.slug)))) : el("p", "", "No daily challenge today.")),
      block("Weekly contest", weekly.length ? grid(weekly.map((t) => card(t, done.has(t.slug)))) : el("p", "", "The next weekly contest has not been scheduled yet.")));
    top.append(now, streakCard(me));

    let category = params.get("category") || "", exam = params.get("exam") || "";
    const chips = el("div", "mock-chips"), select = el("select", "mock-select"), list = el("div", "mock-grid");
    chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Exam category"); select.setAttribute("aria-label", "Exam");
    // Practice list: anytime tests and past daily or weekly papers.
    const practice = tests.filter((t) => t.phase === "practice" || t.phase === "closed");
    const categoryOf = (t) => catalogue.categories.find((c) => c.exams.includes(t.exam))?.id || "general";
    function render() {
      if (!catalogue.categories.some((c) => c.id === category)) category = "";
      chips.replaceChildren(...[{ id: "", name: "All" }, ...catalogue.categories].map((c) => {
        const chip = el("button", "mock-chip", `${c.name} (${practice.filter((t) => !c.id || categoryOf(t) === c.id).length})`);
        chip.type = "button"; chip.setAttribute("aria-pressed", String(c.id === category));
        chip.addEventListener("click", () => { category = c.id; exam = ""; render(); });
        return chip;
      }));
      const group = catalogue.categories.find((c) => c.id === category);
      select.hidden = !group;
      if (group) {
        select.replaceChildren(new Option(`All ${group.name} exams`, ""), ...group.exams.map((n) => new Option(n, n)));
        select.value = group.exams.includes(exam) ? exam : "";
        exam = select.value;
      }
      const query = new URLSearchParams();
      if (category) query.set("category", category);
      if (exam) query.set("exam", exam);
      history.replaceState(null, "", query.toString() ? `?${query}` : location.pathname);
      const shown = practice.filter((t) => (!category || categoryOf(t) === category) && (!exam || t.exam === exam));
      list.replaceChildren(...shown.map((t) => card(t, done.has(t.slug), t.kind === "practice" ? t.exam : `${t.exam} · ${t.kind} · ${t.date}`)));
      if (!shown.length) list.append(el("p", "", `No practice tests for ${exam || group?.name || "this choice"} yet.`));
    }
    select.addEventListener("change", () => { exam = select.value; render(); });
    const parts = [top, block("Practice by exam", chips, select, list)];
    if (me) parts.splice(1, 0, link("My weakness report and mistake notebook →", "/mock-tests/report.html", "mock-row"));
    if (me?.recent.length) {
      const results = el("div", "mock-card");
      me.recent.slice(0, 8).forEach((r) => results.append(link(`${r.title}: ${r.score} / ${r.maxScore}`, examUrl(r.slug), "mock-row")));
      parts.push(block("Your results", results));
    }
    root.replaceChildren(...parts);
    render();
  }
  load();
})();
