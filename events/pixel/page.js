// Pictures and small tools for the detail pages.
import { PAGES } from "./shell.js";
import { DAY, course, device, icon, podium, prize, rule, still3 as item, spot } from "./art.js";
import { stage } from "./px.js";
import { event } from "./when.js";
const $ = (s) => document.querySelector(s), all = (s) => document.querySelectorAll(s), here = location.pathname.replace(/\/$/, "");
$("#more").innerHTML = PAGES.filter(([url]) => url !== here).map(([url, name, pic, about]) => `<a href="${url}"><canvas data-icon="${pic}"></canvas><span><b>${name}</b>${about}</span></a>`).join("");
for (const c of all("#more [data-icon]")) icon(c);
for (const c of all("[data-day]")) stage(c, DAY[c.dataset.day]());
for (const c of all("[data-rule]")) rule(c, c.dataset.rule, c.dataset.rule === "hands");
for (const c of all("[data-item]")) item(c, c.dataset.item);
for (const c of all("[data-device]")) device(c, c.dataset.device);
for (const c of all("[data-spot]")) spot(c, c.dataset.spot);
if ($("#podium")) podium($("#podium")); if ($("#tee")) prize($("#tee"));

// Points page: type a line and see what each word is worth, using the race's own sum.
if ($("#sum")) {
  const words = "quick hands win races".split(" "), box = $("#sum");
  const draw = () => { const got = box.value.toLowerCase().split(" "), last = got.length - 1; let total = 0;
    $("#worth").innerHTML = words.map((w, i) => { const now = i === last, done = i < last, ok = got[i] === w, n = ok && done ? w.length + 1 : 0; total += n; return `<li class="${done ? (ok ? "ok" : "no") : now ? "now" : ""}"><b>${w}</b><span>${done ? (ok ? "+" + n : "0") : w.length + 1}</span></li>`; }).join("");
    $("#total").textContent = `${total} letters so far. That is ${Math.round((total / 5) * 10) / 10} words.`; };
  box.addEventListener("input", draw); draw();
}
// Points page: the final's scale.
if ($("#course")) {
  const MARK = { phone: { mid: 35, fast: 55 }, keyboard: { mid: 45, fast: 75 } }, range = $("#speed"); let on = "phone";
  const points = () => Math.max(0, Math.round((100 + (100 * (range.value - MARK[on].mid)) / (MARK[on].fast - MARK[on].mid)) * 10) / 10), track = course($("#course"), points);
  const draw = () => { const p = points(); $("#says").innerHTML = `<b>${range.value}</b> words a minute on a ${on} <span>=</span> <b>${p}</b> points`; range.setAttribute("aria-valuetext", `${range.value} words a minute, ${p} points`); for (const b of all("[data-on]")) b.setAttribute("aria-pressed", b.dataset.on === on); track.redraw(); };
  range.addEventListener("input", draw); for (const b of all("[data-on]")) b.addEventListener("click", () => { on = b.dataset.on; draw(); }); draw();
  event.then(({ config }) => { if (config.markers) { Object.assign(MARK, config.markers); draw(); } }, () => {});
}
