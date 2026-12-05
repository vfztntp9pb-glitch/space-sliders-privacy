/*
 * Space Sliders: the coloured balls drawn on one canvas.
 *
 * A phone's browser struggles with dozens of DOM balls, each with gradients,
 * glows and CSS animations: every pop repaints them. Here every ball is a
 * picture painted once (a "sprite") and then only stamped onto one canvas,
 * which the phone's graphics chip does cheaply, like a native game.
 *
 * The board view keeps working with ball "elements": a SpriteBall answers the
 * few element calls it uses (classList, dataset, style.setProperty, remove,
 * getBoundingClientRect), so the game logic did not change. Blockers (stones,
 * boss cells, relics...) and the runner ship stay real DOM elements.
 *
 * The sprites are painted in code, from the look the balls had in CSS.
 * Hand-drawn pictures can take their place later: only SpriteSet changes.
 */
(function (root) {
  "use strict";

  const COLORS = {
    ember: { hi: "#fff0f4", mid: "#ff7d95", base: "#ff2d55", deep: "#4d0016", glow: "rgba(255,45,85,0.85)" },
    azure: { hi: "#effbff", mid: "#74d6ff", base: "#12a6ff", deep: "#00244f", glow: "rgba(30,170,255,0.85)" },
    sol: { hi: "#fffbe0", mid: "#ffe36e", base: "#ffbf00", deep: "#5c3200", glow: "rgba(255,196,0,0.8)" },
    nebula: { hi: "#fbf0ff", mid: "#d390ff", base: "#a23cff", deep: "#2a005c", glow: "rgba(170,70,255,0.85)" },
    aurora: { hi: "#ecfff8", mid: "#78ffd0", base: "#00e0a0", deep: "#003b2a", glow: "rgba(0,230,160,0.8)" },
    rainbow: { hi: "#ffffff", mid: "#ffffff", base: "#ff2ed6", deep: "#2a0050", glow: "rgba(255,255,255,0.85)" },
    lit: { hi: "#ffffff", mid: "#fffbe8", base: "#f4efd8", deep: "#7a6a30", glow: "rgba(255,248,215,0.95)" },
  };

  // the glyph on each colour (24×24 units, as the SVG symbols in index.html)
  const GLYPHS = {
    ember: "M5.4 12a6.6 6.6 0 1 0 13.2 0a6.6 6.6 0 1 0 -13.2 0Z",
    azure: "M12 3.8 20.2 12 12 20.2 3.8 12Z",
    sol: "M12 4.2 20.4 18.8H3.6Z",
    nebula: "M7.4 5.4h9.2a2 2 0 0 1 2 2v9.2a2 2 0 0 1 -2 2h-9.2a2 2 0 0 1 -2 -2v-9.2a2 2 0 0 1 2 -2Z",
    aurora: "M12 3 14.4 9.6 21 12 14.4 14.4 12 21 9.6 14.4 3 12 9.6 9.6Z",
    rainbow: "M12 2.5 14.3 8.8 21 9.2 15.8 13.4 17.6 20 12 16.3 6.4 20 8.2 13.4 3 9.2 9.7 8.8Z",
    lit: "M12 3 14 10 21 12 14 14 12 21 10 14 3 12 10 10Z",
  };

  // the hand-drawn balls (assets/balls, 256 px). Paths are written out in full:
  // the one-file build inlines every literal asset path.
  const PIC_FILES = {
    "bomb-ember": "assets/balls/bomb-red.webp",
    "bomb-azure": "assets/balls/bomb-blue.webp",
    "bomb-sol": "assets/balls/bomb-yellow.webp",
    "bomb-nebula": "assets/balls/bomb-purple.webp",
    "bomb-aurora": "assets/balls/bomb-green.webp",
    frame: "assets/balls/core-frame.webp",
    "frame-1": "assets/balls/core-frame-1.webp",
    "frame-2": "assets/balls/core-frame-2.webp",
    "frame-3": "assets/balls/core-frame-3.webp",
    "frame-bright": "assets/balls/core-frame-bright.webp",
    "frame-pirate": "assets/balls/core-frame-pirate.webp",
    glow: "assets/balls/core-glow.webp",
    armor: "assets/balls/armor-1.webp",
    "armor-crystal": "assets/balls/armor-crystal-1.webp",
    // ice (the ice sector): a thick ring of ice, then a broken one
    ice: "assets/balls/ice-1.webp",
    "ice-thin": "assets/balls/ice-2.webp",
    cracks: "assets/balls/cracks.webp",
    spark: "assets/balls/core-spark.webp",
    rainbow: "assets/balls/special-rainbow.webp",
    nova: "assets/balls/special-nova.webp",
    laser: "assets/balls/special-laser.webp",
    tblast: "assets/balls/special-tblast.webp",
    // Stars: the white ball, and the light it leaves (a picture of its own, the "lit" colour)
    white: "assets/balls/special-white.webp",
    // the pirate king's blast ball
    blast: "assets/balls/special-blast.webp",
    // the black ship's black ball
    black: "assets/balls/black.webp",
    "bomb-lit": "assets/balls/bomb-lit.webp",
    fire: "assets/balls/special-fire.webp",
    // the Dutchman's spring ball
    chain: "assets/balls/special-chain.webp",
  };
  // how much of its picture the ball (or a core's frame) fills
  // (?gl=0 in the address: the old 2D canvas, to compare)
  const GL_OK = !/[?&]gl=0\b/.test((root.location && root.location.search) || "");
  const COARSE = Boolean(root.matchMedia && root.matchMedia("(pointer: coarse)").matches);
  const PIC_FILL = { bomb: 0.89, frame: 0.97, glow: 0.87, spark: 1, special: 0.9, armor: 0.92, cracks: 0.9 };
  // a core: its ball sits smaller, inside the frame's opening
  const CORE_BALL = 0.72;
  const pics = {};
  let picsReady = null;
  /** Load the pictures once; resolves true when all are in (false if any is missing). */
  function loadPics() {
    if (picsReady) return picsReady;
    if (!root.Image) return (picsReady = Promise.resolve(false));
    picsReady = Promise.all(
      Object.entries(PIC_FILES).map(
        ([key, src]) =>
          new Promise((done) => {
            const img = new Image();
            img.onload = () => {
              pics[key] = img;
              done(true);
            };
            img.onerror = () => done(false);
            img.src = src;
          }),
      ),
    ).then((all) => all.every(Boolean));
    return picsReady;
  }

  const WHEEL = ["#ff2d55", "#ffbf00", "#00e0a0", "#12a6ff", "#a23cff", "#ff2d55"];

  const SKULL_SVG =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4.5 19.5 19.5 6.5M4.5 6.5l15 13' stroke='%23120c26' stroke-width='4.6' stroke-linecap='round'/%3E%3Cpath d='M4.5 19.5 19.5 6.5M4.5 6.5l15 13' stroke='%23f1ecff' stroke-width='2.6' stroke-linecap='round'/%3E%3Cpath d='M12 3.2c-3.9 0-6.4 2.5-6.4 5.9 0 2 1 3.4 2.5 4.2v2.9h7.8v-2.9c1.5-.8 2.5-2.2 2.5-4.2 0-3.4-2.5-5.9-6.4-5.9Z' fill='%23f1ecff' stroke='%23120c26' stroke-width='1.2'/%3E%3Ccircle cx='9.6' cy='9.4' r='1.7' fill='%23120c26'/%3E%3Ccircle cx='14.4' cy='9.4' r='1.7' fill='%23120c26'/%3E%3C/svg%3E";

  // ---------- timing ----------

  /** CSS cubic-bezier(x1, y1, x2, y2) as a function of 0…1. */
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1;
    const bx = 3 * (x2 - x1) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * y1;
    const by = 3 * (y2 - y1) - cy;
    const ay = 1 - cy - by;
    const sx = (s) => ((ax * s + bx) * s + cx) * s;
    const sy = (s) => ((ay * s + by) * s + cy) * s;
    const dx = (s) => (3 * ax * s + 2 * bx) * s + cx;
    return (t) => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      let s = t;
      for (let k = 0; k < 6; k++) {
        const e = sx(s) - t;
        const d = dx(s);
        if (Math.abs(e) < 1e-4 || Math.abs(d) < 1e-6) break;
        s -= e / d;
      }
      if (s < 0 || s > 1 || Math.abs(sx(s) - t) > 1e-3) {
        let lo = 0;
        let hi = 1;
        s = t;
        for (let k = 0; k < 20; k++) {
          if (sx(s) < t) lo = s;
          else hi = s;
          s = (lo + hi) / 2;
        }
      }
      return sy(s);
    };
  }

  const EASE = {
    linear: (t) => t,
    ease: bezier(0.25, 0.1, 0.25, 1),
    "ease-in": bezier(0.42, 0, 1, 1),
    "ease-out": bezier(0, 0, 0.58, 1),
    "ease-in-out": bezier(0.42, 0, 0.58, 1),
  };
  const easeCache = new Map();
  function easing(text) {
    if (EASE[text]) return EASE[text];
    if (!easeCache.has(text)) {
      const m = /cubic-bezier\(([^)]+)\)/.exec(text || "");
      const p = m ? m[1].split(",").map(Number) : null;
      easeCache.set(text, p && p.length === 4 ? bezier(...p) : EASE.ease);
    }
    return easeCache.get(text);
  }

  // one-shot animations, as the CSS keyframes they replace (s = scale, r = degrees, a = opacity, b = brightness)
  const ANIMS = {
    spawn: { ms: 300, ease: bezier(0.2, 1.5, 0.4, 1), frames: [{ o: 0, s: 0.1, a: 0 }, { o: 1 }] },
    squash: { ms: 240, ease: EASE["ease-out"], frames: [{ o: 0, sx: 1.25, sy: 0.78 }, { o: 0.55, sx: 0.92, sy: 1.08 }, { o: 1 }] },
    jolt: { ms: 180, ease: EASE["ease-out"], frames: [{ o: 0 }, { o: 0.5, s: 1.16 }, { o: 1 }] },
    pop: { ms: 240, ease: EASE["ease-in"], frames: [{ o: 0 }, { o: 0.35, s: 1.45 }, { o: 1, s: 0.1, a: 0 }], gone: true, bare: true },
    wink: { ms: 120, ease: EASE.linear, frames: [{ o: 0 }, { o: 1, a: 0 }], gone: true, bare: true },
    forge: { ms: 560, ease: bezier(0.2, 1.3, 0.4, 1), frames: [{ o: 0, s: 0, r: -180, b: 4 }, { o: 1 }] },
    warp: { ms: 620, ease: bezier(0.2, 1.4, 0.4, 1), frames: [{ o: 0, s: 0, r: -200, b: 4, a: 0 }, { o: 0.6, s: 0.75, r: -60, b: 2, a: 1 }, { o: 1 }] },
    crack: { ms: 380, ease: bezier(0.2, 1.5, 0.4, 1), frames: [{ o: 0 }, { o: 0.3, s: 1.18, r: -6, b: 2 }, { o: 1 }] },
    ripened: { ms: 620, ease: bezier(0.2, 1.4, 0.4, 1), frames: [{ o: 0, s: 0.7, b: 3 }, { o: 0.5, s: 1.25, b: 2 }, { o: 1 }] },
    swallow: { ms: 360, ease: EASE["ease-in"], frames: [{ o: 0 }, { o: 1, s: 0, r: 270, a: 0 }], gone: true },
    hop: { ms: 360, ease: bezier(0.4, 0, 0.3, 1), frames: [{ o: 0 }, { o: 0.55, s: 1.4 }, { o: 1, s: 1.1 }], keep: true },
  };
  const IDLE = { sx: 1, sy: 1, r: 0, a: 1, b: 1 };

  function frameValue(f, key) {
    if (key === "sx" || key === "sy") return f[key] ?? f.s ?? 1;
    if (key === "r") return f.r ?? 0;
    return f[key] ?? 1;
  }

  /** The animation's values at `t` ms; null once it is over. */
  function animAt(def, t) {
    const p = Math.min(1, Math.max(0, t / def.ms));
    const frames = def.frames;
    let k = 0;
    while (k < frames.length - 2 && p > frames[k + 1].o) k++;
    const f0 = frames[k];
    const f1 = frames[k + 1];
    const span = f1.o - f0.o || 1;
    const q = def.ease((p - f0.o) / span); // CSS eases each keyframe step
    const out = {};
    for (const key of ["sx", "sy", "r", "a", "b"]) {
      const v0 = frameValue(f0, key);
      const v1 = frameValue(f1, key);
      out[key] = v0 + (v1 - v0) * q;
    }
    out.a = Math.max(0, Math.min(1, out.a));
    out.b = Math.max(0, out.b);
    out.done = p >= 1;
    return out;
  }

  // ---------- painting the sprites ----------

  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h || w));
    return c;
  }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function darken(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.round(v * k);
    return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  const glyphPaths = {};
  function glyphPath(color) {
    if (!glyphPaths[color] && root.Path2D) glyphPaths[color] = new Path2D(GLYPHS[color] || GLYPHS.ember);
    return glyphPaths[color];
  }

  /**
   * Sprites painted for one size of cell. D = the reference ball diameter in
   * canvas pixels; every sprite records its own D so it can be drawn at any size.
   */
  class SpriteSet {
    constructor(cellPx, dpr) {
      this.u = cellPx; // one cell in canvas pixels
      this.dpr = dpr;
      this.D = Math.round(cellPx * 0.92);
      this.cache = new Map();
    }

    get(key, paint) {
      let s = this.cache.get(key);
      if (!s) {
        s = paint();
        this.cache.set(key, s);
      }
      return s;
    }

    /** A sprite canvas with room `pad` around a D×D ball, centred. */
    box(pad) {
      const D = this.D;
      const cv = canvas(D + pad * 2);
      const ctx = cv.getContext("2d");
      ctx.translate(cv.width / 2, cv.height / 2);
      return { cv, ctx, D };
    }

    /** The glass ball of a colour: plain (quiet), core (bright, glowing) or feed. */
    body(color, style) {
      return this.get(`body:${color}:${style}`, () => {
        const px = this.dpr;
        const c = COLORS[color] || COLORS.ember;
        const s = this.box(30 * px);
        const { ctx, D } = s;
        const r = D / 2;
        const spec = {
          plain: { rim: 0.14, ix: -5, iy: -8, ib: 12, ia: 0.55, veil: 0.24, glow: 0 },
          core: { rim: 0.35, ix: -4, iy: -6, ib: 10, ia: 0.35, veil: 0, glow: 14 },
          feed: { rim: 0.22, ix: -5, iy: -8, ib: 12, ia: 0.5, veil: 0, glow: 10 },
        }[style];
        const circle = () => {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
        };
        // the glow (or a soft drop shadow under a plain ball)
        ctx.save();
        if (spec.glow) {
          ctx.shadowColor = c.glow;
          ctx.shadowBlur = spec.glow * px;
        } else {
          ctx.shadowColor = "rgba(0,0,0,0.5)";
          ctx.shadowBlur = 4 * px;
          ctx.shadowOffsetY = 2 * px;
        }
        circle();
        ctx.fillStyle = c.base;
        ctx.fill();
        ctx.restore();

        ctx.save();
        circle();
        ctx.clip();
        // deep 3D gradient, light from the upper left
        const gx = -r + 0.34 * D;
        const gy = -r + 0.26 * D;
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 0.99 * D);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.05, "#ffffff");
        g.addColorStop(0.12, c.hi);
        g.addColorStop(0.3, c.mid);
        g.addColorStop(0.6, c.base);
        g.addColorStop(1, c.deep);
        ctx.fillStyle = g;
        ctx.fillRect(-r, -r, D, D);
        // rim light along the bottom
        ctx.save();
        ctx.translate(-r + 0.55 * D, r);
        ctx.scale(0.7 * D, 0.3 * D);
        const rim = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        rim.addColorStop(0, rgba(c.hi, 0.55));
        rim.addColorStop(0.7, rgba(c.hi, 0));
        ctx.fillStyle = rim;
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
        if (spec.veil) {
          ctx.fillStyle = `rgba(10,4,30,${spec.veil})`;
          ctx.fillRect(-r, -r, D, D);
        }
        // inner shadow toward the lower right
        ctx.save();
        ctx.shadowColor = `rgba(0,0,0,${spec.ia})`;
        ctx.shadowBlur = spec.ib * px;
        ctx.shadowOffsetX = spec.ix * px;
        ctx.shadowOffsetY = spec.iy * px;
        ctx.beginPath();
        ctx.rect(-r * 3, -r * 3, D * 3, D * 3);
        ctx.arc(0, 0, r, 0, Math.PI * 2, true);
        ctx.fillStyle = "#000";
        ctx.fill();
        ctx.restore();
        // thin bright rim
        ctx.beginPath();
        ctx.arc(0, 0, r - 0.75 * px, 0, Math.PI * 2);
        ctx.lineWidth = 1.5 * px;
        ctx.strokeStyle = `rgba(255,255,255,${spec.rim})`;
        ctx.stroke();
        ctx.restore();
        this.paintGloss(ctx, D);
        return s;
      });
    }

    /** The glossy highlight on top of a ball. */
    paintGloss(ctx, D) {
      const r = D / 2;
      ctx.save();
      ctx.translate(-r + 0.16 * D + 0.24 * D, -r + 0.08 * D + 0.14 * D);
      ctx.rotate((-20 * Math.PI) / 180);
      const w = 0.48 * D;
      const h = 0.28 * D;
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    gloss() {
      return this.get("gloss", () => {
        const s = this.box(2);
        this.paintGloss(s.ctx, s.D);
        return s;
      });
    }

    /** A special's body in a launcher while that special is armed. */
    armedBody(kind) {
      return this.get(`armed:${kind}`, () => {
        const px = this.dpr;
        const s = this.box(30 * px);
        const { ctx, D } = s;
        const r = D / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.41);
        if (kind === "nova") {
          g.addColorStop(0, "#ffffff");
          g.addColorStop(0.2, "#ffffff");
          g.addColorStop(0.45, "#ffd23f");
          g.addColorStop(0.8, "#ff7a1a");
          g.addColorStop(1, "#ff7a1a");
          ctx.shadowColor = "#ffb02e";
          ctx.shadowBlur = 16 * px;
        } else {
          g.addColorStop(0, "#ffd0d0");
          g.addColorStop(0.7, "#ff3b3b");
          g.addColorStop(1, "#ff3b3b");
          ctx.shadowColor = "#ff3b3b";
          ctx.shadowBlur = 22 * px;
        }
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
        this.paintGloss(ctx, D);
        return s;
      });
    }

    /** The rainbow: a dark ball with a white rim and glow, under its colour wheel. */
    rainbowBase(glow) {
      return this.get(`rainbowBase:${glow}`, () => {
        const px = this.dpr;
        const s = this.box(30 * px);
        const { ctx, D } = s;
        const r = D / 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = "#2a0050";
        if (glow) {
          ctx.save();
          ctx.shadowColor = "rgba(255,46,214,0.8)";
          ctx.shadowBlur = 24 * px;
          ctx.fill();
          ctx.shadowColor = "#ffffff";
          ctx.shadowBlur = 10 * px;
          ctx.fill();
          ctx.restore();
        } else ctx.fill();
        return s;
      });
    }

    wheel() {
      return this.get("wheel", () => {
        const s = this.box(2);
        const { ctx, D } = s;
        const r = D / 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        if (ctx.createConicGradient) {
          const g = ctx.createConicGradient(-Math.PI / 2, 0, 0);
          WHEEL.forEach((c, k) => g.addColorStop(k / (WHEEL.length - 1), c));
          ctx.fillStyle = g;
          ctx.fillRect(-r, -r, D, D);
        } else {
          const steps = 60;
          for (let k = 0; k < steps; k++) {
            const a0 = (k / steps) * Math.PI * 2 - Math.PI / 2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, r, a0, a0 + (Math.PI * 2) / steps + 0.02);
            ctx.fillStyle = WHEEL[Math.floor((k / steps) * (WHEEL.length - 1))];
            ctx.fill();
          }
        }
        // the white rim of the rainbow
        ctx.beginPath();
        ctx.arc(0, 0, r - this.dpr, 0, Math.PI * 2);
        ctx.lineWidth = 2 * this.dpr;
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.stroke();
        return s;
      });
    }

    /** The symbol on a ball (size: share of the ball it fills). */
    glyph(color, size, fill, shadow) {
      return this.get(`glyph:${color}:${size}:${fill}:${shadow || ""}`, () => {
        const s = this.box(4 * this.dpr);
        const { ctx, D } = s;
        const path = glyphPath(color);
        if (!path) return s;
        const box = D * size;
        ctx.save();
        if (shadow) {
          ctx.shadowColor = shadow;
          ctx.shadowBlur = 2 * this.dpr;
        }
        ctx.translate(-box / 2, -box / 2);
        ctx.scale(box / 24, box / 24);
        ctx.fillStyle = fill;
        ctx.fill(path);
        ctx.restore();
        return s;
      });
    }

    /** The white-hot light inside a core. */
    nucleus(color) {
      return this.get(`nucleus:${color}`, () => {
        const s = this.box(2);
        const { ctx, D } = s;
        const c = COLORS[color] || COLORS.ember;
        const box = D * 0.64;
        const R = box * 0.707;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.18, "#ffffff");
        g.addColorStop(0.3, c.hi);
        g.addColorStop(0.55, rgba(c.mid, 0.7));
        g.addColorStop(0.72, rgba(c.mid, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, box / 2, 0, Math.PI * 2);
        ctx.fill();
        return s;
      });
    }

    /** A ring around a ball: radius and width in shares of D. */
    ring(key, radius, width, color, glow, glowColor) {
      return this.get(`ring:${key}`, () => {
        const px = this.dpr;
        const s = this.box(D_PAD(radius, this.D) + (glow + 4) * px);
        const { ctx, D } = s;
        ctx.save();
        if (glow) {
          ctx.shadowColor = glowColor || color;
          ctx.shadowBlur = glow * px;
        }
        ctx.beginPath();
        ctx.arc(0, 0, radius * D, 0, Math.PI * 2);
        ctx.lineWidth = width * px;
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.restore();
        return s;
      });
    }

    /** A ring cut into teeth of two colours (bright rooms, pirate ships). */
    teeth(key, radius, width, on, off, count, share, shadow) {
      return this.get(`teeth:${key}`, () => {
        const px = this.dpr;
        const s = this.box(D_PAD(radius, this.D) + 8 * px);
        const { ctx, D } = s;
        const step = (Math.PI * 2) / count;
        ctx.save();
        if (shadow) {
          ctx.shadowColor = shadow;
          ctx.shadowBlur = 3 * px;
        }
        ctx.lineWidth = width * px;
        for (let k = 0; k < count; k++) {
          const a = k * step - Math.PI / 2;
          ctx.beginPath();
          ctx.arc(0, 0, radius * D, a, a + step * share);
          ctx.strokeStyle = on;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, radius * D, a + step * share, a + step);
          ctx.strokeStyle = off;
          ctx.stroke();
        }
        ctx.restore();
        return s;
      });
    }

    /** The bright spark racing round a core's orbit (drawn at the top). */
    spark() {
      return this.get("spark", () => {
        const u = this.u;
        const R = 0.14 * u;
        const cv = canvas(R * 2 + 2);
        const ctx = cv.getContext("2d");
        const g = ctx.createRadialGradient(cv.width / 2, cv.height / 2, 0, cv.width / 2, cv.height / 2, R);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.33, "#ffffff");
        g.addColorStop(0.5, "rgba(255,226,120,0.95)");
        g.addColorStop(1, "rgba(255,210,63,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, cv.width, cv.height);
        return { cv, D: this.D };
      });
    }

    /** A dark edge that sets a ball off a pale field. */
    edge(blur) {
      return this.get(`edge:${blur}`, () => {
        const px = this.dpr;
        const s = this.box((blur + 4) * px);
        const { ctx, D } = s;
        ctx.save();
        ctx.shadowColor = blur > 3 ? "rgba(42,16,96,0.55)" : "rgba(42,16,96,0.9)";
        ctx.shadowBlur = blur * px;
        ctx.beginPath();
        ctx.arc(0, 0, D / 2 + (blur > 3 ? 0 : 1.2 * px), 0, Math.PI * 2);
        ctx.fillStyle = blur > 3 ? "rgba(42,16,96,0.35)" : "rgba(42,16,96,0.9)";
        ctx.fill();
        ctx.restore();
        return s;
      });
    }

    /** A white silhouette: flashes (forge, warp) brighten a ball with it. */
    /** A hand-drawn picture, scaled once to this cell size: drawn with size = the ball's (or frame's) diameter. */
    pic(key, fill) {
      return this.get(`pic:${key}`, () => {
        const img = pics[key];
        const P = Math.ceil(this.D / fill);
        const cv = canvas(P);
        const ctx = cv.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        if (img) ctx.drawImage(img, 0, 0, P, P);
        return { cv, D: this.D };
      });
    }

    /** A soft colour halo behind a core or a launcher's ball (the pictures have no glow of their own). */
    halo(color) {
      return this.get(`halo:${color}`, () => {
        const s = this.box(2);
        const { ctx, D } = s;
        const c = COLORS[color] || COLORS.ember;
        const R = D * 0.62;
        const g = ctx.createRadialGradient(0, 0, D * 0.3, 0, 0, R);
        g.addColorStop(0, c.glow);
        g.addColorStop(1, rgba(c.base, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.fill();
        return s;
      });
    }

    flash() {
      return this.get("flash", () => {
        const s = this.box(2);
        s.ctx.beginPath();
        s.ctx.arc(0, 0, s.D / 2, 0, Math.PI * 2);
        s.ctx.fillStyle = "#ffffff";
        s.ctx.fill();
        return s;
      });
    }

    /** The steel shell of an armoured core. */
    armor() {
      return this.get("armor", () => {
        const px = this.dpr;
        const s = this.box(4 * px);
        const { ctx, D } = s;
        const r = D / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.lineCap = "butt";
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = "rgba(230,240,255,0.9)";
        ctx.lineWidth = 0.07 * D;
        ctx.beginPath();
        ctx.moveTo(-r, -r);
        ctx.lineTo(r, r);
        ctx.moveTo(r, -r);
        ctx.lineTo(-r, r);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(0, 0, r - 4 * px, 0, Math.PI * 2);
        ctx.lineWidth = 2 * px;
        ctx.strokeStyle = "rgba(60,80,120,0.9)";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r - 1.5 * px, 0, Math.PI * 2);
        ctx.lineWidth = 3 * px;
        ctx.strokeStyle = "rgba(220,232,255,0.95)";
        ctx.stroke();
        ctx.restore();
        return s;
      });
    }

    /** Cracks left on a core whose shell broke. */
    cracks() {
      return this.get("cracks", () => {
        const px = this.dpr;
        const s = this.box(2);
        const { ctx, D } = s;
        const r = D / 2 - 0.08 * D;
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = "rgba(20,0,40,0.75)";
        ctx.lineWidth = Math.max(1.5 * px, 0.035 * D);
        ctx.beginPath();
        ctx.moveTo(-r * 0.95, r * 0.45);
        ctx.lineTo(-r * 0.1, -r * 0.05);
        ctx.lineTo(r * 0.95, -r * 0.45);
        ctx.stroke();
        ctx.lineWidth = Math.max(1.2 * px, 0.025 * D);
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, -r * 0.8);
        ctx.lineTo(-r * 0.25, -r * 0.2);
        ctx.lineTo(r * 0.1, r * 0.9);
        ctx.stroke();
        ctx.restore();
        return s;
      });
    }
  }

  // room a ring sprite needs around the ball
  function D_PAD(radius, D) {
    return Math.max(0, radius * D - D / 2);
  }

  // ---------- one ball ----------

  const ANIM_CLASSES = new Set(Object.keys(ANIMS));

  /** Stands in for a ball's DOM element: the board view drives it the same way. */
  class SpriteBall {
    constructor(layer, color, type, core) {
      this.isSprite = true;
      this.layer = layer;
      this.color = COLORS[color] ? color : "ember";
      this.type = type;
      this.core = core;
      this.dataset = {};
      this.vars = {};
      this.hidden = false;
      this.x = 0;
      this.y = 0;
      this.move = null;
      this.anim = null;
      this.alpha = 1; // shown opacity (dark rooms fade it)
      this.alphaAt = 0;
      const self = this;
      const set = new Set();
      this.cls = set;
      this.classList = {
        add(...names) {
          for (const n of names) {
            set.add(n);
            if (ANIM_CLASSES.has(n)) self.startAnim(n);
          }
          self.layer.kick();
        },
        remove(...names) {
          for (const n of names) {
            set.delete(n);
            if (self.anim && self.anim.name === n) self.anim = null;
          }
          self.layer.kick();
        },
        toggle(name, on) {
          const want = on === undefined ? !set.has(name) : Boolean(on);
          if (want === set.has(name)) return want;
          if (want) this.add(name);
          else this.remove(name);
          return want;
        },
        contains: (name) => set.has(name),
      };
      this.style = {
        setProperty(name, value) {
          self.vars[name] = value;
          self.layer.kick();
        },
        get visibility() {
          return self.hidden ? "hidden" : "";
        },
        set visibility(v) {
          self.hidden = v === "hidden";
          self.layer.kick();
        },
      };
    }

    startAnim(name) {
      this.anim = { name, def: ANIMS[name], t0: performance.now() };
    }

    /** Where the ball is now (grid units, column x and row y). */
    posAt(now) {
      const m = this.move;
      if (!m) return [this.x, this.y];
      const p = Math.min(1, (now - m.t0) / m.ms);
      if (p >= 1) {
        this.move = null;
        return [this.x, this.y];
      }
      const q = m.ease(p);
      return [m.x0 + (this.x - m.x0) * q, m.y0 + (this.y - m.y0) * q];
    }

    /** Move to grid position [row, col] over `ms` (0 = at once), like the old CSS transition. */
    moveTo([r, c], ms, ease) {
      if (ms > 0) {
        const [x0, y0] = this.posAt(performance.now());
        if (x0 !== c || y0 !== r) this.move = { x0, y0, t0: performance.now(), ms, ease: easing(ease) };
      } else this.move = null;
      this.x = c;
      this.y = r;
      this.layer.kick();
    }

    remove() {
      this.layer.removeBall(this);
    }

    getBoundingClientRect() {
      return this.layer.rectOf(this);
    }
  }

  // ---------- the layer ----------

  class BallCanvas {
    /** inner: the board's grid element; cellSize(): one cell in CSS px; board: the .board element. */
    constructor(inner, board, cellSize) {
      this.inner = inner;
      this.board = board;
      this.cellSize = cellSize;
      // two canvases: the still balls are drawn once and kept; only the moving
      // or glowing ones are redrawn every frame, on a canvas above
      this.cv = document.createElement("canvas");
      this.cv.className = "ball-canvas";
      // the graphics chip, when there is one: one canvas, every frame redrawn whole in a few batches
      this.gl = GL_OK ? root.SlidersGLSprites?.GLSprites.create(this.cv) : null;
      if (this.gl) {
        this.ctx = this.gl;
        this.gl.onRestore = () => {
          this.stale = true;
          this.kick();
        };
        this.gl.onLost = () => this.gl && this.toCanvas2D();
        this.liveCv = null;
        this.liveCtx = null;
        this.els = [this.cv];
      } else {
        this.ctx = this.cv.getContext("2d");
        this.liveCv = document.createElement("canvas");
        this.liveCv.className = "ball-canvas";
        this.liveCtx = this.liveCv.getContext("2d");
        this.els = [this.cv, this.liveCv];
      }
      this.stale = true; // the still canvas must be redrawn
      this.liveUsed = false;
      this.list = [];
      this.sprites = null;
      this.frame = 0;
      this.timer = 0;
      this.skull = null;
      this.reduced = root.matchMedia?.("(prefers-reduced-motion: reduce)");
      this.pics = false; // hand-drawn pictures loaded (until then the painted sprites are used)
      loadPics().then((ok) => {
        this.pics = ok;
        if (ok) {
          this.sprites = null; // repaint the sprite set with the pictures
          this.kick();
        }
      });
      if (root.Image) {
        const img = new Image();
        img.onload = () => {
          this.skull = img;
          this.kick();
        };
        img.src = SKULL_SVG;
      }
      // the board's look (dark room, bright room, armed special...) changes from outside
      if (root.MutationObserver) {
        this.watch = new MutationObserver(() => this.kick());
        this.watch.observe(board, { attributes: true, attributeFilter: ["class", "data-armed", "data-armed-on"] });
        this.watch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      }
    }

    toCanvas2D() {
      this.gl?.release();
      this.gl = null;
      const old = this.cv;
      this.cv = document.createElement("canvas");
      this.cv.className = "ball-canvas";
      this.ctx = this.cv.getContext("2d");
      this.liveCv = document.createElement("canvas");
      this.liveCv.className = "ball-canvas";
      this.liveCtx = this.liveCv.getContext("2d");
      this.els = [this.cv, this.liveCv];
      old.replaceWith(this.cv, this.liveCv);
      this.width = 0;
      this.pad = -1;
      this.stale = true;
      this.liveRects = null;
      this.kick();
    }

    destroy() {
      this.watch?.disconnect();
      cancelAnimationFrame(this.frame);
      clearTimeout(this.timer);
      this.list = [];
      this.gl?.release();
      for (const cv of this.els) cv.remove();
    }

    add(color, type, core) {
      const ball = new SpriteBall(this, color, type, core);
      this.list.push(ball);
      this.kick();
      return ball;
    }

    removeBall(ball) {
      const k = this.list.indexOf(ball);
      if (k >= 0) this.list.splice(k, 1);
      this.kick();
    }

    rectOf(ball) {
      const box = this.inner.getBoundingClientRect();
      const cell = box.width / (this.inner.clientWidth / this.cellSize() || 1);
      const [x, y] = ball.posAt(performance.now());
      return { left: box.left + x * cell, top: box.top + y * cell, width: cell, height: cell, right: box.left + (x + 1) * cell, bottom: box.top + (y + 1) * cell, x: box.left + x * cell, y: box.top + y * cell };
    }

    /** The board changed size: measure again and redraw. */
    resized() {
      this.width = 0;
      this.kick();
    }

    /** Ask for a redraw on the next frame (`changed`: a ball or the board changed, not just time). */
    kick(changed = true) {
      if (changed) this.stale = true;
      if (this.frame) return;
      clearTimeout(this.timer);
      this.timer = 0;
      this.frame = requestAnimationFrame((now) => this.draw(now));
    }

    /** Fit the canvas to the grid (with a margin for glows); repaint the sprites for a new size. */
    fit() {
      const cell = this.cellSize();
      // the grid's width is measured once (a layout read every frame costs), again after a resize
      if (!this.width) this.width = this.inner.clientWidth;
      const w = this.width;
      if (!cell || !w) return false;
      // (a phone: 1.5 pixels per point is sharp enough, and half the work of 2)
      // (sharp on a phone too: the graphics chip stamps them, the sharper picture costs little)
      const dpr = Math.min(root.devicePixelRatio || 1, 2);
      const pad = Math.ceil(cell * 0.6);
      const size = Math.round((w + pad * 2) * dpr);
      if (this.cv.width !== size || this.pad !== pad || this.dpr !== dpr) {
        this.pad = pad;
        this.dpr = dpr;
        for (const cv of this.els) {
          cv.width = size;
          cv.height = size;
          Object.assign(cv.style, { left: `${-pad}px`, top: `${-pad}px`, width: `${w + pad * 2}px`, height: `${w + pad * 2}px` });
        }
        this.stale = true;
        this.liveRects = null;
      }
      const u = cell * dpr;
      if (!this.sprites || Math.abs(this.sprites.u - u) > 0.5) {
        this.sprites = new SpriteSet(u, dpr);
        this.gl?.resetAtlas();
        this.stale = true;
      }
      return true;
    }

    draw(now) {
      this.frame = 0;
      // nothing drawn while it cannot be seen (the map, the lobby or another app over it): the next kick wakes it
      if (document.hidden || document.body.classList.contains("covered")) {
        this.asleep = true;
        return;
      }
      this.asleep = false;
      if (!this.fit()) return;
      const b = this.board.classList;
      const env = {
        now,
        u: this.sprites.u,
        off: this.pad * this.dpr,
        dark: b.contains("dark"),
        darkRoom: b.contains("dark-room"),
        bright: b.contains("bright"),
        pirate: b.contains("pirate-fight"),
        armed: this.board.dataset.armed || "",
        // a special in hand: every launcher blinks between its own ball and the special
        // (the game flips this twice a second; nothing is redrawn in between)
        armedOn: this.board.dataset.armedOn === "1",
        still: document.body.classList.contains("lite-fx") || Boolean(this.reduced?.matches),
        // only the system's "reduce motion" stops the few specials in the launchers (cheap, and they must call)
        calm: Boolean(this.reduced?.matches),
      };
      // which balls move or glow right now
      const live = [];
      for (const ball of this.list) {
        const on = this.isLive(ball, env);
        if (on !== ball.live) {
          ball.live = on;
          this.stale = true; // it leaves (or joins) the still canvas
        }
        if (on) live.push(ball);
      }
      let moving = false; // something that needs every frame
      if (this.gl && !this.gl.noLayer) {
        // the still field is drawn once into a layer of its own (again only when something changes);
        // an animation frame lays it down and draws only what moves or glows on top
        if (this.stale || live.length || this.liveUsed) {
          const ctx = this.gl;
          try {
            if (this.stale) {
              this.stale = false;
              ctx.beginLayer();
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              for (const ball of this.list) if (ball.live !== "full") this.drawBall(ctx, ball, env, ball.live ? "base" : "all");
              ctx.endLayer();
            }
            if (!ctx.noLayer) {
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.clearRect();
              ctx.drawLayer();
              for (const ball of live) if (this.drawBall(ctx, ball, env, ball.live === "full" ? "all" : "overlay") === 2) moving = true;
              ctx.flush();
            } else this.stale = true;
          } catch (e) {
            // the chip refused (a picture it may not read): the two 2D canvases take over
            console.error("ball layer", e);
            root.__logError?.((e && e.stack) || e, "ball layer");
            this.toCanvas2D();
            return;
          }
          this.liveUsed = live.length > 0;
        }
      } else if (this.gl) {
        // (no layer to draw into on this chip: all of it each frame, as before)
        if (this.stale || live.length || this.liveUsed) {
          this.stale = false;
          const ctx = this.gl;
          try {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect();
            for (const ball of this.list) if (this.drawBall(ctx, ball, env, "all") === 2) moving = true;
            ctx.flush();
          } catch (e) {
            this.toCanvas2D();
            return;
          }
          this.liveUsed = live.length > 0;
        }
      } else if (this.stale) {
        this.stale = false;
        const ctx = this.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.cv.width, this.cv.height);
        for (const ball of this.list) if (ball.live !== "full") this.drawBall(ctx, ball, env, ball.live ? "base" : "all");
      }
      if (!this.gl && (live.length || this.liveUsed)) {
        const ctx = this.liveCtx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        // wipe only where balls were drawn last frame (a whole-canvas wipe costs a weak phone more)
        const old = this.liveRects;
        if (!old || old.length > 40) ctx.clearRect(0, 0, this.liveCv.width, this.liveCv.height);
        else for (const r of old) ctx.clearRect(r[0], r[1], r[2], r[2]);
        this.liveRects = [];
        for (const ball of live) if (this.drawBall(ctx, ball, env, ball.live === "full" ? "all" : "overlay") === 2) moving = true;
        this.liveUsed = live.length > 0;
      }
      if (moving) this.kick(false);
      else if (live.length && !env.still) {
        // endless glows need no more than ~20 frames a second (moving balls still get every frame)
        // (a phone: 12 a second, its battery counts every frame)
        // (the balls' slow glow: ~30 frames a second, smooth to the eye, half of what the screen could)
        this.timer = setTimeout(() => this.kick(false), 33);
      }
    }

    /** The opacity a ball should have (dark rooms hide what is not lit). */
    alphaFor(ball, env) {
      if (!env.dark || ball.cls.has("is-feed")) return 1;
      if (ball.cls.has("lit")) return Math.max(0.07, parseFloat(ball.vars["--lit"]) || 1);
      if (ball.cls.has("peek")) return 0.85;
      return 0.07;
    }

    /**
     * Does this ball change from frame to frame? "full": it moves, animates or
     * pulses as a whole; "overlay": only its glow does (a core's nucleus and
     * spark), so the ball itself stays on the still canvas; false: it is still.
     */
    isLive(ball, env) {
      if (ball.hidden) return false;
      if (ball.anim) {
        const over = performance.now() - ball.anim.t0 >= ball.anim.def.ms;
        if (!over) return "full";
        if (ball.anim.def.gone) return false;
      }
      if (ball.move) return "full";
      if (env.darkRoom && this.alphaFor(ball, env) !== ball.alpha) return "full";
      const cls = ball.cls;
      if (cls.has("will-clear")) return "full";
      if (cls.has("hint-shot") && !env.still) return "full";
      if (!env.calm && cls.has("is-feed") && (ball.type === "rainbow" || ball.type === "nova" || ball.type === "laser" || ball.type === "fire" || ball.type === "tblast" || ball.type === "white" || ball.type === "black" || ball.type === "blast")) return "full";
      if (env.still) return false;
      if (ball.type === "rainbow" || (cls.has("is-feed") && (ball.type === "nova" || ball.type === "laser" || ball.type === "tblast" || ball.type === "white" || ball.type === "black" || ball.type === "blast"))) return "full";
      if (ball.core || ball.type === "nova" || cls.has("ripe-soon")) return "overlay";
      return false;
    }

    /**
     * Draw one ball; returns 2 while it animates, 1 if it has an endless effect, else 0.
     * part: "all", "base" (without the endless glows) or "overlay" (only those).
     */
    drawBall(ctx, ball, env, part = "all") {
      if (ball.hidden) return 0;
      const B = part !== "overlay";
      const O = part !== "base";
      const S = this.sprites;
      const { now, u } = env;
      let busy = 0;
      let a = IDLE;
      if (ball.anim) {
        a = animAt(ball.anim.def, now - ball.anim.t0);
        if (a.done) {
          if (ball.anim.def.gone) return 0; // popped: stays gone until removed
          if (!ball.anim.def.keep) {
            ball.anim = null;
            a = IDLE;
          }
        } else busy = 2;
      }
      const [gx, gy] = ball.posAt(now);
      if (ball.move) busy = 2;
      const cls = ball.cls;
      const feed = cls.has("is-feed");
      const aimed = feed && cls.has("is-aimed");
      const core = ball.core;
      const type = ball.type;
      const bare = ball.anim && ball.anim.def.bare; // popping: rings off

      // opacity: dark rooms, closed launchers
      const want = this.alphaFor(ball, env);
      if (want !== ball.alpha) {
        if (env.darkRoom && ball.alphaAt) {
          const tau = cls.has("peek") ? 60 : 220;
          const k = 1 - Math.exp(-Math.min(50, now - ball.alphaAt) / tau);
          ball.alpha += (want - ball.alpha) * k;
          if (Math.abs(want - ball.alpha) < 0.01) ball.alpha = want;
          else busy = 2;
        } else ball.alpha = want;
      }
      ball.alphaAt = now;
      let alpha = ball.alpha * a.a * (cls.has("in-closed") ? 0.18 : 1);
      if (alpha <= 0.003) return busy;

      // size of the orb in canvas px
      let d;
      if (feed) d = aimed ? 0.92 : type === "nova" || type === "rainbow" ? 0.88 : 0.8;
      else d = core ? 0.82 : 0.9;
      d *= u;
      let bright = a.b;
      if (aimed) bright *= 1.3;
      else if (cls.has("will-move") || cls.has("in-chain")) bright *= 1.2;
      let pulse = 1;
      if (cls.has("will-clear") && !ball.anim) {
        const w = 0.5 - 0.5 * Math.cos(((now % 700) / 700) * Math.PI * 2);
        pulse = 1 + 0.12 * w;
        busy = Math.max(busy, 1);
      }

      const cx = env.off + (gx + 0.5) * u;
      const cy = env.off + (gy + 0.5) * u;
      if (ctx === this.liveCtx) {
        // the square this ball may paint (with its glow), wiped next frame
        const ext = Math.ceil((0.75 * u + 34 * this.dpr) * Math.max(1, Math.abs(a.sx), Math.abs(a.sy), pulse));
        this.liveRects.push([Math.floor(cx - ext), Math.floor(cy - ext), ext * 2]);
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      if (a.r) ctx.rotate((a.r * Math.PI) / 180);
      if (a.sx !== 1 || a.sy !== 1) ctx.scale(a.sx, a.sy);
      const stamp = (s, size, rot) => {
        const k = size / s.D;
        const w = s.cv.width * k;
        const h = s.cv.height * k;
        if (rot) {
          ctx.save();
          ctx.rotate(rot);
          ctx.drawImage(s.cv, -w / 2, -h / 2, w, h);
          ctx.restore();
        } else ctx.drawImage(s.cv, -w / 2, -h / 2, w, h);
      };
      const od = d * pulse;
      if (this.pics) {
        busy = Math.max(busy, this.drawPicBall(ctx, stamp, ball, env, { B, O, od, feed, aimed, bright, bare, pulse }));
        ctx.restore();
        return busy;
      }

      // a pale room: a dark edge so every colour stands out
      if (env.bright && B) stamp(S.edge(core ? 6 : 2), od);

      // the body
      const armed = feed ? env.armed : "";
      const isRainbow = type === "rainbow";
      let showWheel = isRainbow;
      let body = null;
      if (!isRainbow) {
        if (armed === "nova" && aimed) body = S.armedBody("nova");
        else if (armed === "laser" && aimed) body = S.armedBody("laser");
        else body = S.body(ball.color, feed ? "feed" : core ? "core" : "plain");
      }
      if (body && B) stamp(body, od);
      if (armed === "rainbow" && !isRainbow && (aimed || env.armedOn)) showWheel = true;
      if (showWheel && B) {
        stamp(S.rainbowBase(feed), od);
        const spin = env.still ? 0 : ((now % 1600) / 1600) * Math.PI * 2;
        stamp(S.wheel(), od, spin);
        stamp(S.gloss(), od);
        if (!env.still) busy = Math.max(busy, 1);
      }
      if (bright > 1.01 && B) {
        const was = ctx.globalAlpha;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = was * Math.min(1, bright - 1);
        stamp(showWheel ? S.wheel() : body, od);
        if (bright > 2) {
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = was * Math.min(1, (bright - 2) / 2);
          stamp(S.flash(), od);
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = was;
      }

      // a core's breathing nucleus
      const plainCore = core && type === "normal" && !cls.has("armored") && !cls.has("cracked");
      const glow = plainCore && !showWheel && O;
      if (glow) {
        let ns = 1;
        let na = 1;
        if (!env.still) {
          const w = 0.5 - 0.5 * Math.cos(((now % 1500) / 1500) * Math.PI * 2);
          ns = 0.82 + 0.26 * w;
          na = 0.75 + 0.25 * w;
          busy = Math.max(busy, 1);
        }
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * na;
        stamp(S.nucleus(ball.color), od * ns);
        ctx.globalAlpha = was;
      }

      // the symbol (again over the nucleus when only the glow is drawn)
      if (!B && !glow) {
        // no symbol
      } else if (showWheel) stamp(S.glyph(isRainbow ? "rainbow" : ball.color, 0.58, "rgba(255,255,255,0.95)", "rgba(0,0,0,0.6)"), od);
      else if (core) stamp(S.glyph(ball.color, 0.46, darken((COLORS[ball.color] || COLORS.ember).deep, 0.85)), od);
      else stamp(S.glyph(ball.color, 0.58, "rgba(14,0,34,0.62)"), od);

      // armour, cracks
      if (cls.has("armored") && !feed && B) stamp(S.armor(), od);
      if (cls.has("cracked") && !feed && B) stamp(S.cracks(), od);

      // specials' rings
      if (type === "nova" && O) {
        let ra = 1;
        let rs = 1;
        if (!env.still) {
          const w = 0.5 - 0.5 * Math.cos(((now % 1200) / 1200) * Math.PI * 2);
          ra = 1 - 0.6 * w;
          rs = 1 + 0.1 * w;
          busy = Math.max(busy, 1);
        }
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * ra;
        stamp(S.ring("nova", 0.66, 2.5, "#ffffff", 14), od * rs);
        ctx.globalAlpha = was;
      }
      if (type === "laser" && B) stamp(S.ring("laser", 0.5 + this.dpr / S.D, 2, "#ff3b3b", 18), od);

      // preview marks
      if (cls.has("will-hit") && B) stamp(S.ring("hit", 0.5 + (1.25 * this.dpr) / S.D, 2.5, "#28e6ff", 20), od);
      // nothing done for a while: a launcher's ball with a good shot breathes a white ring
      if (cls.has("hint-shot") && B) {
        const was = ctx.globalAlpha;
        const w = env.still ? 1 : 0.5 - 0.5 * Math.cos(((now % 1000) / 1000) * Math.PI * 2);
        ctx.globalAlpha = was * (0.35 + 0.65 * w);
        stamp(S.ring("hint-shot", 0.5 + (1.6 * this.dpr) / S.D, 3, "#ffffff", 18, "rgba(72,232,255,0.95)"), od * (1 + 0.12 * w));
        ctx.globalAlpha = was;
      }
      if (cls.has("will-clear") && B) {
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * (pulse - 1) / 0.12;
        stamp(S.ring("clear", 0.5 + (1.25 * this.dpr) / S.D, 2.5, "#ffffff", 22), od);
        ctx.globalAlpha = was;
      }

      // the core's orbit: on the cell's edge, not on the orb
      if (core && !bare) {
        const cell = u * 0.92; // sprites measure in D = 0.92 cell
        const steel = cls.has("armored");
        const R0 = 0.5 / 0.92; // orbit radius in D
        if (env.pirate) {
          if (O) stamp(S.teeth("pirate", R0 + 0.01, 3.2, "#ff2e4d", "#120c26", 12, 0.6, null), cell, env.still ? 0 : ((now % 4000) / 4000) * Math.PI * 2);
          if (!env.still) busy = Math.max(busy, 1);
        } else {
          if (B) stamp(S.ring(steel ? "steel" : "gold", R0 - (1.5 * this.dpr) / S.D, 3, steel ? "#c9d2e6" : "#ffd23f", steel ? 8 : 6, steel ? "rgba(201,210,230,0.8)" : "rgba(255,210,63,0.8)"), cell);
          if (cls.has("hint-core") && !env.still && O) {
            const w = 0.5 - 0.5 * Math.cos(((now % 900) / 900) * Math.PI * 2);
            const was = ctx.globalAlpha;
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = was * w;
            stamp(S.ring("hint", R0, 5, "#ffd23f", 12), cell);
            ctx.globalCompositeOperation = "source-over";
            ctx.globalAlpha = was;
            busy = Math.max(busy, 1);
          }
          const spin = env.still ? 0 : ((now % 1800) / 1800) * Math.PI * 2;
          if (!O) {
            // the turning parts are drawn with the glow
          } else if (env.bright) stamp(S.teeth("bright", R0 + 0.04, 4, "#ffb800", "#2a1060", 8, 22 / 45, "rgba(42,16,96,0.8)"), cell, spin);
          else {
            const sp = S.spark();
            const w = sp.cv.width;
            ctx.save();
            ctx.rotate(spin);
            ctx.drawImage(sp.cv, -w / 2, -0.488 * u - w / 2, w, w);
            ctx.restore();
          }
          if (!env.still) busy = Math.max(busy, 1);
        }
        // the pirates' mark on their ships
        if (env.pirate && this.skull && B) {
          const sz = od * 0.62;
          ctx.drawImage(this.skull, -sz / 2, -od / 2 - 0.22 * od, sz, sz);
        }
      }

      // dangerous rooms: the gold arc that fills shot by shot
      if (cls.has("ripening") && !bare) {
        const R = 0.46 * u - 1.25 * this.dpr;
        const ripe = Math.max(0, Math.min(1, parseFloat(ball.vars["--ripe"]) || 0));
        const blink = cls.has("ripe-soon") && !env.still;
        ctx.lineWidth = 2.5 * this.dpr;
        if (B) {
          ctx.beginPath();
          ctx.arc(0, 0, R, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,210,63,0.14)";
          ctx.stroke();
        }
        const was = ctx.globalAlpha;
        if (blink) {
          ctx.globalAlpha = was * (1 - 0.55 * (0.5 - 0.5 * Math.cos(((now % 700) / 700) * Math.PI * 2)));
          busy = Math.max(busy, 1);
        }
        if (blink ? O : B) {
          ctx.beginPath();
          ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + ripe * Math.PI * 2);
          ctx.strokeStyle = "#ffd23f";
          ctx.stroke();
        }
        ctx.globalAlpha = was;
      }
      ctx.restore();
      return busy;
    }

    /** A ball from the hand-drawn pictures (the picture carries the symbol and a core's frame). */
    drawPicBall(ctx, stamp, ball, env, { B, O, od, feed, aimed, bright, bare, pulse }) {
      const S = this.sprites;
      const { now, u } = env;
      const cls = ball.cls;
      const core = ball.core;
      const type = ball.type;
      const armed = feed ? env.armed : "";
      let busy = 0;
      const wave = (ms) => 0.5 - 0.5 * Math.cos(((now % ms) / ms) * Math.PI * 2);

      // which picture
      let key = `bomb-${ball.color}`;
      let fill = PIC_FILL.bomb;
      let size = core ? (od / 0.82) * CORE_BALL : od;
      let spin = 0;
      let special = type === "rainbow" || type === "nova" || type === "laser" || type === "fire" || type === "tblast" || type === "white" || type === "black" || type === "blast" || type === "chain" ? type : "";
      // (the Dutchman's chain ball: its own picture once it is there)
      if (special === "chain" && !pics.chain) special = "nova";
      // the special in hand shows on the launchers (blinking with their own balls), still: it is cheap
      const shown = Boolean(armed && !special && (aimed || env.armedOn));
      if (shown) special = armed;
      if (special) {
        key = special;
        fill = PIC_FILL.special;
        size = od;
        if (special === "rainbow" && !env.still) {
          spin = ((now % 4000) / 4000) * Math.PI * 2;
          busy = 1;
        }
        // in a launcher every special turns and breathes, so it calls to be fired
        // (not the one in hand shown on every launcher: that only blinks)
        if (feed && !env.calm && !shown) {
          const period = { rainbow: 4000, nova: 3200, laser: 5000, fire: 3600, tblast: 4400, white: 4200, black: 3800, blast: 4600, chain: 4000 }[special] || 4000;
          spin = ((now % period) / period) * Math.PI * 2;
          size *= 1 + 0.07 * wave(1100);
          busy = 1;
        }
      }
      if (!pics[key]) key = `bomb-${ball.color}`;
      const body = S.pic(key, fill);

      if (env.bright && B) stamp(S.edge(core ? 6 : 2), od);
      // a glow behind cores and launchers' balls
      if (B && (core || feed || special)) stamp(S.halo(special ? "rainbow" : ball.color), core ? u : od);
      if (B) stamp(body, size, spin);
      if (special && feed && B && !env.calm && !shown) {
        // and glows brighter with each breath
        const was = ctx.globalAlpha;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = was * 0.28 * wave(1100);
        stamp(body, size, spin);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = was;
      }
      if (bright > 1.01 && B) {
        const was = ctx.globalAlpha;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = was * Math.min(1, bright - 1);
        stamp(body, size, spin);
        if (bright > 2) {
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = was * Math.min(1, (bright - 2) / 2);
          stamp(S.flash(), od);
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = was;
      }

      // a core: lightning plays inside it, and its frame holds it
      const frameSize = (od / 0.82) * 0.98;
      if (core && !special) {
        if (O && !env.still) {
          const was = ctx.globalAlpha;
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = was * (0.35 + 0.5 * wave(1500));
          stamp(S.pic("glow", PIC_FILL.glow), size, ((now % 9000) / 9000) * Math.PI * 2);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = was;
          busy = 1;
        }
        if (B && !bare) stamp(S.pic(env.pirate ? "frame-pirate" : env.bright ? "frame-bright" : "frame", PIC_FILL.frame), frameSize);
      }

      // armour (crystal in the pale rooms), and the cracks it leaves
      if (cls.has("armored") && !feed && B) {
        // the armour lets the colour through: a little see-through, a bright ring
        // of the ball's colour round it and its symbol on top (blue and violet looked alike)
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * 0.72;
        stamp(S.pic(env.bright ? "armor-crystal" : "armor", PIC_FILL.armor), size * 1.06);
        ctx.globalAlpha = was;
        const c = COLORS[ball.color] || COLORS.ember;
        stamp(S.ring(`armor-${ball.color}`, 0.5 + (1.6 * this.dpr) / S.D, 3.5, c.mid, 12, c.glow), od);
        stamp(S.glyph(ball.color, 0.5, c.hi, c.deep), od);
      }
      if (cls.has("cracked") && !feed && B) stamp(S.pic("cracks", PIC_FILL.cracks), size);
      // ice (the ice sector): a frosted shell over the ball; thin ice is cracked
      if (cls.has("frozen") && !feed && B) {
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * 0.95;
        stamp(S.pic(cls.has("ice-thin") ? "ice-thin" : "ice", PIC_FILL.armor), size * 1.16);
        ctx.globalAlpha = was;
      }

      // a nova or laser keeps its colour as a ring (it still counts as that colour)
      if ((type === "nova" || type === "laser") && B) {
        const c = COLORS[ball.color] || COLORS.ember;
        stamp(S.ring(`tone-${ball.color}`, 0.5 + (1.5 * this.dpr) / S.D, 3, c.base, 10, c.glow), od);
      }
      if (type === "nova" && O && !env.still) {
        const w = wave(1200);
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * (1 - 0.6 * w);
        stamp(S.ring("nova", 0.66, 2.5, "#ffffff", 14), od * (1 + 0.1 * w));
        ctx.globalAlpha = was;
        busy = 1;
      }

      // preview marks
      if (cls.has("will-hit") && B) stamp(S.ring("hit", 0.5 + (1.25 * this.dpr) / S.D, 2.5, "#28e6ff", 20), od);
      // nothing done for a while: a launcher's ball with a good shot breathes a white ring
      if (cls.has("hint-shot") && B) {
        const was = ctx.globalAlpha;
        const w = env.still ? 1 : 0.5 - 0.5 * Math.cos(((now % 1000) / 1000) * Math.PI * 2);
        ctx.globalAlpha = was * (0.35 + 0.65 * w);
        stamp(S.ring("hint-shot", 0.5 + (1.6 * this.dpr) / S.D, 3, "#ffffff", 18, "rgba(72,232,255,0.95)"), od * (1 + 0.12 * w));
        ctx.globalAlpha = was;
      }
      if (cls.has("will-clear") && B) {
        const was = ctx.globalAlpha;
        ctx.globalAlpha = (was * (pulse - 1)) / 0.12;
        stamp(S.ring("clear", 0.5 + (1.25 * this.dpr) / S.D, 2.5, "#ffffff", 22), od);
        ctx.globalAlpha = was;
      }

      // a core: a spark races round its frame
      if (core && !bare) {
        const cell = u * 0.92;
        const R0 = 0.5 / 0.92;
        if (O && !env.still) {
          const turn = ((now % 1800) / 1800) * Math.PI * 2;
          const sp = S.pic("spark", PIC_FILL.spark);
          const w = u * 0.3;
          ctx.save();
          ctx.rotate(turn);
          ctx.drawImage(sp.cv, -w / 2, -0.43 * u - w / 2, w, w);
          ctx.restore();
          busy = 1;
        }
        if (cls.has("hint-core") && O && !env.still) {
          const was = ctx.globalAlpha;
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = was * wave(900);
          stamp(S.ring("hint", R0, 5, "#ffd23f", 12), cell);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = was;
        }
      }

      // dangerous rooms: the core's frame builds up shot by shot (a quarter, half, three
      // quarters); whole and blinking means it becomes a core with the next shot
      if (cls.has("ripening") && !bare) {
        const ripe = Math.max(0, Math.min(1, parseFloat(ball.vars["--ripe"]) || 0));
        const soon = cls.has("ripe-soon");
        const stage = soon ? "frame" : ripe >= 0.75 ? "frame-3" : ripe >= 0.5 ? "frame-2" : ripe >= 0.25 ? "frame-1" : null;
        const blink = soon && !env.still;
        if (stage && (blink ? O : B)) {
          const was = ctx.globalAlpha;
          ctx.globalAlpha = was * (blink ? 0.75 - 0.5 * wave(700) : 0.6); // fainter than a real core's frame
          stamp(S.pic(stage, PIC_FILL.frame), frameSize);
          ctx.globalAlpha = was;
        }
        if (blink) busy = 1;
      }
      return busy;
    }
  }

  root.SlidersBallCanvas = { BallCanvas, SpriteBall, ANIMS, bezier, animAt };
})(window);
