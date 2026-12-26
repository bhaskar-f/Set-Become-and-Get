// The organiser's page. The server checks the role on every call; this page only shows the tools.
import { html, clock, day } from "./api.js";

export default async function admin({ main, api, mine, go, clean }) {
  const me = await mine();
  if (!me) return go("/race");
  if (!me.account.admin) { main.innerHTML = html`<div class="wrap"><section><h1>Organisers only</h1><p>This account does not have access.</p></section></div>`; return; }
  const $ = (s) => main.querySelector(s);
  let filter = { show: "", device: "", q: "" };
  const say = (text, bad) => { const p = $("#said"); if (p) { p.textContent = text; p.className = bad ? "err" : "note"; } };
  const act = async (work, done) => { say("Working."); try { const result = await work(); await draw(); say(typeof done === "function" ? done(result) : done); } catch (error) { say(error.message, true); } };
  const post = (path, body, method = "POST") => api(`/event/admin${path}`, { method, body, timeout: 60000 });
  const local = (iso) => new Date(Date.parse(iso) + 5.5 * 3600000).toISOString().slice(0, 16);
  const TIMES = [["registrationOpen", "Registration opens"], ["registrationClose", "Registration closes"], ["practiceStart", "Live practice starts"], ["qualifyStart", "Qualifying starts"], ["qualifyEnd", "Qualifying ends"], ["finalStart", "Final starts"], ["wordsOpen", "Shared message opens"]];
  const LIMITS = [["phoneWpm", "Phone speed to check"], ["keyboardWpm", "Keyboard speed to check"], ["burstWpm", "Burst speed to check"], ["leftPage", "Times left the page"], ["blocked", "Blocked suggestions"], ["steadiness", "Rhythm evenness"]];
  // A button that changes the event asks for a second click instead of opening a window.
  const twice = (button, run) => { const label = button.textContent; let armed = 0; button.onclick = () => { if (Date.now() - armed < 5000) { armed = 0; button.textContent = label; return run(); } armed = Date.now(); button.textContent = `Click again: ${label.toLowerCase()}`; setTimeout(() => { if (armed) { armed = 0; button.textContent = label; } }, 5000); }; };

  async function draw() {
    const data = await api("/event/admin"), c = data.config, letters = Object.fromEntries(data.pools.map((p) => [p._id, p]));
    const need = { qualify: c.qualifyMinutes * 700, practice: c.practiceMinutes * 700, final: c.finalMinutes * 700 };
    main.innerHTML = html`<div class="wrap"><section><h1>Organiser</h1><p id="said" class="note" role="status"></p><div class="stats"><div><b class="num">${data.registered}</b>registered</div><div><b class="num">${data.attempts}</b>qualifying attempts</div><div><b class="num">${data.open}</b>typing now or not closed</div></div>
      <h2>Race day steps</h2><ol><li>After ${clock(c.qualifyEnd)}, check the flagged people below and remove results that break the rules.</li><li>Choose the finalists before ${clock(c.finalStart)}.</li><li>After the final, check again, do the video calls, then publish.</li></ol>
      <div class="row">${c.finalistsLocked ? html`<button class="w" id="unlock">Undo finalists</button>` : html`<button id="lock">Choose finalists</button>`}${c.resultsPublished ? html`<button class="w" id="unpublish">Hide results</button>` : html`<button id="publish">Publish results</button>`}</div>
      <p class="note">Final scoring: phone ${c.markers.phone.mid} = 100, ${c.markers.phone.fast} = 200; keyboard ${c.markers.keyboard.mid} = 100, ${c.markers.keyboard.fast} = 200. Set by: ${c.markers.source}.</p></section>
      <section><h2>People</h2><form class="row" id="find"><input type="search" name="q" placeholder="Name" aria-label="Name" value="${filter.q}" style="max-width:220px"><select name="show" aria-label="Show" style="width:auto">${[["", "Everyone"], ["flagged", "Flagged"], ["finalists", "Finalists"], ["removed", "Removed"]].map(([v, t]) => html`<option value="${v}" ${v === filter.show ? "selected" : ""}>${t}</option>`)}</select><select name="device" aria-label="Device" style="width:auto">${[["", "Both devices"], ["phone", "Phones"], ["keyboard", "Keyboards"]].map(([v, t]) => html`<option value="${v}" ${v === filter.device ? "selected" : ""}>${t}</option>`)}</select><button type="submit">Show</button></form><div id="people"></div></section>
      <section><h2>Race texts</h2><p>Paste paragraphs with an empty line between them. Saving replaces the old ones. Use plain English keys only.</p><p>${["qualify", "practice", "final"].map((p) => html`<span class="flag" style="${(letters[p]?.letters || 0) >= need[p] ? "background:#dff3e6;color:#11693a" : ""}">${p}: ${letters[p]?.paragraphs || 0} paragraphs, ${letters[p]?.letters || 0} of ${need[p]} letters needed</span>`)}</p>
      <form id="texts"><select name="pool" aria-label="Round" style="max-width:240px"><option value="qualify">qualify</option><option value="practice">practice</option><option value="final">final</option></select><textarea name="text" rows="8" aria-label="Paragraphs"></textarea><div class="row"><button type="submit">Save these texts</button></div></form></section>
      <section><h2>Reminder emails</h2><p class="${data.email ? "note" : "err"}">${data.email ? "Email is set up. Reminders go by themselves at about 9 am on the practice day and on race day." : "Email is not set up on the server, so no reminders can be sent."}</p>
      ${data.email ? html`<div class="row"><button class="w" data-mail="test">Send a test to me</button><button class="w" data-mail="practice">Send practice reminder now</button><button class="w" data-mail="race">Send race day reminder now</button></div>` : ""}</section>
      <section><h2>Times and settings</h2><form id="settings"><div class="cols" style="gap:16px">${TIMES.map(([key, label]) => html`<label>${label}<input type="datetime-local" name="${key}" value="${local(c[key])}"></label>`)}<label style="grid-column:1/-1">Shared message for midnight<textarea name="words" rows="3">${c.words}</textarea></label><label>WhatsApp channel link<input type="url" name="whatsapp" value="${c.whatsapp}"></label>${["phone", "keyboard"].flatMap((d) => [["mid", 100], ["fast", 200]].map(([k, n]) => html`<label>${d} speed that scores ${n}<input type="number" step="0.1" name="m.${d}.${k}" value="${c.markers[d][k]}"></label>`))}${LIMITS.map(([key, label]) => html`<label>${label}<input type="number" step="0.01" name="l.${key}" value="${c.limits[key]}"></label>`)}</div><p class="note">Times are India time.</p><div class="row"><button type="submit">Save settings</button></div></form></section></div>`;
    main.querySelectorAll("[data-mail]").forEach((b) => twice(b, () => act(() => post("/reminders", { kind: b.dataset.mail }), (r) => `${r.sent} emails sent.${r.failed ? ` ${r.failed} could not be sent.` : ""}`)));
    if ($("#lock")) twice($("#lock"), () => act(() => post("/finalists"), (r) => `${r.finalists} finalists chosen.${r.fallback.length ? ` Too few ${r.fallback.join(" and ")} results to work out the scale, so check those speeds in settings.` : ""}`));
    if ($("#unlock")) twice($("#unlock"), () => act(() => post("/finalists/unlock"), "Finalists cleared."));
    if ($("#publish")) twice($("#publish"), () => act(() => post("/publish", { published: true }), "Results are public."));
    if ($("#unpublish")) twice($("#unpublish"), () => act(() => post("/publish", { published: false }), "Results are hidden."));
    $("#find").onsubmit = (e) => { e.preventDefault(); filter = Object.fromEntries(new FormData(e.target)); people(); };
    $("#texts").onsubmit = (e) => { e.preventDefault(); const body = Object.fromEntries(new FormData(e.target)); act(() => post("/texts", body, "PUT"), (r) => `Saved ${r.paragraphs} paragraphs for ${r.pool}.`); };
    $("#settings").onsubmit = (e) => {
      e.preventDefault(); const f = new FormData(e.target), body = { whatsapp: f.get("whatsapp").trim(), markers: {}, limits: {} };
      if (f.get("words").trim() !== c.words) body.words = f.get("words").trim();
      for (const [key] of TIMES) if (f.get(key) !== local(c[key])) body[key] = `${f.get(key)}:00+05:30`;
      for (const d of ["phone", "keyboard"]) body.markers[d] = { mid: Number(f.get(`m.${d}.mid`)), fast: Number(f.get(`m.${d}.fast`)) };
      if (JSON.stringify([body.markers.phone, body.markers.keyboard]) === JSON.stringify([c.markers.phone, c.markers.keyboard])) delete body.markers;
      for (const [key] of LIMITS) body.limits[key] = Number(f.get(`l.${key}`));
      act(() => post("/settings", body, "PUT"), "Settings saved.");
    };
    await people();
  }
  async function people() {
    const list = await api(`/event/admin/people?${new URLSearchParams(filter)}`, { timeout: 60000 });
    $("#people").innerHTML = html`${list.length === 200 ? html`<p class="note">Showing the first 200. Search by name for others.</p>` : ""}${list.length ? html`<div class="scroll"><table><thead><tr><th>Person</th><th>Attempts</th><th></th></tr></thead><tbody>${list.map((p) => html`<tr data-id="${p.id}"><td><img class="face" src="/avatars/${p.avatar}.webp" alt=""><b>${p.name}</b> ${p.finalist ? "(finalist)" : ""}<br><small>${p.device}, ${p.account}, ${p.email}${p.status === "removed" ? `, removed: ${p.removedReason}` : ""}</small></td><td>${p.attempts.map((a) => html`<div>${a.round} ${a.number}, ${day(a.startsAt)} ${clock(a.startsAt)}: ${a.finishedAt ? html`<b>${a.wpm} wpm, ${a.accuracy}%</b>` : "running"} ${a.voided ? "(not counted)" : ""} ${a.flags.map((f) => html`<span class="flag">${f}</span>`)} <button class="w" style="padding:4px 10px;font-size:15px" data-void="${a.id}" data-to="${!a.voided}">${a.voided ? "Count again" : "Do not count"}</button></div>`)}</td><td><input type="text" aria-label="Reason or new name for ${p.name}" placeholder="Reason or new name" style="min-width:170px;padding:8px">
      <div class="row" style="margin:8px 0;gap:6px">${p.status === "active" ? html`<button data-do="remove" style="padding:8px 12px">Remove person</button>` : html`<button data-do="restore" style="padding:8px 12px">Restore</button>`}<button class="w" data-do="rename" style="padding:8px 12px">Rename</button></div></td></tr>`)}</tbody></table></div>` : html`<p>No one here yet.</p>`}`;
    main.querySelectorAll("[data-void]").forEach((b) => twice(b, () => act(() => post(`/attempts/${b.dataset.void}`, { voided: b.dataset.to === "true" }), "Saved.")));
    main.querySelectorAll("[data-do]").forEach((b) => twice(b, () => { const row = b.closest("tr"), text = row.querySelector("input").value.trim(), action = b.dataset.do; act(() => post(`/people/${row.dataset.id}`, { action, ...(action === "rename" ? { name: text } : action === "remove" ? { reason: text } : {}) }), "Saved."); }));
  }
  await draw();
}
