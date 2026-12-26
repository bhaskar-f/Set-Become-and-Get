// The first words of 2027: a wall of cards that turns into one message as people type it, piece by piece.
import { html, day, clock, now } from "./api.js";

export default async function words({ main, api, clean, countdown, band, crowd }) {
  main.innerHTML = html`${band("The first words of 2027", "Not here to race? Type one small piece of a shared message. Each piece turns a card, until everyone can read it.")}
    <div class="wrap"><section id="play"><p>Loading the wall.</p></section><section><div id="wall" class="wall"></div></section></div>`;
  crowd(main.querySelector(".stage canvas"));
  const $ = (s) => main.querySelector(s);
  let state, piece, playing = false;
  // The wall is cached for a few seconds, so after typing we ask for a fresh copy, and a card that is up stays up.
  const draw = async (fresh) => {
    const got = await api(`/event/words${fresh ? `?v=${Date.now()}` : ""}`, { account: false });
    if (state?.total === got.total) got.pieces = got.pieces.map((text, i) => text || state.pieces[i]);
    got.done = got.pieces.filter(Boolean).length;
    state = got;
    $("#wall").innerHTML = html`${state.pieces.map((text) => html`<span class="${text ? "up" : ""}">${text || ""}</span>`)}`;
    $("#wall").setAttribute("aria-label", `${state.done} of ${state.total} cards are up: ${state.pieces.filter(Boolean).join(" ")}`);
    const count = $("#count");
    if (count) count.textContent = `${state.done} of ${state.total} cards are up.`;
    if (state.done === state.total && playing) finished();
  };
  const finished = () => {
    playing = false;
    $("#play").innerHTML = html`<h2>The message is complete</h2><p class="words-all">${state.pieces.join(" ")}</p>`;
  };
  const next = async (said = "") => {
    ({ piece } = await api("/event/words/next", { account: false }));
    if (!piece) { await draw(true); return finished(); }
    $("#show").textContent = piece.text;
    $("#said").textContent = said;
    const box = $("#typed");
    box.value = ""; box.disabled = false; box.focus({ preventScroll: true });
  };
  const play = () => {
    playing = true;
    $("#play").innerHTML = html`<p id="count" role="status"></p><form id="piece" class="piece" autocomplete="off"><label for="typed">Type this piece: <b id="show"></b></label><div class="row"><input type="text" id="typed" maxlength="60" autocorrect="off" autocapitalize="off" spellcheck="false" autocomplete="off"><button type="submit">Put up my card</button></div></form><p id="said" class="note" role="status"></p>`;
    $("#typed").addEventListener("beforeinput", (e) => { if (/Paste|Drop|Replacement/.test(e.inputType)) e.preventDefault(); });
    $("#piece").onsubmit = async (e) => {
      e.preventDefault();
      const box = $("#typed");
      if (!piece || box.disabled) return;
      box.disabled = true;
      try {
        const { first } = await api("/event/words", { method: "POST", body: { i: piece.i, typed: box.value }, account: false });
        await draw(true);
        if (playing) await next(first ? "Your card is up. Here is another, if you like." : "Someone put that one up just before you. Here is another.");
      } catch (error) { box.disabled = false; $("#said").textContent = error.message; }
    };
  };
  await draw();
  if (!state.open) {
    const opens = Date.parse(state.opens);
    $("#play").innerHTML = html`<h2>Opens ${day(opens)} at ${clock(opens)}</h2><div class="clock" id="clock"></div><p>The cards are waiting face down.</p>`;
    countdown($("#clock"), () => opens, () => setTimeout(() => { if (now() >= opens && !playing) { play(); draw().then(() => next()).catch(() => {}); } }, 1500));
  } else if (state.done === state.total) finished();
  else { play(); $("#count").textContent = `${state.done} of ${state.total} cards are up.`; await next(); }
  const timer = setInterval(() => { if (!document.hidden) draw().catch(() => {}); }, 5000);
  clean.push(() => clearInterval(timer));
}
