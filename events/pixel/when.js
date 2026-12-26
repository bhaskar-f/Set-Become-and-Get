// The organiser's times and the speeds for the final, written into the page wherever it mentions them.
import { api, clock, day, now, setClock } from "/api.js";
const sent = Date.now(), all = (s) => document.querySelectorAll(s);
export const event = api("/event", { account: false }).then((data) => { if (Math.abs(data.now - sent) > 60000) setClock(data.now, sent); return data; });
event.then(({ config: c }) => {
  const open = Date.parse(c.registrationOpen), close = Date.parse(c.registrationClose), t = now();
  const say = {
    signup: t < open ? `${day(open)} to ${day(close)}` : t <= close ? `Now until ${day(close)}` : `Closed on ${day(close)}`,
    practice: `${day(c.practiceStart)}, ${clock(c.practiceStart)}`,
    qualify: `${day(c.qualifyStart)}, ${clock(c.qualifyStart)} to ${clock(c.qualifyEnd)}`,
    last: clock(Date.parse(c.qualifyEnd) - c.qualifyMinutes * 60000),
    final: `${day(c.finalStart)}, ${clock(c.finalStart)}`,
  };
  for (const e of all("[data-when]")) e.textContent = say[e.dataset.when];
  if (!c.markers) return; // the examples stay until the finalists are chosen
  for (const e of all("[data-mark]")) { const [device, level] = e.dataset.mark.split("."); e.textContent = c.markers[device][level]; }
  for (const e of all("[data-example]")) e.textContent = "Speeds are words a minute. These are the real ones for this final.";
}).catch(() => {}); // without a connection the page keeps the planned times
