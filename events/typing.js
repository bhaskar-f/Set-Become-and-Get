// The typing box. One word at a time: space moves on, and only the current word can be corrected.
import { html } from "./api.js";

const plain = (value) => value.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u00a0/g, " ");

/** The same sum the server does, for practice alone and the running speed on screen. */
export function score(text, typed, minutes) {
  const target = text.split(" "), got = typed.split(" "), last = got.pop();
  let correct = 0, total = 0;
  got.forEach((word, i) => { if (i >= target.length) return; total += Math.max(word.length, target[i].length) + 1; if (word === target[i]) correct += word.length + 1; });
  const next = target[got.length] || "";
  let same = 0;
  while (same < last.length && last[same] === next[same]) same++;
  correct += same; total += last.length;
  return { wpm: Math.round((correct / 5 / minutes) * 10) / 10, accuracy: total ? Math.floor((correct / total) * 1000) / 10 : 0 };
}

export function typingBox(root, { text, typed = "", onChange }) {
  const target = text.split(" ");
  const done = typed.split(" "); let current = done.pop() || "";
  const signals = { paste: 0, blocked: 0, left: 0, script: 0, keys: 0, gaps: 0, gapSpread: 0, touch: matchMedia("(any-pointer: coarse)").matches };
  // On a phone only a real tap may focus the box: focused by code, an iPhone then refuses to open its keyboard.
  const byTap = matchMedia("(pointer: coarse)").matches;
  let lastAt = 0, sum = 0, squares = 0, open = false, note;
  root.innerHTML = html`<div class="words" aria-hidden="true"><div class="in">${target.map((word) => html`<span>${word}</span> `)}</div></div>
    <label class="note" for="type-here" id="next-word"></label>
    <input id="type-here" type="text" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="next" data-lpignore="true" data-form-type="other" placeholder="${byTap ? "Tap here to type" : ""}" disabled>
    <p class="msg err" role="status"></p>`;
  const input = root.querySelector("input"), inner = root.querySelector(".in"), spans = inner.children, message = root.querySelector(".msg"), next = root.querySelector("#next-word");
  const say = (words) => { message.textContent = words; clearTimeout(note); note = setTimeout(() => { message.textContent = ""; }, 4000); };
  const value = () => done.concat(current).join(" ");
  const mark = (i) => { spans[i].className = done[i] === target[i] ? "ok" : "no"; spans[i].textContent = target[i]; };
  function draw() {
    const i = done.length, word = target[i];
    if (!word) return;
    let same = 0; while (same < current.length && current[same] === word[same]) same++;
    const wrong = current.length > same;
    spans[i].className = "cur";
    spans[i].innerHTML = html`<i>${word.slice(0, same)}</i>${wrong ? html`<u>${word.slice(same, current.length)}</u>` : ""}${word.slice(wrong ? Math.max(same, current.length) : same)}`;
    input.classList.toggle("off", wrong);
    next.textContent = `Type: ${word}`;
    const line = spans[i].offsetTop, height = parseFloat(getComputedStyle(inner).lineHeight);
    inner.style.transform = `translateY(${-Math.max(0, line - spans[0].offsetTop - height)}px)`;
  }
  const put = (text) => { if (input.value !== text) input.value = text; };
  function commit() {
    done.push(current); mark(done.length - 1); current = ""; put(""); draw(); onChange?.(value());
  }
  input.addEventListener("beforeinput", (event) => {
    if (/^insertFrom(Paste|Drop|Yank)|insertFromDictation|insertReplacementText/.test(event.inputType)) { event.preventDefault(); signals[event.inputType === "insertFromPaste" ? "paste" : "blocked"]++; say(event.inputType === "insertReplacementText" ? "Corrections are off in this race. Type each letter." : "Pasting and voice typing do not count."); }
  });
  for (const name of ["paste", "drop"]) input.addEventListener(name, (event) => { event.preventDefault(); signals.paste++; say("Pasting does not count. Type each letter."); });
  // Phones scroll the page when the keyboard opens, which would hide the clock.
  const top = () => { for (const ms of [0, 120, 400]) setTimeout(() => scrollTo(0, 0), ms); };
  input.addEventListener("focus", top); visualViewport?.addEventListener("resize", top);
  input.addEventListener("contextmenu", (event) => event.preventDefault());
  // iPhones report on-screen keys as if they were real ones, so real keys are counted elsewhere only.
  const iphone = /iPhone|iPad/.test(navigator.userAgent);
  input.addEventListener("keydown", (event) => { if (!event.isTrusted) signals.script++; else if (!iphone && event.code && event.code !== "Unidentified" && !event.repeat) signals.keys++; if (event.key === "Enter") { event.preventDefault(); if (current && open) commit(); } });
  input.addEventListener("input", (event) => {
    if (!open) return put(current);
    if (!event.isTrusted) signals.script++;
    const after = plain(input.value);
    let same = 0; while (same < current.length && same < after.length && current[same] === after[same]) same++;
    const added = after.slice(same);
    const spaced = added.endsWith(" ");
    // One key adds one letter. More than that at once is a suggestion, a swipe, voice or a paste.
    if (added.replace(/ $/, "").length > 1 || (spaced && added.length > 1)) {
      signals.blocked++;
      // Autocorrect swaps the word as space is pressed: keep what was really typed and move on.
      if (spaced && same < current.length) return commit();
      put(current);
      return say("Suggestions, swipe and voice do not count. Tap one letter at a time.");
    }
    const at = performance.now(), gap = at - lastAt;
    if (lastAt && gap < 2000) { signals.gaps++; sum += gap; squares += gap * gap; const mean = sum / signals.gaps; signals.gapSpread = Math.round((Math.sqrt(Math.max(0, squares / signals.gaps - mean * mean)) / mean) * 1000) / 1000 || 0; }
    lastAt = at;
    if (spaced) { if (!current) return put(""); if (same < current.length) current = after.trim(); return commit(); }
    current = after.replace(/ /g, "").slice(0, 40); put(current); draw(); onChange?.(value());
  });
  const hidden = () => { if (document.hidden && open) signals.left++; };
  document.addEventListener("visibilitychange", hidden);
  done.forEach((_, i) => { if (spans[i]) mark(i); });
  put(current); draw();
  addEventListener("resize", draw);
  return {
    signals, value,
    ready() { input.disabled = false; if (!byTap) input.focus(); },
    open() { open = true; input.disabled = false; if (!byTap) input.focus({ preventScroll: true }); scrollTo(0, 0); draw(); },
    close() { open = false; input.disabled = true; input.blur(); document.removeEventListener("visibilitychange", hidden); removeEventListener("resize", draw); visualViewport?.removeEventListener("resize", top); clearTimeout(note); },
    say,
  };
}

