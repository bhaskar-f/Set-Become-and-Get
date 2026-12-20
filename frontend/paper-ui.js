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
    folder: '<path d="M3 6h6l2 3h10v11H3z"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/>',
  };
  const NAV = [
    ["home", "/", "home", /^\/$|^\/index\.html$/],
    ["jobs", "/jobs", "work", /^\/(jobs|boards)(\/|$)/],
    ["tools", "/tools/", "document", /^\/tools(\/|$)/],
    ["communities", "/communities", "people", /^\/communities(\/|$)/],
    ["services", "/services", "list", /^\/(services|typing|faqs|notifications)(\/|$)/],
  ];
  // Tools pages have their own menu, so someone working on a file is not pulled to jobs or communities.
  const TOOLS_NAV = [
    ["tools", "/tools/", "document", /^\/tools\/$/],
    ["allTools", "/tools/#allTools", "list", /$^/, "allTools"],
    ["myDocs", "/tools/#myDocs", "folder", /$^/, "myDocs"],
    ["mainSite", "/", "home", /$^/, "navMainSiteShort"],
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
    const items = document.body.hasAttribute("data-tools-app") ? TOOLS_NAV : NAV;
    nav.style.setProperty("--nav-items", items.length);
    nav.replaceChildren(...items.map(([name, href, symbol, match, key = `nav.${name}`]) => {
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
        label.dataset.t = key;
        label.textContent = window.SetBGetPageI18n?.t(key) ?? fallback;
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

  // Show at once that a tap on a link was heard, and offer a retry if the next page stalls.
  function navigationFeedback() {
    let timers = [];
    const clear = () => {
      timers.forEach(clearTimeout);
      timers = [];
      document.querySelectorAll(".nav-progress, .nav-stalled").forEach((item) => item.remove());
    };
    window.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.("a[href]");
      if (!link || link.target || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search && link.getAttribute("href").includes("#")) return;
      clear();
      const bar = document.createElement("div");
      bar.className = "nav-progress";
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-label", "Opening page");
      document.body.append(bar);
      timers.push(setTimeout(() => {
        const note = document.createElement("div");
        note.className = "nav-stalled";
        note.setAttribute("role", "status");
        note.append("Still opening… ");
        const retry = document.createElement("button");
        retry.type = "button";
        retry.textContent = "Try again";
        retry.addEventListener("click", () => location.assign(url.href));
        note.append(retry);
        document.body.append(note);
      }, 6000));
      timers.push(setTimeout(clear, 30000));
    });
    window.addEventListener("pageshow", clear);
  }

  // Fetch a page's public data as soon as the visitor reaches for its link.
  function prefetchData() {
    if (typeof apiResponse !== "function") return;
    if (navigator.connection?.saveData) return;
    const wanted = {
      "/jobs": ["/boards?page=1&limit=100", "/jobs?page=1&limit=20"],
      "/communities": ["/boards?page=1&limit=100"],
      "/boards": ["/boards?page=1&limit=100"],
      "/faqs": ["/faqs?page=1&limit=20"],
    };
    const done = new Set();
    const warm = (path) => {
      if (!wanted[path] || done.has(path) || path === location.pathname) return;
      done.add(path);
      wanted[path].forEach((request) => apiResponse(request).catch(() => done.delete(path)));
    };
    ["pointerover", "touchstart", "focusin"].forEach((name) => document.addEventListener(name, (event) => {
      const link = event.target.closest?.("a[href]");
      if (link && link.origin === location.origin) warm(link.pathname);
    }, { passive: true }));
    // The jobs list is the usual next step from the home page.
    if (location.pathname === "/") setTimeout(() => warm("/jobs"), 2500);
  }

  // WhatsApp, Telegram and social channels. The Super Admin sets the links;
  // an icon without a link is shown as "coming soon".
  const SOCIAL = [
    ["whatsapp", "WhatsApp channel", '<path d="M4 20l1.2-4A8 8 0 1 1 8.4 19L4 20z"/><path d="M9 8.5c0 3.5 3 6.5 6.500 6.500l1-1.500-2.200-1-1 1c-1.300-.6-2.200-1.500-2.800-2.800l1-1-1-2.200z"/>'],
    ["telegram", "Telegram channel", '<path d="M21 4L3 11l5.500 2L18 7l-7.500 7.500V20l3-3.500 4.500 3.500z"/>'],
    ["youtube", "YouTube", '<rect x="2.500" y="5.500" width="19" height="13" rx="4"/><path d="M10 9.500v5l5-2.500z"/>'],
    ["instagram", "Instagram", '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.500"/><path d="M16.800 7.200h.01"/>'],
    ["facebook", "Facebook", '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>'],
    ["x", "X", '<path d="M5 4l14 16M19 4L5 20"/>'],
    ["linkedin", "LinkedIn", '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 11v5M8 8h.01M12 16v-5M12 13c0-2.500 4-3 4 0v3"/>'],
  ];
  function socialLinks() {
    const footer = document.querySelector("footer.site-footer, footer.paper-page-footer");
    if (!footer || document.querySelector(".social-strip") || document.body.classList.contains("user-workspace-route")) return;
    // The app has no footer; its channels and information links live on the Services tab.
    const inApp = navigator.userAgent.includes("SetBecomeGetApp");
    if (inApp && !/^\/services\/?$/.test(location.pathname)) return;
    const strip = document.createElement("nav");
    strip.className = "social-strip";
    strip.setAttribute("aria-label", "Follow Set Become Get");
    const title = document.createElement("p");
    title.textContent = "Follow Set Become Get";
    const row = document.createElement("div");
    strip.append(title, row);
    const draw = (links) => row.replaceChildren(...SOCIAL.map(([key, label, path]) => {
      const url = String(links?.[key] || "");
      const item = document.createElement(url.startsWith("https://") ? "a" : "span");
      item.className = `social-icon social-${key}`;
      if (item.tagName === "A") { item.href = url; item.target = "_blank"; item.rel = "noopener noreferrer"; }
      else item.setAttribute("role", "img");
      const name = item.tagName === "A" ? label : `${label} (coming soon)`;
      item.setAttribute("aria-label", name);
      item.title = name;
      item.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
      return item;
    }));
    draw({});
    if (inApp) {
      const links = document.createElement("div");
      links.className = "app-info-links";
      links.append(...[["About", "/about"], ["Contact", "/contact"], ["FAQs", "/faqs"], ["Privacy", "/privacy"], ["Terms", "/terms"]].map(([text, href]) => {
        const link = document.createElement("a");
        link.href = href;
        link.textContent = text;
        return link;
      }));
      const note = document.createElement("p");
      note.textContent = "Set Become Get is not a government website. Always apply on the official site.";
      strip.append(links, note);
    }
    footer.before(strip);
    // Pages marked data-local-only (the file tools) never contact the API: they use the copy made at build time.
    if (document.body.hasAttribute("data-local-only")) {
      fetch("/site-links.json")
        .then((response) => response.json())
        .then((links) => draw(links))
        .catch(() => {});
      return;
    }
    fetch(`${window.JPEDIA_CONFIG?.API_BASE_URL || "/api"}/site-links`)
      .then((response) => response.json())
      .then((result) => { if (result.success) draw(result.data); })
      .catch(() => {});
  }

  if (navigator.userAgent.includes("SetBecomeGetApp")) document.documentElement.classList.add("in-app");

  ready(() => {
    if (document.body.classList.contains("admin-shell")) return;
    socialLinks();
    navigationFeedback();
    prefetchData();
    if (!document.body.classList.contains("user-workspace-route")) bottomNav();
    languageMenu();
    typingDemo();
  });
})();
