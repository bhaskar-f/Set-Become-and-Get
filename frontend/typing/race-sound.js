/* Race sounds, all made in the browser (no audio files): an engine that revs with your typing
   and a quiet looping tune. Each can be switched off, and the choice is remembered. */
(() => {
  const STORE = { engine: "setbget-race-engine", music: "setbget-race-music" };
  const isOn = (kind) => { try { return localStorage.getItem(STORE[kind]) !== "off"; } catch { return true; } };

  // How hard the engine is working, 0 to 1, from the letters typed in the last second or so.
  const WINDOW_MS = 1200;
  const FULL_SPEED = 7; // letters a second, about 85 words a minute
  const IDLE_HZ = 110;
  const REV_HZ = 260;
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

  // Everything leaves through one limiter, so it can be loud on small speakers without crackling.
  let master = null;
  function output(ctx) {
    if (!master) {
      master = ctx.createDynamicsCompressor();
      master.threshold.value = -6;
      master.ratio.value = 20;
      // Rounds off the loudest peaks instead of letting them crackle.
      const soft = ctx.createWaveShaper();
      soft.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(1.6 * (i / 512 - 1)));
      master.connect(soft);
      soft.connect(ctx.destination);
    }
    return master;
  }

  // ---------- Engine ----------
  function startEngine() {
    const ctx = context();
    if (!ctx || engine) return;
    const out = ctx.createGain();
    out.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.connect(out);
    out.connect(output(ctx));
    const voices = [["sawtooth", 1], ["sawtooth", 1.012], ["square", 0.5]].map(([type, ratio]) => {
      const voice = ctx.createOscillator();
      voice.type = type;
      voice.frequency.value = IDLE_HZ * ratio;
      voice.connect(filter);
      voice.start();
      return { voice, ratio };
    });
    // A slow wobble in loudness gives the putter of cylinders firing.
    const putter = ctx.createOscillator();
    const depth = ctx.createGain();
    putter.frequency.value = 14;
    depth.gain.value = 0.14;
    putter.connect(depth);
    depth.connect(out.gain);
    putter.start();
    const timer = setInterval(() => {
      const now = performance.now();
      strokes = strokes.filter((time) => now - time < WINDOW_MS);
      const power = rev(strokes, now);
      const at = ctx.currentTime;
      // Revs climb quickly and fall away more slowly, like a real engine.
      const pitchNow = IDLE_HZ + REV_HZ * power;
      const settle = pitchNow > voices[0].voice.frequency.value ? 0.12 : 0.35;
      voices.forEach(({ voice, ratio }) => voice.frequency.setTargetAtTime(pitchNow * ratio, at, settle));
      filter.frequency.setTargetAtTime(1200 + 3000 * power, at, settle);
      putter.frequency.setTargetAtTime(14 + 34 * power, at, settle);
      out.gain.setTargetAtTime(0.34 + 0.2 * power, at, 0.1);
    }, 60);
    engine = { out, timer, sources: [...voices.map((item) => item.voice), putter] };
  }
  function stopEngine() {
    if (!engine) return;
    const { out, timer, sources } = engine;
    engine = null;
    clearInterval(timer);
    out.gain.cancelScheduledValues(audio.currentTime);
    out.gain.setTargetAtTime(0, audio.currentTime, 0.08);
    sources.forEach((source) => source.stop(audio.currentTime + 0.4));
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
    out.gain.value = 3.2;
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
