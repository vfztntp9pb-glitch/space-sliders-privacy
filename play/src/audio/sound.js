/*
 * Space Sliders — sound.
 *
 * The sounds are recordings in assets/sfx/ (SAMPLES below), played through
 * the Web Audio API. Until a file is loaded (or where there is none, as in
 * the one-file demo for music) the old synthesised sound plays instead.
 * Two parts:
 *
 *   sfx   — short one-shots for every game event (shot, pops, explosions,
 *           coins, waves, the boss ...). Pops climb a pentatonic scale with
 *           the size of the clear and the streak, so bigger plays sound
 *           brighter.
 *   music — a small generative synthwave loop (pad, bass, arpeggio, drums).
 *           Its key follows the chapter and its energy follows the game:
 *           calm at the start, driving when time runs low or a boss is up.
 *
 * Browsers only allow audio after a user gesture, so nothing sounds until
 * unlock() is called from a tap or key press.
 */
(function (root) {
  "use strict";

  // A minor pentatonic over three octaves (Hz)
  const PENTA = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  const semis = (base, n) => base * Math.pow(2, n / 12);

  /**
   * Chapter keys for the music: root (Hz of the bass note) and the chord
   * progression as semitone offsets from the root, minor triads unless marked.
   */
  const THEMES = [
    { root: 55, prog: [[0, "m"], [-4, "M"], [3, "M"], [-2, "M"]] }, // A minor: Am F C G
    { root: 49, prog: [[0, "m"], [5, "m"], [-2, "M"], [3, "M"]] }, // G minor, darker
    { root: 61.74, prog: [[0, "m"], [-4, "M"], [-2, "M"], [0, "m"]] }, // B minor, tense
    { root: 46.25, prog: [[0, "m"], [3, "M"], [-2, "M"], [-4, "M"]] }, // F# minor, wide
  ];
  const TRIAD = { m: [0, 3, 7], M: [0, 4, 7] };

  /**
   * The recorded sounds, by file, with their level in the mix (the files are
   * all normalised loud; small ones that come often sit lower).
   */
  const SAMPLES = {
    shot: ["assets/sfx/shot.mp3", 0.4],
    land: ["assets/sfx/land.mp3", 0.35],
    "pop-1": ["assets/sfx/pop-1.mp3", 0.3],
    "pop-2": ["assets/sfx/pop-2.mp3", 0.3],
    "pop-3": ["assets/sfx/pop-3.mp3", 0.3],
    "clear-1": ["assets/sfx/clear-1.mp3", 0.45],
    "clear-2": ["assets/sfx/clear-2.mp3", 0.55],
    "clear-3": ["assets/sfx/clear-3.mp3", 0.65],
    core: ["assets/sfx/core.mp3", 0.45],
    streak: ["assets/sfx/streak.mp3", 0.4],
    "streak-break": ["assets/sfx/streak-break.mp3", 0.4],
    wave: ["assets/sfx/wave.mp3", 0.5],
    tick: ["assets/sfx/tick.mp3", 0.55],
    refuse: ["assets/sfx/refuse.mp3", 0.35],
    forge: ["assets/sfx/forge.mp3", 0.45],
    armed: ["assets/sfx/armed.mp3", 0.45],
    rainbow: ["assets/sfx/rainbow.mp3", 0.5],
    nova: ["assets/sfx/nova.mp3", 0.7],
    laser: ["assets/sfx/laser.mp3", 0.5],
    "fire-ignite": ["assets/sfx/fire-ignite.mp3", 0.55],
    "fire-burn-1": ["assets/sfx/fire-burn-1.mp3", 0.35],
    "fire-burn-2": ["assets/sfx/fire-burn-2.mp3", 0.35],
    "fire-burn-3": ["assets/sfx/fire-burn-3.mp3", 0.35],
    "boss-grow": ["assets/sfx/boss-grow.mp3", 0.55],
    "boss-hit": ["assets/sfx/boss-hit.mp3", 0.45],
    "boss-wall": ["assets/sfx/boss-wall.mp3", 0.55],
    "armor-crack": ["assets/sfx/armor-crack.mp3", 0.5],
    mine: ["assets/sfx/mine.mp3", 0.6],
    "bomb-tick": ["assets/sfx/bomb-tick.mp3", 0.45],
    "bomb-placed": ["assets/sfx/bomb-placed.mp3", 0.45],
    "bomb-gone": ["assets/sfx/bomb-gone.mp3", 0.65],
    defuse: ["assets/sfx/defuse.mp3", 0.5],
    ripen: ["assets/sfx/ripen.mp3", 0.45],
    "screen-crack": ["assets/sfx/screen-crack.mp3", 0.6],
    coin: ["assets/sfx/coin.mp3", 0.35],
    tally: ["assets/sfx/tally.mp3", 0.25],
    gem: ["assets/sfx/gem.mp3", 0.45],
    "chest-open": ["assets/sfx/chest-open.mp3", 0.55],
    artifact: ["assets/sfx/artifact.mp3", 0.6],
    perfect: ["assets/sfx/perfect.mp3", 0.55],
    win: ["assets/sfx/win.mp3", 0.55],
    lose: ["assets/sfx/lose.mp3", 0.55],
    ui: ["assets/sfx/ui.mp3", 0.35],
    "map-fly": ["assets/sfx/map-fly.mp3", 0.4],
    iris: ["assets/sfx/iris.mp3", 0.4],
    pirates: ["assets/sfx/pirates.mp3", 0.55],
    trap: ["assets/sfx/trap.mp3", 0.55],
    radio: ["assets/sfx/radio.mp3", 0.55],
    rift: ["assets/sfx/rift.mp3", 0.5],
    dialog: ["assets/sfx/dialog.mp3", 0.3],
    "cash-register": ["assets/sfx/cash-register.mp3", 0.5],
    "level-up": ["assets/sfx/level-up.mp3", 0.55],
  };
  /** Music: one loop per place (the procedural synthwave plays where a file is missing). */
  const MUSIC = {
    start: "assets/sfx/music-start.mp3", // once per session, before the lobby's loop
    lobby: "assets/sfx/music-lobby.mp3",
    map: "assets/sfx/music-map.mp3",
    play: "assets/sfx/music-play.mp3",
    boss: "assets/sfx/music-boss.mp3",
  };
  /** A game event → the recording it plays: [sample, playback rate] (null: the synth only). */
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const EVENT_SAMPLE = {
    shot: () => ["shot", 1],
    land: () => ["land", 1],
    // pops climb with their place in the chain and the streak, like the old pentatonic run
    pop: (k = 0, combo = 1, core = false) => (core ? ["core", 1] : [pick(["pop-1", "pop-2", "pop-3"]), Math.pow(2, (Math.min(k, 8) + Math.min(combo - 1, 6)) / 24)]),
    clear: (tier = 0) => (tier >= 1 ? [`clear-${Math.min(3, tier)}`, 1] : null),
    multiCore: () => ["core", 1.06],
    nova: () => ["nova", 1],
    rainbowCombo: () => ["rainbow", 1],
    laser: () => ["laser", 1],
    forge: () => ["forge", 1],
    armed: () => ["armed", 1],
    coin: () => ["coin", 1],
    tally: (step = 0) => ["tally", Math.pow(2, Math.min(step, 24) / 24)],
    gem: () => ["gem", 1],
    wave: () => ["wave", 1],
    tick: (urgent) => ["tick", urgent ? 1.15 : 1],
    bossWall: () => ["boss-wall", 1],
    bossHit: () => ["boss-hit", 1],
    bossGrow: () => ["boss-grow", 1],
    win: () => ["win", 1],
    lose: () => ["lose", 1],
    refuse: () => ["refuse", 1],
    mine: () => ["mine", 1],
    bombTick: () => ["bomb-tick", 1],
    bombPlaced: () => ["bomb-placed", 1],
    bombGone: () => ["bomb-gone", 1],
    defuse: () => ["defuse", 1],
    streak: (n = 2) => ["streak", Math.pow(2, Math.min(n - 2, 6) / 24)],
    streakBreak: () => ["streak-break", 1],
    ripen: () => ["ripen", 1],
    crack: () => ["armor-crack", 1],
    screenCrack: () => ["screen-crack", 1],
    perfect: () => ["perfect", 1],
    ui: () => ["ui", 1],
    tap: () => ["ui", 1.1],
    radio: () => ["radio", 1],
    ignite: () => ["fire-ignite", 1],
    burn: () => [pick(["fire-burn-1", "fire-burn-2", "fire-burn-3"]), 0.9 + Math.random() * 0.2],
    chest: () => ["chest-open", 1],
    artifact: () => ["artifact", 1],
    buy: () => ["cash-register", 1],
    levelUp: () => ["level-up", 1],
    dialog: () => ["dialog", 0.95 + Math.random() * 0.1],
    iris: () => ["iris", 1],
    fly: () => ["map-fly", 1],
    pirates: () => ["pirates", 1],
    trap: () => ["trap", 1],
    rift: () => ["rift", 1],
  };

  function createAudio() {
    let ctx = null;
    let comp, master, sfxBus, musicBus, noiseBuf;
    let mutedAll = false;
    let sfxOn = true;
    let musicOn = true;
    let ducked = false;

    function ensure() {
      if (ctx) return ctx;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = mutedAll ? 0 : 0.85;
      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxOn ? 1 : 0;
      musicBus = ctx.createGain();
      musicBus.gain.value = musicLevel();
      sfxBus.connect(comp);
      musicBus.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return ctx;
    }

    function musicLevel() {
      if (!musicOn) return 0;
      return ducked ? 0.12 : 0.32;
    }

    // ---------- primitives ----------

    /** One enveloped oscillator. */
    /**
     * How many effect voices sound at once. A big chain asks for dozens in a
     * second; past VOICE_CAP the extra ones are simply skipped (the ear does
     * not miss them, the phone's audio thread does).
     */
    let voices = 0;
    const VOICE_CAP = 24;
    // ---------- recordings ----------

    const buffers = {}; // sample name → AudioBuffer (once loaded)
    let samplesAsked = false;
    function decode(data) {
      // the callback form: older iPhone Safari has no promise from decodeAudioData
      return new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject));
    }
    function load(path) {
      return fetch(path)
        .then((r) => {
          // Capacitor serves bundled iOS media with URLResponse, without an
          // HTTP status. Accept that local response; still reject HTTP errors.
          const localIOS = root.location?.protocol === "capacitor:" && r.status === 0;
          if (!r.ok && !localIOS) throw new Error(path);
          return r.arrayBuffer();
        })
        .then(decode);
    }
    /** Loads every effect once the audio is unlocked; a missing file keeps the synth. */
    function loadSamples() {
      if (samplesAsked || typeof fetch !== "function") return;
      samplesAsked = true;
      for (const [name, [path]] of Object.entries(SAMPLES)) {
        load(path)
          .then((b) => (buffers[name] = b))
          .catch(() => {});
      }
    }
    /** Play a loaded recording; false if it is not there (yet). */
    function playSample(name, rate = 1) {
      const buf = buffers[name];
      if (!buf) return false;
      if (voices >= VOICE_CAP) return true;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = SAMPLES[name][1];
      src.connect(g);
      g.connect(sfxBus);
      src.start();
      voice(src, ctx.currentTime + buf.duration / rate + 0.05);
      return true;
    }

    function voice(src, until) {
      voices++;
      src.onended = () => (voices = Math.max(0, voices - 1));
      src.stop(until);
    }
    function tone(freq, o = {}) {
      if (!ctx || !sfxOn) return;
      if (voices >= VOICE_CAP && !o.bus) return;
      const t = ctx.currentTime + (o.delay || 0);
      const dur = o.dur || 0.2;
      const osc = ctx.createOscillator();
      osc.type = o.type || "sine";
      osc.frequency.setValueAtTime(freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + (o.slide || dur));
      if (o.detune) osc.detune.value = o.detune;
      const g = ctx.createGain();
      const peak = o.gain ?? 0.2;
      const attack = o.attack ?? 0.005;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = osc;
      if (o.lowpass) {
        const f = ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = o.lowpass;
        node.connect(f);
        node = f;
      }
      node.connect(g);
      g.connect(o.bus || sfxBus);
      osc.start(t);
      voice(osc, t + dur + 0.05);
    }

    /** Filtered noise burst, optionally sweeping its filter. */
    function noise(o = {}) {
      if (!ctx || (!sfxOn && !o.bus)) return;
      if (voices >= VOICE_CAP && !o.bus) return;
      const t = ctx.currentTime + (o.delay || 0);
      const dur = o.dur || 0.2;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = o.filter || "bandpass";
      f.frequency.setValueAtTime(o.freq || 1000, t);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      f.Q.value = o.q ?? 1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t + (o.attack ?? 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(o.bus || sfxBus);
      src.start(t, Math.random() * 0.5);
      voice(src, t + dur + 0.05);
    }

    /** Low boom: a falling sine with a noise body. */
    function boom(size, delay = 0) {
      tone(110 + 30 * size, { to: 38, dur: 0.35 + 0.15 * size, gain: 0.35 + 0.12 * size, delay, slide: 0.3 });
      noise({ filter: "lowpass", freq: 1800 + 900 * size, to: 120, dur: 0.3 + 0.2 * size, gain: 0.16 + 0.07 * size, delay });
    }

    // ---------- events ----------

    const sfx = {
      shot() {
        noise({ freq: 700, to: 3200, dur: 0.14, gain: 0.09, q: 2 });
        tone(520, { to: 900, dur: 0.09, gain: 0.04, type: "triangle" });
      },
      land(heavy) {
        tone(170, { to: 70, dur: 0.12, gain: heavy ? 0.22 : 0.16 });
        noise({ filter: "lowpass", freq: 900, dur: 0.06, gain: 0.05 });
      },
      /** One ball popping: k = its order in the clear, combo lifts the pitch. */
      pop(k, combo, core) {
        const i = Math.min(PENTA.length - 1, 4 + k + Math.min(6, combo - 1) * 1);
        const f = PENTA[i];
        tone(f, { type: "triangle", dur: 0.2, gain: core ? 0.13 : 0.09 });
        tone(f * 2, { dur: 0.12, gain: 0.035 });
        if (core) tone(f * 3, { dur: 0.25, gain: 0.025, delay: 0.01 });
      },
      /** The explosion under a clear; tier 0..3 (3 = 6+ balls). */
      clear(tier) {
        if (tier <= 0) return;
        boom(tier);
        if (tier >= 2) {
          // a chord stab: minor for MEGA, a bright major for HIPER
          const chord = tier >= 3 ? [220, 277.18, 329.63, 440] : [220, 261.63, 329.63];
          chord.forEach((f) => tone(f, { type: "sawtooth", lowpass: 1600, dur: 0.55, gain: 0.05, attack: 0.01 }));
        }
        if (tier >= 3) noise({ filter: "highpass", freq: 5000, dur: 0.9, gain: 0.07, delay: 0.02 });
      },
      nova() {
        boom(3);
        tone(60, { to: 28, dur: 0.8, gain: 0.4, delay: 0.03 });
        noise({ filter: "lowpass", freq: 4000, to: 150, dur: 0.9, gain: 0.25 });
      },
      rainbowCombo() {
        [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, k) => tone(f, { type: "triangle", dur: 0.22, gain: 0.06, delay: k * 0.045 }));
      },
      /** Several cores in one shot: a bell chime, longer for more cores. */
      multiCore(n) {
        const notes = [659.25, 783.99, 987.77, 1318.51, 1567.98].slice(0, Math.min(5, n + 1));
        notes.forEach((f, k) => {
          tone(f, { dur: 0.9, gain: 0.08, delay: k * 0.07 });
          tone(f * 2.76, { dur: 0.4, gain: 0.015, delay: k * 0.07 }); // bell partial
        });
      },
      /** One second of the time bar counted into points: rising blips. */
      tally(step = 0) {
        tone(660 * Math.pow(2, Math.min(step, 24) / 24), { type: "square", dur: 0.035, gain: 0.03, lowpass: 4200 });
      },
      coin() {
        tone(987.77, { type: "square", dur: 0.05, gain: 0.035, lowpass: 5000 });
        tone(1318.51, { type: "square", dur: 0.12, gain: 0.035, lowpass: 5000, delay: 0.05 });
      },
      gem() {
        [1567.98, 2093, 2637].forEach((f, k) => tone(f, { dur: 0.45, gain: 0.05, delay: k * 0.04 }));
      },
      forge() {
        [880, 1108.73, 1318.51, 1760].forEach((f, k) => tone(f, { type: "triangle", dur: 0.16, gain: 0.05, delay: k * 0.05 }));
      },
      crack() {
        noise({ filter: "highpass", freq: 3000, dur: 0.08, gain: 0.12 });
        [930, 1370, 2210].forEach((f) => tone(f, { type: "square", dur: 0.22, gain: 0.025, lowpass: 4000 }));
      },
      ripen() {
        tone(98, { type: "sawtooth", to: 82, dur: 0.6, gain: 0.08, lowpass: 600, attack: 0.05 });
        tone(196, { dur: 0.6, gain: 0.04, attack: 0.05 });
      },
      wave() {
        noise({ freq: 300, to: 3500, dur: 0.6, gain: 0.08, q: 3, attack: 0.3 });
        tone(220, { to: 880, dur: 0.55, gain: 0.06, type: "triangle", attack: 0.2 });
        boom(1, 0.55);
      },
      /** The receiver picks something up: static, odd warbling voices, a slow deep pulse (~2.6 s). */
      radio() {
        for (let k = 0; k < 6; k++) noise({ freq: 1800 + 900 * (k % 3), dur: 0.18 + 0.1 * (k % 2), gain: 0.07, q: 4, delay: k * 0.38 });
        [[440, 260], [690, 1210], [310, 520], [980, 410]].forEach(([f, to], k) =>
          tone(f, { type: "sine", to, dur: 0.5, gain: 0.05, attack: 0.08, detune: k % 2 ? 37 : -23, delay: 0.25 + k * 0.5 }),
        );
        [0, 0.9, 1.8].forEach((d) => tone(55, { type: "sawtooth", to: 41, dur: 0.6, gain: 0.08, lowpass: 300, attack: 0.1, delay: 0.4 + d }));
      },
      bossGrow() {
        tone(62, { type: "sawtooth", to: 48, dur: 0.7, gain: 0.12, lowpass: 400, attack: 0.05 });
        noise({ filter: "lowpass", freq: 300, dur: 0.6, gain: 0.08 });
      },
      bossWall() {
        tone(95, { to: 55, dur: 0.25, gain: 0.3 });
        noise({ filter: "lowpass", freq: 600, dur: 0.25, gain: 0.15 });
      },
      bossHit() {
        tone(240, { type: "square", to: 160, dur: 0.15, gain: 0.05, lowpass: 2000 });
        noise({ freq: 1500, dur: 0.1, gain: 0.08 });
      },
      tick(urgent) {
        tone(urgent ? 1320 : 1000, { dur: 0.04, gain: urgent ? 0.06 : 0.04 });
      },
      win() {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => tone(f, { type: "triangle", dur: 0.3, gain: 0.08, delay: k * 0.09 }));
        [523.25, 659.25, 783.99].forEach((f) => tone(f, { type: "sawtooth", lowpass: 2400, dur: 1.1, gain: 0.04, delay: 0.38, attack: 0.02 }));
      },
      lose() {
        [392, 329.63, 261.63, 196].forEach((f, k) => tone(f, { type: "sawtooth", lowpass: 1200, dur: 0.35, gain: 0.06, delay: k * 0.14 }));
      },
      refuse() {
        tone(110, { type: "square", dur: 0.14, gain: 0.05, lowpass: 900 });
      },
      /** A ball stopped on a mine: alarm and a blast. */
      mine() {
        [880, 660, 880, 660].forEach((f, k) => tone(f, { type: "square", dur: 0.09, gain: 0.05, lowpass: 2500, delay: k * 0.1 }));
        boom(2, 0.05);
      },
      bombTick() {
        tone(1500, { dur: 0.03, gain: 0.05, type: "square", lowpass: 4000 });
      },
      bombPlaced() {
        tone(300, { to: 900, dur: 0.25, gain: 0.05, type: "triangle" });
      },
      bombGone() {
        boom(3);
        tone(55, { to: 30, dur: 0.9, gain: 0.35, delay: 0.05 });
      },
      defuse() {
        [784, 1046.5, 1318.51].forEach((f, k) => tone(f, { type: "triangle", dur: 0.2, gain: 0.07, delay: k * 0.06 }));
      },
      streakBreak() {
        tone(440, { to: 180, dur: 0.25, gain: 0.05, type: "sawtooth", lowpass: 1200 });
      },
      armed() {
        [1318.51, 1567.98, 2093].forEach((f, k) => tone(f, { dur: 0.3, gain: 0.04, delay: k * 0.03 }));
      },
      ui() {
        tone(700, { dur: 0.04, gain: 0.04, type: "triangle" });
      },
    };

    // ---------- music ----------

    const music = {
      playing: false,
      theme: THEMES[0],
      intensity: 0.3,
      step: 0,
      nextTime: 0,
      timer: 0,
    };

    // the recorded loops: one per place, crossfaded; the synthwave fills in where a file is missing
    const tracks = { scene: null, wanted: null, cache: {}, node: null, intro: null, gain: null, loading: {}, failed: {} };
    const FILE_MUSIC_LEVEL = 0.6; // the recorded loops are louder than the synth was
    function fileLevel() {
      if (!musicOn) return 0;
      // the lobby and the map have their own music: no ducking there
      const quiet = ducked && (tracks.scene === "play" || tracks.scene === "boss");
      return FILE_MUSIC_LEVEL * (quiet ? 0.4 : 1);
    }
    /**
     * Start a place's loop, fading out the one before. The first time the
     * lobby plays in a session its loop comes after the festive opening
     * (music-start: a fanfare and one full lobby cycle), joined sample-exact.
     */
    function playTrack(scene, withIntro = false) {
      const buf = tracks.cache[scene];
      if (!buf || !ctx) return;
      const t = ctx.currentTime + 0.02;
      if (tracks.node) {
        tracks.gain.gain.setTargetAtTime(0.0001, t, 0.35);
        tracks.node.stop(t + 1.6);
        if (tracks.intro) tracks.intro.stop(t + 1.6);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(withIntro ? fileLevel() : 0.0001, t);
      if (!withIntro) g.gain.setTargetAtTime(fileLevel(), t, 0.4);
      g.connect(comp);
      let at = t;
      tracks.intro = null;
      if (withIntro && tracks.cache.start) {
        const intro = ctx.createBufferSource();
        intro.buffer = tracks.cache.start;
        intro.connect(g);
        intro.start(t);
        tracks.intro = intro;
        at = t + intro.buffer.duration;
        introDone = true;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(g);
      src.start(at);
      tracks.node = src;
      tracks.gain = g;
      tracks.scene = scene;
      // the synth steps aside while a recording plays
      stopMusic();
      // only the playing loop stays decoded (a long loop is many megabytes once decoded)
      for (const k of Object.keys(tracks.cache)) if (k !== scene) delete tracks.cache[k];
    }
    let introDone = false;
    function wantScene(scene) {
      tracks.wanted = scene;
      if (!ctx || !musicOn || !MUSIC[scene] || tracks.scene === scene || tracks.failed[scene]) return;
      // the session's first lobby: the opening first (when it can be had)
      const intro = scene === "lobby" && !introDone && !tracks.failed.start;
      const need = intro ? ["start", scene] : [scene];
      const missing = need.filter((n) => !tracks.cache[n]);
      if (!missing.length) return playTrack(scene, intro);
      for (const n of missing) {
        if (tracks.loading[n]) continue;
        tracks.loading[n] = true;
        load(MUSIC[n])
          .then((b) => {
            tracks.cache[n] = b;
            if (tracks.wanted === scene && need.every((m) => tracks.cache[m])) playTrack(scene, intro);
          })
          .catch(() => {
            tracks.failed[n] = true;
            // no opening: just the loop
            if (n === "start" && tracks.wanted === scene) wantScene(scene);
          })
          .finally(() => delete tracks.loading[n]);
      }
    }
    function stopTracks() {
      if (tracks.node) {
        tracks.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
        tracks.node.stop(ctx.currentTime + 1);
        if (tracks.intro) tracks.intro.stop(ctx.currentTime + 1);
      }
      tracks.node = null;
      tracks.intro = null;
      tracks.gain = null;
      tracks.scene = null;
    }

    function startMusic() {
      if (!ctx || music.playing || !musicOn || tracks.node) return;
      music.playing = true;
      music.step = 0;
      music.nextTime = ctx.currentTime + 0.1;
      schedule();
    }

    function stopMusic() {
      music.playing = false;
      clearTimeout(music.timer);
    }

    function schedule() {
      if (!music.playing) return;
      const bpm = 98 + 22 * music.intensity;
      const sixteenth = 60 / bpm / 4;
      while (music.nextTime < ctx.currentTime + 0.15) {
        playStep(music.step, music.nextTime, sixteenth);
        music.nextTime += sixteenth;
        music.step = (music.step + 1) % 64; // 4 bars
      }
      music.timer = setTimeout(schedule, 30);
    }

    function mtone(freq, t, o) {
      const osc = ctx.createOscillator();
      osc.type = o.type || "sine";
      osc.frequency.setValueAtTime(freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur * 0.6);
      if (o.detune) osc.detune.value = o.detune;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      let node = osc;
      if (o.lowpass) {
        const f = ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = o.lowpass;
        f.Q.value = o.q || 0.7;
        node.connect(f);
        node = f;
      }
      node.connect(g);
      g.connect(musicBus);
      osc.start(t);
      osc.stop(t + o.dur + 0.05);
    }

    function playStep(step, t, sixteenth) {
      const bar = Math.floor(step / 16);
      const pos = step % 16;
      const [offset, kind] = music.theme.prog[bar];
      const rootHz = semis(music.theme.root, offset);
      const triad = TRIAD[kind];
      const energy = music.intensity;

      // pad: a held chord per bar
      if (pos === 0) {
        triad.forEach((s, k) => {
          const f = semis(rootHz * 4, s);
          mtone(f, t, { type: "sawtooth", dur: sixteenth * 16, gain: 0.035, attack: 0.35, lowpass: 700 + 900 * energy, detune: k % 2 ? 7 : -7 });
        });
      }
      // bass: eighths, root and fifth
      if (pos % 2 === 0) {
        const f = pos % 8 === 6 ? semis(rootHz, 7) : rootHz;
        mtone(f * 2, t, { type: "triangle", dur: sixteenth * 1.8, gain: 0.11 });
      }
      // arpeggio: chord tones climbing; busier with energy
      const arpEvery = energy > 0.6 ? 1 : 2;
      if (pos % arpEvery === 0) {
        const n = (pos / arpEvery) % 4;
        const s = n === 3 ? 12 : triad[n];
        mtone(semis(rootHz * 8, s), t, { type: "square", dur: sixteenth * 0.9, gain: 0.018, lowpass: 1600 + 2400 * energy });
      }
      // drums come in with energy
      if (energy > 0.45 && pos % 8 === 0) mtone(150, t, { to: 45, dur: 0.22, gain: 0.25 });
      if (energy > 0.3 && pos % 4 === 2) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = "highpass";
        f.frequency.value = 7000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.03, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        src.connect(f);
        f.connect(g);
        g.connect(musicBus);
        src.start(t, Math.random() * 0.5);
        src.stop(t + 0.06);
      }
      if (energy > 0.7 && pos % 8 === 4) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = 1800;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        src.connect(f);
        f.connect(g);
        g.connect(musicBus);
        src.start(t, Math.random() * 0.5);
        src.stop(t + 0.15);
      }
    }

    // ---------- public ----------

    return {
      /** Call from a user gesture: creates/resumes the audio context. */
      unlock() {
        if (!ensure()) return;
        // (iOS may refuse to start the speaker for a moment: a call, another app's sound, the screen
        //  locking. Nothing breaks: the next tap tries again)
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        loadSamples();
        if (tracks.wanted) wantScene(tracks.wanted);
        startMusic();
      },
      play(name, ...args) {
        if (!ctx || !sfxOn || ctx.state !== "running") return;
        const rec = EVENT_SAMPLE[name] ? EVENT_SAMPLE[name](...args) : null;
        if (rec && playSample(rec[0], rec[1])) return;
        sfx[name]?.(...args);
      },
      /** Which music: "lobby", "map", "play" or "boss" (cheap to call every frame). */
      setScene(scene) {
        if (scene === tracks.wanted && (!ctx || tracks.scene === scene || tracks.loading[scene] || tracks.failed[scene])) return;
        wantScene(scene);
      },
      setSfx(on) {
        sfxOn = on;
        if (sfxBus) sfxBus.gain.value = on ? 1 : 0;
      },
      setMusic(on) {
        musicOn = on;
        if (!ctx) return;
        musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.1);
        if (on) {
          if (tracks.wanted) wantScene(tracks.wanted);
          startMusic();
        } else {
          stopMusic();
          stopTracks();
        }
      },
      /** All sound off or back on (the portal's own mute button), whatever the game's settings say. */
      setMuted(on) {
        mutedAll = on;
        if (master && ctx) master.gain.setTargetAtTime(on ? 0 : 0.85, ctx.currentTime, 0.05);
      },
      /** Quieter music while a menu or result card is open. */
      duck(on) {
        ducked = on;
        if (ctx) musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.25);
        if (ctx && tracks.gain) tracks.gain.gain.setTargetAtTime(fileLevel(), ctx.currentTime, 0.25);
      },
      /** 0 = calm … 1 = driving. */
      setIntensity(value) {
        if (Number.isFinite(value)) music.intensity = Math.max(0, Math.min(1, value));
      },
      /** Music key per chapter (0-based). */
      setTheme(chapter) {
        music.theme = THEMES[chapter % THEMES.length];
      },
      /** Pause everything while the page is hidden. */
      suspend(hidden) {
        if (!ctx) return;
        if (hidden) ctx.suspend().catch(() => {});
        else ctx.resume().catch(() => {});
      },
      get ready() {
        return Boolean(ctx) && ctx.state === "running";
      },
    };
  }

  root.SlidersSound = { createAudio };
})(typeof globalThis !== "undefined" ? globalThis : this);
