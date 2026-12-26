// The start line: the words get typed as the home page loads. Shown once per visit, never on a race screen.
(() => {
  // Google sends people back to the front page; take them on to their race.
  const back = new URLSearchParams(location.search).get("auth");
  if (back) return location.replace(back === "success" ? "/race" : "/race?auth=failed");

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

  // One letter at a time, like someone typing. The 3D keyboard is built only after this screen has gone,
  // because building it can freeze the page for a moment and the typing would jump.
  let typed = 0, drawn = false, done = false, timer;
  const show = () => {
    letters.forEach((l, i) => { l.className = i < typed ? "ok" : ""; });
    letters[Math.min(typed, words.length - 1)].classList.add(typed < words.length ? "cur" : "end");
    const part = typed / words.length;
    bar.style.transform = `scaleX(${part})`;
    runner.style.left = `${part * 100}%`;
    count.textContent = `${Math.round(part * 100)}%`;
  };
  const type = () => {
    // The last third waits for the page itself, with the cursor blinking where it stopped.
    const ready = typed < 20 || drawn;
    box.classList.toggle("waiting", !ready);
    if (ready) { typed += 1; show(); }
    if (typed >= words.length) { timer = setTimeout(leave, 500); return; }
    timer = setTimeout(type, words[typed - 1] === "," ? 180 : 45 + Math.random() * 40);
  };
  const leave = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    try { sessionStorage.setItem("started", "1"); } catch { /* private mode */ }
    document.documentElement.style.overflow = "";
    box.classList.add("gone");
    setTimeout(() => { box.remove(); dispatchEvent(new Event("start:done")); }, 420);
    removeEventListener("keydown", leave);
  };
  addEventListener("start:page", () => { drawn = true; });
  show();
  timer = setTimeout(type, 250);
  setTimeout(leave, 7000); // a slow connection never keeps anyone here
  box.addEventListener("click", leave);
  addEventListener("keydown", leave);
})();