const FACES = (n) => `/runners/${n}.png`;
/** A picture to share: a result card, or a certificate. Drawn on the person's own device. */
export async function picture({ kind, name, avatar, wpm, accuracy, device, place, round }) {
  const wide = kind === "certificate", c = document.createElement("canvas");
  c.width = wide ? 1600 : 1080; c.height = wide ? 1130 : 1350; c.className = "card";
  const x = c.getContext("2d"), W = c.width, head = (size) => `${Math.round(size * 1.3)}px "Jersey 10",sans-serif`, body = (size, weight = 400) => `${weight} ${size}px "Atkinson Hyperlegible Next",sans-serif`;
  await Promise.all([document.fonts.load(head(40)), document.fonts.load(body(40))]).catch(() => {});
  const image = (src) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
  const [face, logo] = await Promise.all([image(FACES(avatar)), image("/logo.png")]);
  const fit = (text, size, most, font) => { do { x.font = font(size); size -= 4; } while (x.measureText(text).width > most && size > 24); };
  const line = (text, y, font, colour) => { x.font = font; x.fillStyle = colour; x.fillText(text, W / 2, y); };
  x.textAlign = "center";
  const on = device === "phone" ? "on a phone" : "on a keyboard";
  if (wide) {
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, c.height); x.strokeStyle = "#241a3d"; x.lineWidth = 14; x.strokeRect(40, 40, W - 80, c.height - 80); x.fillStyle = "#e9f542"; x.fillRect(47, 47, W - 94, 24);
    if (logo) x.drawImage(logo, W / 2 - 150, 110, 300, 300 * logo.height / logo.width);
    line("Certificate", 310, head(84), "#241a3d"); line(place ? "awarded to" : "This certificate is given to", 385, body(34), "#5b5378");
    fit(name, 110, W - 300, head); x.fillStyle = "#b81f3a"; x.fillText(name, W / 2, 525);
    line(place ? `for finishing number ${place} in the final of` : "for taking part in", 620, body(34), "#5b5378"); line("Get Set Type: the typing race", 700, head(56), "#241a3d");
    line(`${wpm} words a minute, ${accuracy}% accuracy, ${on}`, 785, body(38, 700), "#241a3d"); line("1 January 2027", 850, body(34), "#5b5378"); line("Set Become Get, events.setbget.in", 1000, body(30), "#5b5378");
  } else {
    x.fillStyle = "#241a3d"; x.fillRect(0, 0, W, c.height); x.fillStyle = "#e9f542"; x.fillRect(0, 0, W, 26);
    line("Get Set Type", 150, head(84), "#fff"); if (face) x.drawImage(face, W / 2 - 170, 200, 340, 340);
    fit(name, 76, W - 160, head); x.fillStyle = "#fff"; x.fillText(name, W / 2, 640);
    line(String(wpm), 900, head(260), "#e9f542"); line("words a minute", 970, body(44, 700), "#fff"); line(`${accuracy}% accuracy, ${on}`, 1040, body(38), "#cbc5e2");
    line(round, 1130, body(38), "#cbc5e2"); line("1 January 2027, events.setbget.in", 1270, body(36, 700), "#fff");
  }
  c.setAttribute("role", "img"); c.setAttribute("aria-label", `${name}, ${wpm} words a minute, ${accuracy}% accuracy`);
  return c;
}
export function savePicture(canvas, fileName) {
  canvas.toBlob(async (blob) => {
    const file = new File([blob], fileName, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] }) && matchMedia("(any-pointer: coarse)").matches) { try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === "AbortError") return; } }
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: fileName });
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  });
}
