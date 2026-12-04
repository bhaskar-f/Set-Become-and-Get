// Daily Learning page: pick a date on the calendar, then read that day, its week or its month.
// The address keeps the choice (?date=YYYY-MM-DD&view=day|week|month) so it can be shared.
(() => {
  const API = window.JPEDIA_CONFIG?.API_BASE_URL || "/api";
  const $ = (selector) => document.querySelector(selector);
  const make = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  // Dates are plain YYYY-MM-DD strings handled in UTC, so time zones cannot shift a day.
  const toDate = (value) => new Date(`${value}T00:00:00Z`);
  const iso = (date) => date.toISOString().slice(0, 10);
  const addDays = (value, count) => iso(new Date(toDate(value).getTime() + count * 86400000));
  const monthStart = (value) => `${value.slice(0, 7)}-01`;
  const monthEnd = (value) => { const d = toDate(monthStart(value)); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); };
  const shiftMonth = (value, count) => { const d = toDate(monthStart(value)); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + count, 1))); };
  const weekStart = (value) => addDays(value, -((toDate(value).getUTCDay() + 6) % 7));
  const format = (value, options) => toDate(value).toLocaleDateString("en-IN", { timeZone: "UTC", ...options });

  let today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const params = new URLSearchParams(location.search);
  const requested = params.get("date");
  let selected = /^\d{4}-\d{2}-\d{2}$/.test(requested || "") && !Number.isNaN(toDate(requested).getTime()) && requested <= today ? requested : today;
  let view = ["day", "week", "month"].includes(params.get("view")) ? params.get("view") : "day";
  // With no date in the address, show the latest day that has cards.
  let openLatest = !requested;
  let latest = null;
  let days = new Map();
  let ticket = 0;

  function range() {
    if (view === "week") return [weekStart(selected), addDays(weekStart(selected), 6)];
    if (view === "month") return [monthStart(selected), monthEnd(selected)];
    return [selected, selected];
  }

  function renderCalendar() {
    $("#monthLabel").textContent = format(selected, { month: "long", year: "numeric" });
    $("#nextMonth").disabled = monthEnd(selected) >= today;
    const grid = $("#calendar");
    grid.replaceChildren();
    const first = monthStart(selected);
    for (let i = 0; i < (toDate(first).getUTCDay() + 6) % 7; i++) grid.append(make("span"));
    const [from, to] = range();
    for (let date = first; date <= monthEnd(selected); date = addDays(date, 1)) {
      const button = make("button", "", String(toDate(date).getUTCDate()));
      button.type = "button";
      button.disabled = date > today;
      const has = days.has(date);
      button.classList.toggle("has-cards", has);
      button.classList.toggle("in-range", date >= from && date <= to);
      button.classList.toggle("is-today", date === today);
      button.setAttribute("aria-pressed", String(date === selected));
      button.setAttribute("aria-label", `${format(date, { day: "numeric", month: "long" })}${has ? ", has cards" : ""}`);
      button.addEventListener("click", () => select(date, "day"));
      grid.append(button);
    }
  }

  function affairCard(item) {
    const card = make("article", "learn-card");
    card.append(make("h4", "", item.title));
    if (item.imageUrl && /^https:\/\//i.test(item.imageUrl)) { const img = make("img"); img.src = item.imageUrl; img.alt = ""; img.loading = "lazy"; card.append(img); }
    card.append(make("p", "", item.summary));
    if (item.whyItMatters) card.append(make("span", "learn-label", "Why it matters"), make("p", "", item.whyItMatters));
    const takeaways = item.importantTakeaways?.length ? item.importantTakeaways : item.takeaway ? [item.takeaway] : [];
    if (takeaways.length) { const list = make("ul"); takeaways.forEach((text) => list.append(make("li", "", text))); card.append(make("span", "learn-label", "Takeaways"), list); }
    if (item.source) {
      const source = make("p", "learn-source", `Source: ${item.source}`);
      if (/^https?:\/\//i.test(item.sourceUrl || "")) { const link = make("a", "", " · Read source ↗"); link.href = item.sourceUrl; link.target = "_blank"; link.rel = "noopener noreferrer"; source.append(link); }
      card.append(source);
    }
    return card;
  }

  function wordRow(item) {
    const row = make("div", "learn-word");
    const head = make("div", "learn-word-head");
    head.append(make("strong", "", item.word));
    const detail = [item.partOfSpeech, item.pronunciation].filter(Boolean).join(" · ");
    if (detail) head.append(make("span", "", detail));
    row.append(head, make("p", "", item.meaning));
    if (item.example) row.append(make("p", "learn-example", `“${item.example}”`));
    if (item.synonyms) row.append(make("p", "learn-source", `Synonyms: ${item.synonyms}`));
    return row;
  }

  function daySheet(day) {
    const sheet = make("section", "learn-sheet");
    if (view !== "day") sheet.append(make("h3", "learn-day-title", format(day.date, { weekday: "long", day: "numeric", month: "long" })));
    if (day.currentAffairs?.length) {
      sheet.append(make("span", "learn-label", `Current affairs · ${day.currentAffairs.length}`));
      day.currentAffairs.forEach((item) => sheet.append(affairCard(item)));
    }
    if (day.vocabulary?.length) {
      sheet.append(make("span", "learn-label", `Vocabulary · ${day.vocabulary.length}`));
      day.vocabulary.forEach((item) => sheet.append(wordRow(item)));
    }
    return sheet;
  }

  function renderResults() {
    const [from, to] = range();
    $("#rangeTitle").textContent = view === "day" ? format(selected, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : view === "week" ? `${format(from, { day: "numeric", month: "short" })} – ${format(to, { day: "numeric", month: "short", year: "numeric" })}`
        : format(selected, { month: "long", year: "numeric" });
    const found = [...days.values()].filter((day) => day.date >= from && day.date <= to).sort((a, b) => b.date.localeCompare(a.date));
    const results = $("#results");
    results.replaceChildren();
    if (!found.length) {
      results.append(make("p", "learn-empty", view === "day" ? (selected === today ? "Today's cards are not out yet. They are posted at the end of the day." : "No cards were published on this day.") : `No cards were published in this ${view}.`));
      return;
    }
    if (view !== "day") {
      const total = (key) => found.reduce((sum, day) => sum + (day[key]?.length || 0), 0);
      results.append(make("p", "learn-count", `${found.length} day${found.length === 1 ? "" : "s"} · ${total("currentAffairs")} current affairs · ${total("vocabulary")} words`));
    }
    found.forEach((day) => results.append(daySheet(day)));
  }

  async function load() {
    const mine = ++ticket;
    // The calendar's month plus the whole selected week, which can cross into a neighbouring month.
    const from = [monthStart(selected), weekStart(selected)].sort()[0];
    const to = [monthEnd(selected), addDays(weekStart(selected), 6)].sort()[1];
    $("#results").replaceChildren(make("p", "learn-empty", "Loading…"));
    try {
      const response = await fetch(`${API}/daily-learning?from=${from}&to=${to}`);
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error("request failed");
      if (mine !== ticket) return;
      today = result.data.today;
      latest = result.data.latest;
      days = new Map(result.data.days.map((day) => [day.date, day]));
      if (openLatest) {
        openLatest = false;
        if (view === "day" && latest && !days.has(selected)) return select(latest, "day");
      }
      renderCalendar();
      renderResults();
    } catch {
      if (mine !== ticket) return;
      days = new Map();
      renderCalendar();
      const retry = make("button", "tool-chip", "Try again");
      retry.type = "button";
      retry.addEventListener("click", load);
      $("#results").replaceChildren(make("p", "learn-empty", "Daily Learning could not be loaded."), retry);
    }
  }

  function select(date, nextView = view) {
    selected = date > today ? today : date;
    view = nextView;
    history.replaceState(null, "", `?date=${selected}&view=${view}`);
    document.querySelectorAll("[data-view]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.view === view)));
    load();
  }

  document.querySelectorAll("[data-view]").forEach((chip) => chip.addEventListener("click", () => select(selected, chip.dataset.view)));
  $("#lastWeek").addEventListener("click", () => select(addDays(weekStart(today), -7), "week"));
  $("#lastMonth").addEventListener("click", () => select(shiftMonth(today, -1), "month"));
  $("#prevMonth").addEventListener("click", () => select(shiftMonth(selected, -1)));
  $("#nextMonth").addEventListener("click", () => select(shiftMonth(selected, 1)));
  $("#goToday").addEventListener("click", () => select(today, "day"));
  select(selected, view);
})();
