/*
 * Space Sliders — particle layer.
 *
 * One canvas over the board, a fixed pool of particles, and a render loop
 * that only runs while something is alive. Particle kinds: dots (sparks),
 * streaks (fast lines along their velocity), shards (spinning squares),
 * rings (shockwaves) and flashes (soft bloom). Glows are pre-painted
 * sprites (one small canvas per colour) stamped with drawImage, never live
 * shadow blur or per-frame gradients, and the canvas is capped at 1.5×
 * pixel density: big chains stay smooth and the phone stays cool. If frames
 * still get slow the layer switches itself to a lighter mode (fewer
 * particles).
 */
(function (root) {
  "use strict";

  const POOL_SIZE = 320;
  // sparks don't need retina sharpness; a phone (touch) gets even less
  const TOUCH = root.matchMedia?.("(pointer: coarse)").matches;
  const MAX_DPR = TOUCH ? 1.15 : 1.5;
  const SPRITE = 64; // px of a pre-painted glow sprite

  /** Pre-painted glows, one per colour: soft (flash) and dot (spark with halo). */
  const sprites = new Map();
  function sprite(kind, color) {
    const key = kind + color;
    let c = sprites.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = c.height = SPRITE;
    const g2 = c.getContext("2d");
    const r = SPRITE / 2;
    const g = g2.createRadialGradient(r, r, 0, r, r, r);
    if (kind === "flash") {
      g.addColorStop(0, WHITE);
      g.addColorStop(0.25, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
    } else {
      // a bright core with a halo, like a dot with shadow blur
      g.addColorStop(0, WHITE);
      g.addColorStop(0.18, color);
      g.addColorStop(0.32, color);
      g.addColorStop(0.45, hexA(color, 0.35));
      g.addColorStop(1, "rgba(0,0,0,0)");
    }
    g2.fillStyle = g;
    g2.fillRect(0, 0, SPRITE, SPRITE);
    sprites.set(key, c);
    return c;
  }

  // for the graphics chip: rings, streaks and shards as pictures too (it only stamps pictures)
  function ringSprite(color, b) {
    const key = `ring${b}${color}`;
    let c = sprites.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = c.height = 128;
    const g2 = c.getContext("2d");
    const rc = 62 / (1 + b / 40);
    g2.strokeStyle = color;
    g2.lineWidth = (rc * b) / 20;
    g2.beginPath();
    g2.arc(64, 64, rc, 0, Math.PI * 2);
    g2.stroke();
    c.rc = rc;
    sprites.set(key, c);
    return c;
  }
  function streakSprite(color) {
    const key = `streak${color}`;
    let c = sprites.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = 64;
    c.height = 16;
    const g2 = c.getContext("2d");
    g2.strokeStyle = color;
    g2.lineWidth = 12;
    g2.lineCap = "round";
    g2.beginPath();
    g2.moveTo(8, 8);
    g2.lineTo(56, 8);
    g2.stroke();
    sprites.set(key, c);
    return c;
  }
  function solidSprite(color) {
    const key = `solid${color}`;
    let c = sprites.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = 8;
    c.height = 4;
    const g2 = c.getContext("2d");
    g2.fillStyle = color;
    g2.fillRect(0, 0, 8, 4);
    sprites.set(key, c);
    return c;
  }
  // (?gl=0 in the address: the old 2D canvas, to compare)
  const GL_OK = !/[?&]gl=0\b/.test((root.location && root.location.search) || "");

  /** A colour with alpha (for #rrggbb or any CSS colour the canvas accepts). */
  function hexA(color, a) {
    const m = /^#([0-9a-f]{6})$/i.exec(color);
    if (!m) return color;
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const WHITE = "#ffffff";

  // hand-drawn blasts (assets/balls). Bursts per ball colour, keyed by the colours game.js passes in.
  const IMG_FILES = {
    "#ff3b62": "assets/balls/burst-red.webp",
    "#2fb4ff": "assets/balls/burst-blue.webp",
    "#ffc81a": "assets/balls/burst-yellow.webp",
    "#b04dff": "assets/balls/burst-purple.webp",
    "#14f0ae": "assets/balls/burst-green.webp",
    shockwave: "assets/balls/fx-shockwave.webp",
    shards: "assets/balls/fx-shards.webp",
    nova: "assets/balls/fx-nova-explosion.webp",
    spring: "assets/balls/fx-spring-explosion.webp",
    laser: "assets/balls/fx-laser-beam.webp",
    armorShards: "assets/balls/fx-armor-shards.webp",
    stoneCrumble: "assets/balls/fx-stone-crumble.webp",
  };
  const imgs = {};
  if (root.Image) {
    for (const [key, src] of Object.entries(IMG_FILES)) {
      const img = new Image();
      img.onload = () => (imgs[key] = img);
      img.src = src;
    }
  }

  function createFx(container) {
    let canvas = document.createElement("canvas");
    canvas.className = "fx-layer";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);
    // the graphics chip when there is one (the blasts are its heaviest work), else the 2D canvas
    let gl = GL_OK ? root.SlidersGLSprites?.GLSprites.create(canvas) : null;
    let ctx = gl || canvas.getContext("2d");
    if (gl) gl.onLost = () => gl && toCanvas2D();
    /** The chip refused (a picture it may not read, a lost context): a fresh 2D canvas takes over. */
    function toCanvas2D() {
      gl?.release();
      gl = null;
      const fresh = document.createElement("canvas");
      fresh.className = canvas.className;
      fresh.setAttribute("aria-hidden", "true");
      canvas.replaceWith(fresh);
      canvas = fresh;
      ctx = canvas.getContext("2d");
      resize();
    }

    const pool = Array.from({ length: POOL_SIZE }, () => ({ alive: false }));
    let running = false;
    let last = 0;
    let width = 0;
    let height = 0;
    let lite = false;
    let slowFrames = 0;
    const reducedMotion = root.matchMedia?.("(prefers-reduced-motion: reduce)");

    function resize() {
      const dpr = Math.min(MAX_DPR, root.devicePixelRatio || 1);
      width = container.clientWidth;
      height = container.clientHeight;
      // the canvas overflows the board a little so blasts aren't clipped
      const pad = width * 0.15;
      canvas.style.left = canvas.style.top = `${-pad}px`;
      canvas.style.width = `${width + pad * 2}px`;
      canvas.style.height = `${height + pad * 2}px`;
      canvas.width = Math.round((width + pad * 2) * dpr);
      canvas.height = Math.round((height + pad * 2) * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr);
      canvas.dataset.pad = pad;
    }

    function spawn(props) {
      const p = pool.find((item) => !item.alive);
      if (!p) return;
      Object.assign(
        p,
        { alive: true, age: 0, drag: 0.9, gravity: 0, shrink: true, rot: 0, spin: 0, alpha: 1, delay: 0 },
        props
      );
      // (a colour nobody named: white, never a broken drawing)
      if (!p.img && (typeof p.color !== "string" || !p.color)) p.color = WHITE;
    }

    function loop(now) {
      if (!gl) return frame(now);
      try {
        frame(now);
      } catch (e) {
        toCanvas2D();
        running = false;
        start();
      }
    }

    function frame(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000) || 0.016);
      last = now;
      if (dt > 0.03) slowFrames++;
      else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames > 6 && !lite) {
        lite = true;
        // the whole page goes lighter too (styles.css: body.lite-fx)
        document.body.classList.add("lite-fx");
      }

      const pad = Number(canvas.dataset.pad) || 0;
      ctx.clearRect(-pad, -pad, width + pad * 2, height + pad * 2);
      ctx.globalCompositeOperation = "lighter";
      let alive = 0;
      for (const p of pool) {
        if (!p.alive) continue;
        alive++;
        if (p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.alive = false;
          continue;
        }
        const k = Math.pow(p.drag, dt * 60);
        p.vx *= k;
        p.vy = p.vy * k + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        const t = p.age / p.life;
        const size = p.shrink ? p.size * (1 - t) : p.size;
        ctx.globalAlpha = Math.max(0, (1 - t) * p.alpha);
        // one spark that cannot be drawn dies alone: it must never stop the frame
        // (a stopped frame left its last picture, a white ring, frozen over the field)
        try {
          drawOne(p, t, size);
        } catch (e) {
          p.alive = false;
        }
      }
      ctx.globalAlpha = 1;
      if (gl) gl.flush();
      if (alive) requestAnimationFrame(loop);
      else running = false;
    }

    function drawOne(p, t, size) {
      {
        if (p.kind === "img") {
          // a picture that grows and fades (burst, shards, shock ring, nova blast)
          const e = easeOut(t);
          const r = p.size * (p.from + (1 - p.from) * e);
          ctx.globalAlpha = Math.max(0, (1 - t * t) * p.alpha);
          ctx.save();
          ctx.translate(p.x, p.y);
          if (p.rot) ctx.rotate(p.rot);
          ctx.drawImage(p.img, -r, -r, r * 2, r * 2);
          ctx.restore();
        } else if (p.kind === "beam") {
          // the laser picture stretched along its line
          ctx.globalAlpha = Math.max(0, (1 - t) * p.alpha);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          const thick = p.size * (1 + 0.4 * (1 - t));
          ctx.drawImage(p.img, -p.size * 0.3, -thick / 2, p.len + p.size * 0.6, thick);
          ctx.restore();
        } else if (p.kind === "ring" && gl) {
          const r = Math.max(0.5, p.size + p.grow * easeOut(t));
          const lw = Math.max(1, p.width * (1 - t));
          const sp = ringSprite(p.color, Math.max(1, Math.min(8, Math.round((lw / r) * 20))));
          const k = r / sp.rc;
          ctx.drawImage(sp, p.x - 64 * k, p.y - 64 * k, 128 * k, 128 * k);
        } else if (p.kind === "streak" && gl) {
          const th = Math.max(0.6, size);
          const dx = p.vx * 0.05;
          const dy = p.vy * 0.05;
          const len = Math.hypot(dx, dy);
          ctx.save();
          ctx.translate(p.x - dx / 2, p.y - dy / 2);
          ctx.rotate(Math.atan2(dy, dx));
          const h = (th * 16) / 12;
          ctx.drawImage(streakSprite(p.color), -(len + th) / 2 - (th * 8) / 12, -h / 2, len + th + (th * 16) / 12, h);
          ctx.restore();
        } else if (p.kind === "shard" && gl) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.drawImage(solidSprite(p.color), -size / 2, -size / 4, size, size / 2);
          ctx.restore();
        } else if (p.kind === "ring") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, p.width * (1 - t));
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.5, p.size + p.grow * easeOut(t)), 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === "flash") {
          const r = p.size * (0.6 + easeOut(t) * 0.8);
          ctx.drawImage(sprite("flash", p.color), p.x - r, p.y - r, r * 2, r * 2);
        } else if (p.kind === "streak") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.6, size);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
          ctx.stroke();
        } else if (p.kind === "shard") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-size / 2, -size / 4, size, size / 2);
          ctx.restore();
        } else {
          // a spark: the dot and its halo in one stamp (the halo is ~3× the dot)
          const r = Math.max(0.4, size) * (lite ? 1.6 : 3.2);
          ctx.drawImage(sprite("dot", p.color), p.x - r, p.y - r, r * 2, r * 2);
        }
      }
    }

    function easeOut(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    function start() {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(loop);
    }

    function scale(strength) {
      return (reducedMotion?.matches ? 0.35 : 1) * (lite ? 0.55 : 1) * (TOUCH ? 0.8 : 1) * strength;
    }

    /** Explosion of one cleared star. `cell` = cell size in px. */
    function burst(x, y, color, cell, strength = 1, delay = 0) {
      const s = scale(strength);
      const pic = imgs[color];
      if (pic) {
        // the drawn burst and its white shards
        spawn({ kind: "img", img: pic, x, y, vx: 0, vy: 0, size: cell * 1.2 * strength, from: 0.35, life: 0.34, alpha: 1, rot: Math.random() * Math.PI * 2, shrink: false, delay });
        if (imgs.shards) spawn({ kind: "img", img: imgs.shards, x, y, vx: 0, vy: 0, size: cell * 1.1 * strength, from: 0.3, life: 0.45, alpha: 0.9, rot: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 3, shrink: false, delay });
      } else spawn({ kind: "flash", x, y, vx: 0, vy: 0, size: cell * 1.6 * strength, life: 0.36, color, shrink: false, alpha: 0.9, delay });
      spawn({ kind: "ring", x, y, vx: 0, vy: 0, size: cell * 0.2, grow: cell * 1.5 * strength, width: 5, life: 0.55, color, shrink: false, delay });
      const streaks = Math.round(14 * s);
      for (let i = 0; i < streaks; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = cell * (5 + Math.random() * 7) * strength;
        spawn({ kind: "streak", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 2.4, life: 0.35 + Math.random() * 0.2, color: Math.random() < 0.3 ? WHITE : color, drag: 0.86, delay });
      }
      const shards = Math.round(9 * s);
      for (let i = 0; i < shards; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = cell * (2 + Math.random() * 4);
        spawn({ kind: "shard", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - cell, size: cell * (0.12 + Math.random() * 0.12), life: 0.7 + Math.random() * 0.4, color, drag: 0.93, gravity: cell * 9, spin: (Math.random() - 0.5) * 18, delay });
      }
      const dots = Math.round(8 * s);
      for (let i = 0; i < dots; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = cell * (1 + Math.random() * 3);
        spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 1.5 + Math.random() * 2, life: 0.6 + Math.random() * 0.6, color: Math.random() < 0.4 ? WHITE : color, drag: 0.95, gravity: cell * 2, delay });
      }
      start();
    }

    /** Big central shockwave for large clears. */
    function shockwave(x, y, color, cell, strength = 1) {
      // the drawn ring's circle is ~80% of its picture
      if (imgs.shockwave) spawn({ kind: "img", img: imgs.shockwave, x, y, vx: 0, vy: 0, size: (cell * 0.4 + cell * 5 * strength) / 0.8, from: 0.08, life: 0.7, alpha: 0.9, shrink: false });
      else spawn({ kind: "ring", x, y, vx: 0, vy: 0, size: cell * 0.4, grow: cell * 5 * strength, width: 7, life: 0.7, color: WHITE, shrink: false, alpha: 0.9 });
      spawn({ kind: "ring", x, y, vx: 0, vy: 0, size: cell * 0.2, grow: cell * 3.6 * strength, width: 10, life: 0.6, color, shrink: false, delay: 0.06 });
      spawn({ kind: "flash", x, y, vx: 0, vy: 0, size: cell * 3 * strength, life: 0.45, color, shrink: false, alpha: 0.8 });
      start();
    }

    /** Spark where a shot ball lands against something. */
    function impact(x, y, color, cell) {
      const count = Math.round(8 * scale(1));
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        spawn({ kind: "streak", x, y, vx: Math.cos(a) * cell * 4, vy: Math.sin(a) * cell * 4, size: 1.6, life: 0.22, color, drag: 0.8 });
      }
      spawn({ kind: "ring", x, y, vx: 0, vy: 0, size: cell * 0.3, grow: cell * 0.5, width: 3, life: 0.25, color, shrink: false });
      start();
    }

    /** Glowing trail behind a flying ball: points with their delays (s). */
    function trail(points, color, cell) {
      for (const [x, y, delay] of points) {
        spawn({ x, y, vx: 0, vy: 0, size: cell * 0.16, life: 0.32, color, alpha: 0.85, delay });
        spawn({ x: x + (Math.random() - 0.5) * cell * 0.2, y: y + (Math.random() - 0.5) * cell * 0.2, vx: (Math.random() - 0.5) * cell, vy: (Math.random() - 0.5) * cell, size: 1.4, life: 0.4, color: WHITE, delay });
      }
      start();
    }

    /** Line of light along a special's blast. */
    function beam(points, color, cell) {
      points.forEach(([x, y], k) => {
        spawn({ kind: "flash", x, y, vx: 0, vy: 0, size: cell * 0.8, life: 0.4, color, shrink: false, alpha: 0.75, delay: k * 0.012 });
      });
      start();
    }

    /** The Nova's own blast picture (when it is loaded). */
    function novaBlast(x, y, cell) {
      if (!imgs.nova) return;
      spawn({ kind: "img", img: imgs.nova, x, y, vx: 0, vy: 0, size: cell * 2.4, from: 0.2, life: 0.6, alpha: 1, rot: Math.random() * Math.PI * 2, spin: 1.2, shrink: false });
      start();
    }

    /** The spring ball's own blast picture (the Dutchman's): green, its copper flying apart. */
    function springBlast(x, y, cell, big = 1) {
      const img = imgs.spring || imgs.nova;
      if (!img) return;
      spawn({ kind: "img", img, x, y, vx: 0, vy: 0, size: cell * 2.5 * big, from: 0.25, life: 0.55, alpha: 1, rot: Math.random() * Math.PI * 2, spin: 0.9, shrink: false });
      start();
    }

    /** Pieces flying apart (key: armorShards, stoneCrumble); false if the picture is not loaded. */
    function debris(x, y, key, cell, strength = 1) {
      if (!imgs[key]) return false;
      spawn({ kind: "img", img: imgs[key], x, y, vx: 0, vy: cell * 0.6, drag: 1, size: cell * 0.9 * strength, from: 0.45, life: 0.5, alpha: 1, rot: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 2.5, shrink: false });
      start();
      return true;
    }

    /** The laser beam picture from one point to another; false if the picture is not loaded. */
    function laser(x0, y0, x1, y1, cell) {
      if (!imgs.laser) return false;
      spawn({ kind: "beam", img: imgs.laser, x: x0, y: y0, vx: 0, vy: 0, drag: 1, angle: Math.atan2(y1 - y0, x1 - x0), len: Math.hypot(x1 - x0, y1 - y0), size: cell * 1.1, life: 0.7, alpha: 1, shrink: false });
      start();
      return true;
    }

    /** Celebration: fireworks over the board. */
    function fireworks(colors, cell, count = 7) {
      for (let k = 0; k < count; k++) {
        const x = width * (0.15 + Math.random() * 0.7);
        const y = height * (0.15 + Math.random() * 0.6);
        const color = colors[k % colors.length];
        const delay = k * 0.16;
        const n = Math.round(26 * scale(1));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const v = cell * (4 + Math.random() * 1.5);
          spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 2.2, life: 1 + Math.random() * 0.4, color: i % 4 ? color : WHITE, drag: 0.94, gravity: cell * 3, delay });
        }
        spawn({ kind: "flash", x, y, vx: 0, vy: 0, size: cell * 1.6, life: 0.4, color, shrink: false, delay });
      }
      start();
    }

    resize();
    /** The board is built anew: let go of the canvas (and the chip's context). */
    function destroy() {
      for (const p of pool) p.alive = false;
      gl?.release();
      canvas.remove();
    }
    return { destroy, resize, burst, shockwave, impact, trail, beam, fireworks, novaBlast, springBlast, laser, debris };
  }

  root.SlidersFx = { createFx };
})(window);
