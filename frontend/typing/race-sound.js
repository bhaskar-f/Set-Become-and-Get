/* Race sounds: an engine (revved by mouth) that climbs with your typing, and a looping tune
   made in the browser. Each can be switched off, and the choice is remembered. */
(() => {
  const STORE = { engine: "setbget-race-engine", music: "setbget-race-music" };
  const isOn = (kind) => { try { return localStorage.getItem(STORE[kind]) !== "off"; } catch { return true; } };

  // How hard the engine is working, 0 to 1, from the letters typed in the last second or so.
  const WINDOW_MS = 1200;
  const FULL_SPEED = 7; // letters a second, about 85 words a minute
  const rev = (times, now) => Math.min(1, times.filter((time) => now - time < WINDOW_MS).length / ((FULL_SPEED * WINDOW_MS) / 1000));

  let audio = null;
  let engine = null;
  let music = null;
  let racing = false;
  let strokes = [];

  function context() {
    if (!audio) {
      const Engine = window.AudioContext || window.webkitAudioContext;
      if (!Engine) return null;
      try { audio = new Engine(); } catch { return null; }
    }
    if (audio.state === "suspended" && !document.hidden) audio.resume().catch(() => { /* needs a tap first */ });
    return audio;
  }

  // Everything leaves through one limiter, so small speakers can play it without crackling.
  let master = null;
  function output(ctx) {
    if (!master) {
      master = ctx.createDynamicsCompressor();
      master.threshold.value = -10;
      master.ratio.value = 8;
      master.connect(ctx.destination);
    }
    return master;
  }

  // ---------- Engine: revving done by mouth ----------
  // engine.wav is cut from "mouth revving" (freesound_community, Pixabay): one second of the low
  // purr, then 0.9 seconds of the high rev. Both loop, and typing speed blends from one to the other.
  const IDLE_END = 1;
  const HIGH_END = 1.9;
  const ENGINE_VOLUME = 0.3; // how loud the engine sits beside the music
  let recording = null; // a promise of the decoded sound
  const loadRecording = (ctx) => {
    recording ||= fetch("/typing/engine.wav")
      .then((response) => { if (!response.ok) throw new Error("missing"); return response.arrayBuffer(); })
      .then((bytes) => new Promise((resolve, reject) => ctx.decodeAudioData(bytes, resolve, reject)))
      .catch(() => { recording = null; return null; });
    return recording;
  };
  function startEngine() {
    const ctx = context();
    if (!ctx || engine) return;
    const mine = { layers: [], timer: null, out: ctx.createGain() };
    engine = mine;
    mine.out.gain.value = ENGINE_VOLUME;
    mine.out.connect(output(ctx));
    loadRecording(ctx).then((buffer) => {
      // The race may have ended, or the sound been switched off, while the file was loading.
      if (!buffer || engine !== mine) return;
      mine.layers = [[0, IDLE_END, 0.8], [IDLE_END, HIGH_END, 0]].map(([from, to, level]) => {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = from;
        source.loopEnd = to;
        gain.gain.value = level;
        source.connect(gain);
        gain.connect(mine.out);
        source.start(0, from);
        return { source, gain };
      });
      const [low, high] = mine.layers;
      let last = 0;
      mine.timer = setInterval(() => {
        const now = performance.now();
        strokes = strokes.filter((time) => now - time < WINDOW_MS);
        const power = rev(strokes, now);
        // Revs climb quickly and fall away more slowly, like a real engine.
        const settle = power > last ? 0.12 : 0.35;
        last = power;
        const at = ctx.currentTime;
        low.source.playbackRate.setTargetAtTime(1 + 0.35 * power, at, settle);
        high.source.playbackRate.setTargetAtTime(0.85 + 0.45 * power, at, settle);
        low.gain.gain.setTargetAtTime(0.8 * Math.cos((power * Math.PI) / 2), at, settle);
        high.gain.gain.setTargetAtTime(Math.sin((power * Math.PI) / 2), at, settle);
      }, 60);
    });
  }
  function stopEngine() {
    if (!engine) return;
    const { out, timer, layers } = engine;
    engine = null;
    clearInterval(timer);
    out.gain.setTargetAtTime(0, audio.currentTime, 0.08);
    layers.forEach(({ source }) => source.stop(audio.currentTime + 0.4));
  }

  // ---------- Music: four bars that go round, A minor, F, C, G ----------
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const PATTERN = [0, 1, 2, 1, 0, 2, 1, 2];
  const STEP = 60 / 104 / 2; // eighth notes at 104 beats a minute
  const pitch = (note) => 440 * 2 ** ((note - 69) / 12);
  function note(ctx, out, midi, when, length, type, level) {
    const voice = ctx.createOscillator();
    const volume = ctx.createGain();
    voice.type = type;
    voice.frequency.value = pitch(midi);
    volume.gain.setValueAtTime(0, when);
    volume.gain.linearRampToValueAtTime(level, when + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, when + length);
    voice.connect(volume);
    volume.connect(out);
    voice.start(when);
    voice.stop(when + length + 0.02);
  }
  function startMusic() {
    const ctx = context();
    if (!ctx || music) return;
    const out = ctx.createGain();
    out.gain.value = 1.2;
    out.connect(output(ctx));
    let step = 0;
    let when = ctx.currentTime + 0.05;
    const fill = () => {
      if (when < ctx.currentTime) when = ctx.currentTime + 0.05;
      // Notes are booked a little ahead, so a busy page does not upset the beat.
      while (when < ctx.currentTime + 0.4) {
        const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
        note(ctx, out, chord[PATTERN[step % 8]] + 12, when, STEP * 1.6, "triangle", 0.16);
        if (step % 4 === 0) note(ctx, out, chord[0] - 12, when, STEP * 3.5, "triangle", 0.22);
        when += STEP;
        step += 1;
      }
    };
    fill();
    music = { out, timer: setInterval(fill, 120) };
  }
  function stopMusic() {
    if (!music) return;
    const { out, timer } = music;
    music = null;
    clearInterval(timer);
    out.gain.setTargetAtTime(0, audio.currentTime, 0.1);
    setTimeout(() => out.disconnect(), 600);
  }

  function refresh() {
    if (racing && isOn("engine")) startEngine(); else stopEngine();
    if (racing && isOn("music")) startMusic(); else stopMusic();
  }

  document.addEventListener?.("visibilitychange", () => {
    if (!audio) return;
    if (document.hidden) audio.suspend().catch(() => { /* ignored */ });
    else audio.resume().catch(() => { /* ignored */ });
  });

  // A browser may hold sound back until a tap or a key press; any one of them releases it.
  const release = () => { if (racing && audio && audio.state !== "running") audio.resume().catch(() => { /* ignored */ }); };
  document.addEventListener?.("keydown", release, true);
  document.addEventListener?.("pointerdown", release, true);

  window.RaceSound = {
    rev, // exposed for the tests
    isOn,
    toggle(kind) {
      try { localStorage.setItem(STORE[kind], isOn(kind) ? "off" : "on"); } catch { /* storage unavailable */ }
      refresh();
    },
    // Browsers only allow sound after a tap or a key press, so this is called from those.
    wake() { if (isOn("engine") || isOn("music")) context(); },
    set(active) {
      if (active !== racing) { racing = active; strokes = []; }
      refresh();
    },
    stroke() { strokes.push(performance.now()); },
  };
})();
