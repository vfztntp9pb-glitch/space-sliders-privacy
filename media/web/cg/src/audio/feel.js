/*
 * Space Sliders: what the fingers feel (haptics).
 *
 * Every pattern is written here, in time: short taps (`tap`) and humming
 * stretches (`buzz`), each with an intensity (how strong, 0…1) and a
 * sharpness (dull thud 0 … crisp click 1), and an optional intensity curve
 * over the whole pattern. On the iPhone the app's own native plugin "Feel"
 * plays them with Core Haptics (ios/App/App/Feel.swift), exactly as written;
 * on Android the same pattern is turned into a vibration rhythm; on a
 * computer nothing happens.
 *
 * What makes it ours:
 *   - the shot rolls: a hum for the whole flight, a small bump for every cell
 *     the ball crosses (quick at first, slower as it brakes, as on screen),
 *     and on landing each colour has its own touch (ember a dull thud, azure
 *     a crisp click, sol a double knock, nebula a soft hum, aurora a fizz);
 *   - an explosion ripples ball by ball, crisper with every shot in a streak,
 *     and ends in a thump that grows with the group;
 *   - the last seconds beat like a heart; the black hole's growth is a heavy
 *     heartbeat; the radio crackles in the hand.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root);
  else root.SlidersFeel = factory(root);
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  // ---------- the building blocks ----------
  // an event: [time s, kind 0 = tap / 1 = buzz, intensity, sharpness, duration s]
  const tap = (t, i, s) => [t, 0, clamp(i), clamp(s), 0];
  const buzz = (t, d, i, s) => [t, 1, clamp(i), clamp(s), Math.max(0.01, d)];
  function clamp(v) {
    return Math.max(0, Math.min(1, v));
  }
  /** A little randomness, steady per call (a crackle never repeats itself exactly). */
  const rnd = (a, b) => a + Math.random() * (b - a);

  /** The shot's easing on screen (board-view: cubic-bezier(.32,.02,.3,1)): progress at time fraction x. */
  function easeAt(x) {
    const [x1, y1, x2, y2] = [0.32, 0.02, 0.3, 1];
    const bx = (t) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
    const by = (t) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      if (bx(mid) < x) lo = mid;
      else hi = mid;
    }
    return by((lo + hi) / 2);
  }
  /** When (fraction of the flight) the ball has covered `p` of its way. */
  function timeFor(p) {
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 16; k++) {
      const mid = (lo + hi) / 2;
      if (easeAt(mid) < p) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** Each colour lands with its own touch. */
  const LANDING = {
    ember: (t) => [tap(t, 0.8, 0.12)],
    azure: (t) => [tap(t, 0.6, 0.95)],
    sol: (t) => [tap(t, 0.55, 0.7), tap(t + 0.05, 0.38, 0.9)],
    nebula: (t) => [buzz(t, 0.08, 0.5, 0.18)],
    aurora: (t) => [tap(t, 0.5, 0.5), buzz(t + 0.015, 0.05, 0.28, 0.85)],
  };

  // ---------- the patterns ----------
  // each returns { events, curve? } (curve: [[time, intensity multiplier], …])

  const PATTERNS = {
    /** The shot, start to landing (see the header). */
    roll({ cells = 1, ms = 150, color = "azure", type = "normal", chain = 0, cleared = false } = {}) {
      const T = ms / 1000;
      const ev = [];
      if (type === "laser") {
        // a beam: a rising whine in three steps, a hard snap at the end
        ev.push(buzz(0, T * 0.4, 0.45, 0.55), buzz(T * 0.4, T * 0.35, 0.6, 0.8), buzz(T * 0.75, T * 0.25, 0.75, 1), tap(T, 1, 1));
        return { events: ev };
      }
      if (type === "rainbow") {
        // a shimmer: quick taps climbing from dull to bright
        const n = Math.max(4, Math.min(10, cells + 2));
        for (let k = 0; k < n; k++) ev.push(tap((T * k) / n, 0.25 + 0.04 * k, 0.2 + (0.8 * k) / n));
      } else {
        // the hum of the flight: strongest while it is fast, fading as it brakes
        ev.push(buzz(0, T, type === "nova" ? 0.4 : 0.22, type === "nova" ? 0.1 : 0.35));
        // a bump for every cell crossed
        for (let j = 1; j < cells; j++) ev.push(tap(T * timeFor(j / cells), 0.18, 0.55));
      }
      if (!cleared) (LANDING[color] || LANDING.azure)(T).forEach((e) => ev.push(e));
      // the balls it shoves along: a soft knock each, as they jolt on screen
      for (let k = 0; k < Math.min(chain, 5); k++) ev.push(tap(T + 0.03 + k * 0.034, 0.3 - k * 0.04, 0.35));
      // the hum fades as the ball brakes; the landing itself at full strength
      return { events: ev, curve: [[0, 1], [T * 0.5, 0.75], [T * 0.97, 0.45], [T * 0.99, 1]] };
    },
    /** An explosion: a ripple ball by ball, crisper in a streak, then a thump as big as the group. */
    burst({ size = 3, streak = 1, tier = 0 } = {}) {
      const ev = [];
      const n = Math.min(size, 12);
      const s0 = Math.min(0.95, 0.35 + 0.08 * (streak - 1));
      for (let k = 0; k < n; k++) ev.push(tap(k * 0.022, 0.3 + (0.4 * k) / n, s0 + (0.05 * k) / n));
      const end = n * 0.022;
      ev.push(tap(end, Math.min(1, 0.55 + 0.12 * tier), 0.15));
      if (tier >= 1) ev.push(buzz(end + 0.01, 0.12 + 0.12 * tier, 0.7, 0.12));
      const tail = end + 0.13 + 0.12 * tier;
      return { events: ev, curve: tier >= 1 ? [[0, 1], [end, 1], [tail, 0.05]] : null };
    },
    /** The nova: a blow, then the shock wave rolling away. */
    nova: () => ({ events: [tap(0, 1, 0.35), buzz(0.01, 0.55, 1, 0.06), tap(0.12, 0.7, 0.2)], curve: [[0, 1], [0.1, 0.9], [0.56, 0]] }),
    /** A rainbow (or laser) prize: a sparkling cascade upwards. */
    rainbowCombo: () => ({ events: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => tap(k * 0.035, 0.35 + k * 0.05, 0.3 + k * 0.1)) }),
    multiCore: (n = 2) => ({ events: Array.from({ length: Math.min(5, n + 1) }, (_, k) => tap(k * 0.07, 0.75, 1)) }),
    /** A special forged into a launcher: a click as it locks in. */
    forge: () => ({ events: [tap(0, 0.45, 0.9), tap(0.05, 0.6, 1), buzz(0.06, 0.05, 0.25, 0.9)] }),
    armed: () => ({ events: [tap(0, 0.5, 0.9), tap(0.06, 0.75, 1)] }),
    coin: () => ({ events: [tap(0, 0.35, 1), tap(0.05, 0.25, 1)] }),
    /** The tally: one tick per second counted, a touch stronger as it climbs. */
    tally: (step = 0) => ({ events: [tap(0, 0.12 + Math.min(step, 24) * 0.012, 0.95)] }),
    gem: () => ({ events: [tap(0, 0.55, 1), tap(0.08, 0.7, 1), tap(0.16, 0.4, 1)] }),
    /** A wave comes in: a swell, then the landing. */
    wave: () => ({ events: [buzz(0, 0.5, 0.65, 0.3), tap(0.52, 0.9, 0.3)], curve: [[0, 0.1], [0.45, 1], [0.5, 0.2]] }),
    /** The last seconds: a heartbeat (lub-dub) when it is urgent, a light tick before. */
    tick: (urgent) => ({ events: urgent ? [tap(0, 0.75, 0.08), tap(0.13, 0.45, 0.08)] : [tap(0, 0.25, 0.4)] }),
    /** The mason lays a stone: a heavy drop and a little rubble. */
    bossWall: () => ({ events: [tap(0, 1, 0.05), tap(0.05, 0.35, 0.6), tap(0.09, 0.25, 0.7), tap(0.14, 0.18, 0.8)] }),
    bossHit: () => ({ events: [tap(0, 0.85, 0.55), tap(0.04, 0.4, 0.3)] }),
    /** The black hole grows: a heavy heartbeat with a low hum. */
    bossGrow: () => ({ events: [tap(0, 0.9, 0.05), tap(0.16, 0.6, 0.05), buzz(0.02, 0.3, 0.35, 0.02)] }),
    win: () => ({
      events: [tap(0, 0.5, 0.5), tap(0.09, 0.6, 0.65), tap(0.18, 0.7, 0.8), tap(0.27, 0.9, 1), buzz(0.38, 0.5, 0.55, 0.6)],
      curve: [[0, 1], [0.38, 1], [0.88, 0]],
    }),
    lose: () => ({
      events: [buzz(0, 0.9, 0.8, 0.25), tap(0, 0.8, 0.3), tap(0.14, 0.6, 0.25), tap(0.3, 0.45, 0.2), tap(0.5, 0.3, 0.15)],
      curve: [[0, 1], [0.9, 0]],
    }),
    /** "Nuh-uh": two short low buzzes. */
    refuse: () => ({ events: [buzz(0, 0.05, 0.6, 0.1), buzz(0.09, 0.05, 0.6, 0.1)] }),
    /** A mine: the alarm, then the blast. */
    mine: () => ({ events: [tap(0, 0.5, 1), tap(0.1, 0.5, 0.6), tap(0.2, 0.5, 1), tap(0.3, 0.5, 0.6), tap(0.36, 1, 0.1), buzz(0.37, 0.35, 0.9, 0.08)], curve: [[0, 1], [0.36, 1], [0.72, 0]] }),
    bombTick: () => ({ events: [tap(0, 0.4, 1)] }),
    bombPlaced: () => ({ events: [buzz(0, 0.25, 0.4, 0.4)], curve: [[0, 0.2], [0.25, 1]] }),
    bombGone: () => ({ events: [tap(0, 1, 0.2), buzz(0.01, 0.9, 1, 0.04), tap(0.2, 0.6, 0.15)], curve: [[0, 1], [0.15, 0.9], [0.91, 0]] }),
    defuse: () => ({ events: [tap(0, 0.7, 1), tap(0.06, 0.5, 0.9), tap(0.12, 0.3, 0.8)] }),
    streakBreak: () => ({ events: [buzz(0, 0.25, 0.5, 0.45)], curve: [[0, 1], [0.25, 0]] }),
    /** Debris turning into cores: a creak. */
    ripen: () => ({ events: [tap(0, 0.35, 0.2), tap(0.07, 0.3, 0.3), tap(0.17, 0.4, 0.15), tap(0.22, 0.25, 0.35), buzz(0.25, 0.3, 0.3, 0.05)] }),
    /** Armour (or the screen) cracking: a snap that splinters. */
    crack: () => ({ events: [tap(0, 1, 1), tap(0.03, 0.6, 0.9), tap(0.07, 0.4, 0.8)] }),
    perfect: () => ({ events: [tap(0, 0.6, 0.8), tap(0.08, 0.6, 0.8), tap(0.16, 1, 1), buzz(0.2, 0.4, 0.4, 0.8)], curve: [[0, 1], [0.2, 1], [0.6, 0]] }),
    ui: () => ({ events: [tap(0, 0.3, 0.8)] }),
    tap: () => ({ events: [tap(0, 0.3, 0.7)] }),
    /** The receiver picks something up: crackling static and a slow deep pulse. */
    radio() {
      const ev = [];
      for (let k = 0; k < 28; k++) ev.push(tap(rnd(0, 2.4), rnd(0.15, 0.55), rnd(0.5, 1)));
      [0.4, 1.3, 2.2].forEach((t) => ev.push(buzz(t, 0.45, 0.6, 0.02)));
      return { events: ev.sort((a, b) => a[0] - b[0]) };
    },
    /** Fire Spear: the red flash as the fire ball is shot. */
    ignite: () => ({ events: [tap(0, 0.9, 0.3), buzz(0.01, 0.3, 0.6, 0.5)], curve: [[0, 1], [0.31, 0]] }),
    /** One ball catching fire: a crackle. */
    burn: () => ({ events: [tap(0, rnd(0.35, 0.6), rnd(0.7, 1)), tap(rnd(0.015, 0.03), rnd(0.15, 0.3), 1)] }),
    /** Something big appears (an artifact, a capsule, treasure): a rising shimmer and a landing. */
    reveal: () => ({ events: [...[0, 1, 2, 3, 4].map((k) => tap(k * 0.06, 0.2 + k * 0.1, 0.4 + k * 0.12)), tap(0.34, 1, 0.3), buzz(0.35, 0.35, 0.4, 0.7)], curve: [[0, 1], [0.35, 1], [0.7, 0]] }),
    /** A streak goes on: quick taps, one more and crisper for each shot in it. */
    streak: (n = 2) => ({ events: Array.from({ length: Math.min(6, n) }, (_, k) => tap(k * 0.04, 0.35 + k * 0.08, 0.5 + k * 0.08)) }),
    /** Pirates jump us on the map: three hard knocks. */
    pirates: () => ({ events: [tap(0, 0.9, 0.4), tap(0.12, 0.9, 0.4), tap(0.24, 1, 0.3), buzz(0.26, 0.3, 0.5, 0.1)], curve: [[0, 1], [0.26, 1], [0.56, 0]] }),
    /** The trap slams shut: a metal clang. */
    trap: () => ({ events: [tap(0, 1, 0.9), buzz(0.01, 0.35, 0.55, 0.7), tap(0.18, 0.4, 0.8)], curve: [[0, 1], [0.36, 0]] }),
    /** The black crack's room: a deep, slow hum. */
    rift: () => ({ events: [buzz(0, 1.2, 0.5, 0.02)], curve: [[0, 0], [0.4, 1], [1.2, 0]] }),
    /** The map opens or closes: a soft swell. */
    iris: () => ({ events: [buzz(0, 0.35, 0.3, 0.3)], curve: [[0, 0.2], [0.2, 1], [0.35, 0]] }),
  };
  // sounds that feel like another pattern
  Object.assign(PATTERNS, {
    fly: PATTERNS.wave,
    screenCrack: PATTERNS.crack,
    artifact: PATTERNS.reveal,
    chest: PATTERNS.reveal,
    levelUp: PATTERNS.reveal,
    buy: PATTERNS.coin,
  });
  /** Names played so often that every call would be too much: at most one per this many seconds. */
  const MIN_GAP = { tally: 0.035, coin: 0.06, tick: 0.2, burn: 0.03, bossHit: 0.05, ui: 0.05 };

  // ---------- playing ----------

  function createFeel({ enabled = true } = {}) {
    let on = enabled;
    const last = {};
    const cap = root.Capacitor;
    // the iPhone app: the native plugin (until it answers "not there", e.g. an older build)
    let native = Boolean(cap && typeof cap.nativePromise === "function" && (!cap.getPlatform || cap.getPlatform() !== "web"));
    const nav = root.navigator;
    const canVibrate = Boolean(nav && typeof nav.vibrate === "function");

    /** The pattern as an on/off rhythm in ms (navigator.vibrate). */
    function rhythm(events) {
      const parts = events
        .map(([t, kind, i, , d]) => [t * 1000, kind ? d * 1000 : 8 + 22 * i])
        .filter(([, len]) => len >= 6)
        .sort((a, b) => a[0] - b[0]);
      const out = [];
      let at = 0;
      for (const [t, len] of parts) {
        if (t < at - 1) {
          // overlaps the one before: just make that one longer
          if (out.length) out[out.length - 1] += Math.max(0, t + len - at);
          at = Math.max(at, t + len);
          continue;
        }
        if (out.length) out.push(Math.round(t - at));
        else if (t > 0) out.push(0, Math.round(t));
        out.push(Math.round(len));
        at = t + len;
      }
      return out.length ? out : null;
    }

    function send(p) {
      if (!p || !p.events || !p.events.length) return;
      if (native) {
        cap.nativePromise("Feel", "play", { events: p.events, curve: p.curve || [] }).catch(() => {
          native = false;
        });
        return;
      }
      if (canVibrate) {
        const r = rhythm(p.events);
        try {
          // (only once the player has touched the page: before that the browser refuses, and says so in red)
          if (r && (!nav.userActivation || nav.userActivation.hasBeenActive)) nav.vibrate(r);
        } catch {
          /* not allowed here */
        }
      }
    }

    return {
      /** Play a named pattern (unknown names are silent, so every sound can ask). */
      play(name, ...args) {
        if (!on) return;
        const make = PATTERNS[name];
        if (!make) return;
        const now = (root.performance ? root.performance.now() : Date.now()) / 1000;
        if (MIN_GAP[name] && last[name] && now - last[name] < MIN_GAP[name]) return;
        last[name] = now;
        send(make(...args));
      },
      setOn(value) {
        on = Boolean(value);
      },
      get on() {
        return on;
      },
      /** Can this device feel anything at all? */
      get available() {
        return native || canVibrate;
      },
    };
  }

  return { createFeel, PATTERNS, timeFor };
});
