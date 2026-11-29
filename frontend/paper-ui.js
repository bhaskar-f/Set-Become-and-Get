/* Small interface pieces for the paper design:
   - a language menu that opens below its button (replaces the native popup)
   - the self-typing line in the Typing Arena teaser */
(() => {
  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn, { once: true }) : fn());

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

  ready(() => {
    if (document.body.classList.contains("admin-shell")) return;
    languageMenu();
    typingDemo();
  });
})();
