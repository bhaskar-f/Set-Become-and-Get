// The top bar, the phone menu and the footer, the same on every page.
import { home, icon, night } from "./art.js";
const JOIN = "/race", here = location.pathname.replace(/\/$/, "") || "/";
export const PAGES = [["/how", "How to play", "keys", "Phone or computer"], ["/prizes", "Prizes", "cup", "What you can win"], ["/rules", "Rules", "book", "What is fair"], ["/points", "Points", "medal", "How you are scored"]];
// Fonts are added from here, so that a slow or blocked font server never stops the rest of the page from working.
export const fonts = new Promise((done) => {
  const early = document.getElementById("fonts");
  if (!early) return done();
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: early.href, onload: done, onerror: done }));
  setTimeout(done, 2500);
});
const BOARD = ["/leaderboard", "Leaderboard", "people", "Fastest so far"];
const join = `<a class="go" href="${JOIN}">Join</a>`;
const link = ([url, name]) => `<a href="${url}"${url === here ? ' aria-current="page"' : ""}>${name}</a>`;
const bar = document.querySelector("header"), foot = document.querySelector("footer"), root = document.documentElement;
bar.innerHTML = `<a class="logo" href="/"><img src="/logo.png" alt="setbget, home" width="118" height="40"></a><nav class="wide" aria-label="Main">${[...PAGES, BOARD].map(link).join("")}${join}</nav>
  <div class="small">${join}<button type="button" id="menu" aria-label="Menu" aria-expanded="false" aria-controls="sheet"><i></i><i></i><i></i></button></div>
  <nav id="sheet" aria-label="Menu" hidden>${[...PAGES, BOARD, ["https://wa.me/918515957599", "WhatsApp", "chat", "Ask a question"]].map(([url, name, pic, about]) => `<a href="${url}"${url === here ? ' aria-current="page"' : ""}><canvas data-icon="${pic}"></canvas><span><b>${name}</b>${about}</span></a>`).join("")}</nav>`;
const button = bar.querySelector("#menu"), sheet = bar.querySelector("#sheet");
const open = (on) => { sheet.hidden = !on; button.setAttribute("aria-expanded", on); button.setAttribute("aria-label", on ? "Close menu" : "Menu"); root.classList.toggle("menu", on); };
button.addEventListener("click", () => open(sheet.hidden)); sheet.addEventListener("click", (e) => e.target.closest("a") && open(false));
addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) { open(false); button.focus(); } });
document.addEventListener("click", (e) => { if (!sheet.hidden && !bar.contains(e.target)) open(false); });
matchMedia("(min-width: 821px)").addEventListener("change", () => open(false));
foot.innerHTML = `<div class="sky"><canvas id="night" aria-hidden="true"></canvas><div class="wish"><h2>See you at midnight</h2><p>Help type the first words of 2027.</p><a class="btn" href="/words">Open the wall</a></div></div>
  <nav class="shops" aria-label="Contact and more">${[["tel:+918515957599", "phone", "Call us", "+91 85159 57599"], ["https://wa.me/918515957599", "chat", "WhatsApp", "Ask a question"], ["mailto:setbget.events@gmail.com", "mail", "Email", "setbget.events@<wbr>gmail.com"], ["/rules", "book", "Rules", "All the details"], ["/rules#privacy", "lock", "Privacy", "What we store"], ["https://www.setbget.in", "home", "Set Become Get", "Our main site"]].map(([url, pic, name, about]) => `<a href="${url}"><i></i><canvas data-icon="${pic}"></canvas><b>${name}</b><span>${about}</span></a>`).join("")}</nav>
  <canvas id="walk" aria-hidden="true"></canvas><p class="end">Get Set Type is run by Set Become Get. All times are India time.</p>`;
for (const c of document.querySelectorAll("[data-icon]")) icon(c);
night(document.querySelector("#night")); home(document.querySelector("#walk"));
// On the home page the bar has no Join button while the big one is on screen. Once that leaves, the bar follows with its own.
const big = document.querySelector(".act .btn, .title .btn");
if (big) { root.classList.add("home"); new IntersectionObserver(([e]) => { const past = !e.isIntersecting && e.boundingClientRect.top < 0; root.classList.toggle("past", past); if (!past) open(false); }).observe(big); } else root.classList.add("past");
