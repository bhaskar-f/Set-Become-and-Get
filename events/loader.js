// The start line: the words get typed as the home page loads. Shown once per visit, never on a race screen.
(() => {
  const box = document.getElementById("start");
  const home = location.pathname === "/" && !location.search;
  let seen = false;
  try { seen = sessionStorage.getItem("started") === "1"; } catch { /* private mode */ }
  if (!home || seen || matchMedia("(prefers-reduced-motion: reduce)").matches) return box.remove();

  const words = "On your marks, get set, type!";
  const line = box.querySelector(".start-line"), runner = box.querySelector(".start-runner"), bar = box.querySelector(".start-track i"), count = box.querySelector(".start-count");
  const letters = [...words].map((c) => Object.assign(document.createElement("span"), { textContent: c }));
  line.append(...letters);
  box.hidden = false;
  document.documentElement.style.overflow = "hidden";

  // How far the site really is: the script has started, the page is drawn, the crowd is seated.
  let loaded = 0.3, shown = 0, done = false;
  const began = performance.now();
  addEventListener("start:page", () => { loaded = Math.max(loaded, 0.7); });
  addEventListener("start:crowd", () => { loaded = 1; });
  const leave = () => {
    if (done) return;
    done = true;
    try { sessionStorage.setItem("started", "1"); } catch { /* private mode */ }
    document.documentElement.style.overflow = "";
    box.classList.add("gone");
    setTimeout(() => box.remove(), 450);
    removeEventListener("keydown", leave);
  };
  const step = (now) => {
    if (done) return;
    const time = now - began;
    // Never faster than the eye can read, never ahead of what has loaded.
    shown = Math.max(shown, Math.min(loaded, time / 1700));
    const typed = Math.floor(shown * words.length);
    letters.forEach((l, i) => { l.className = i < typed ? "ok" : i === typed ? "cur" : ""; });
    bar.style.transform = `scaleX(${shown})`;
    runner.style.left = `${shown * 100}%`;
    count.textContent = `${Math.round(shown * 100)}%`;
    if (shown >= 1) return setTimeout(leave, 450);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(leave, 7000); // a slow connection never keeps anyone here
  box.addEventListener("click", leave);
  addEventListener("keydown", leave);
})();
