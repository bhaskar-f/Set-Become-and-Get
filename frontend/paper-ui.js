/* Small interface pieces for the paper design:
   - a language menu that opens below its button (replaces the native popup)
   - the self-typing line in the Typing Arena teaser */
(() => {
  // Wait until every deferred page script has run, so this menu is the one that stays.
  const ready = (fn) => (document.readyState === "complete" ? fn() : document.addEventListener("DOMContentLoaded", fn, { once: true }));

  function languageMenu() {
    const select = document.querySelector("#localeSelector");
    const label = select?.closest(".locale-selector-label");
    if (!select || !label || label.querySelector(".paper-lang")) return;

    const wrap = document.createElement("div");
    wrap.className = "paper-lang";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "paper-lang-button";
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");
    const current = document.createElement("span");
    const chevron = document.createElement("span");
    chevron.className = "paper-lang-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = "▾";
    button.append(current, chevron);

    const list = document.createElement("ul");
    list.className = "paper-lang-menu";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", select.getAttribute("aria-label") || "Language");
    list.hidden = true;
    const items = [...select.options].map((option) => {
      const item = document.createElement("li");
      item.setAttribute("role", "option");
      item.tabIndex = -1;
      item.dataset.value = option.value;
      item.lang = option.value;
      item.textContent = option.textContent;
      item.addEventListener("click", () => choose(option.value));
      list.append(item);
      return item;
    });

    function sync() {
      const option = select.options[select.selectedIndex];
      current.textContent = option ? option.textContent : "";
      button.setAttribute("aria-label", `${select.getAttribute("aria-label") || "Language"}: ${current.textContent}`);
      items.forEach((item) => item.setAttribute("aria-selected", String(item.dataset.value === select.value)));
    }
    function open() {
      list.hidden = false;
      button.setAttribute("aria-expanded", "true");
      (items.find((item) => item.dataset.value === select.value) || items[0]).focus();
    }
    function close(focusButton) {
      list.hidden = true;
      button.setAttribute("aria-expanded", "false");
      if (focusButton) button.focus();
    }
    function choose(value) {
      if (select.value !== value) {
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      sync();
      close(true);
    }

    button.addEventListener("click", () => (list.hidden ? open() : close(false)));
    button.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); open(); }
    });
    list.addEventListener("keydown", (event) => {
      const index = items.indexOf(document.activeElement);
      if (event.key === "ArrowDown") { event.preventDefault(); items[Math.min(items.length - 1, index + 1)].focus(); }
      else if (event.key === "ArrowUp") { event.preventDefault(); items[Math.max(0, index - 1)].focus(); }
      else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (index >= 0) choose(items[index].dataset.value); }
      else if (event.key === "Escape" || event.key === "Tab") close(event.key === "Escape");
    });
    document.addEventListener("click", (event) => { if (!wrap.contains(event.target)) close(false); });
    document.addEventListener("setbget:localechange", sync);
    select.addEventListener("change", sync);

    select.classList.add("visually-hidden");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    wrap.append(button, list);
    label.append(wrap);
    sync();
  }

  function typingDemo() {
    const done = document.querySelector(".typing-done");
    const rest = document.querySelector(".typing-rest");
    if (!done || !rest) return;
    const line = rest.textContent;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      done.textContent = line.slice(0, 16);
      rest.textContent = line.slice(16);
      return;
    }
    let count = 0;
    setInterval(() => {
      count = count > line.length + 12 ? 0 : count + 1;
      const n = Math.min(count, line.length);
      done.textContent = line.slice(0, n);
      rest.textContent = line.slice(n);
    }, 110);
  }

  const ICONS = {
    home: '<path d="M3 11l9-8 9 8M5 10v11h14V10M9 21v-7h6v7"/>',
    work: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18"/>',
    document: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h8"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5a3.5 3.5 0 0 1 0 6.6M18 14.5a6 6 0 0 1 3.5 5.5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/>',
  };
  const NAV = [
    ["home", "/", "home", /^\/$|^\/index\.html$/],
    ["jobs", "/jobs", "work", /^\/(jobs|boards)(\/|$)/],
    ["tools", "/tools/", "document", /^\/tools(\/|$)/],
    ["communities", "/communities", "people", /^\/communities(\/|$)/],
    ["services", "/services", "list", /^\/(services|typing|faqs|notifications)(\/|$)/],
  ];
  function bottomNav() {
    const standalone = document.body.classList.contains("paper-standalone");
    let nav = document.querySelector("#mobileBottomNav");
    if (!nav) {
      nav = document.createElement("nav");
      nav.id = "mobileBottomNav";
      nav.className = "mobile-bottom-nav";
      nav.setAttribute("aria-label", "Mobile navigation");
      document.body.append(nav);
    }
    nav.replaceChildren(...NAV.map(([name, href, symbol, match]) => {
      const link = document.createElement("a");
      const active = match.test(location.pathname);
      link.className = `mobile-bottom-nav-link${active ? " is-active" : ""}`;
      link.href = href;
      if (active) link.setAttribute("aria-current", "page");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("class", "icon");
      svg.setAttribute("aria-hidden", "true");
      svg.innerHTML = ICONS[symbol];
      const label = document.createElement("span");
      const fallback = name[0].toUpperCase() + name.slice(1);
      if (standalone) {
        label.dataset.t = `nav.${name}`;
        label.textContent = window.SetBGetPageI18n?.t(`nav.${name}`) ?? fallback;
      } else {
        const key = `navigation.${name}`;
        label.dataset.i18n = key;
        const translated = window.SetBGetI18n?.t(key);
        label.textContent = translated && translated !== key ? translated : fallback;
      }
      link.append(svg, label);
      return link;
    }));
    if (!standalone) {
      const refresh = () => nav.querySelectorAll("[data-i18n]").forEach((label) => {
        const translated = window.SetBGetI18n?.t(label.dataset.i18n);
        if (translated && translated !== label.dataset.i18n) label.textContent = translated;
      });
      document.addEventListener("setbget:localechange", refresh);
      document.addEventListener("setbget:catalogsready", refresh);
      window.SetBGetI18n?.ready?.then(refresh);
    }
  }

  ready(() => {
    if (document.body.classList.contains("admin-shell")) return;
    if (!document.body.classList.contains("user-workspace-route")) bottomNav();
    languageMenu();
    typingDemo();
  });
})();
