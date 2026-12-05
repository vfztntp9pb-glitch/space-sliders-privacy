/*
 * Space Sliders — living space background.
 *
 * Drifting neon nebula clouds, three parallax star layers that twinkle, and
 * an occasional shooting star. Drawn at device-pixel-ratio 1 and throttled
 * to ~25 fps; pauses while the tab is hidden; a single still frame when the
 * player prefers reduced motion. The soft nebulae are painted at a quarter
 * of the resolution into their own canvas and only repainted a few times a
 * second (or while they change colour or flare), so a frame costs one
 * full-screen copy plus the stars: light on a phone's battery.
 */
(function (root) {
  "use strict";

  const NEBULAE = [
    { color: [255, 46, 214], x: 0.15, y: 0.18, r: 0.55, speed: 0.00006, phase: 0 },
    { color: [40, 220, 255], x: 0.85, y: 0.3, r: 0.5, speed: 0.00005, phase: 2 },
    { color: [124, 70, 255], x: 0.55, y: 0.8, r: 0.65, speed: 0.00004, phase: 4 },
    { color: [255, 120, 60], x: 0.95, y: 0.95, r: 0.35, speed: 0.00007, phase: 1 },
  ];

  // (a phone draws the drifting stars 15 times a second, a computer 25)
  const FRAME_MS = 33;
  function createSpaceBackground() {
    let canvas = document.createElement("canvas");
    canvas.className = "space-bg";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
    // the graphics chip when there is one (one full-screen stamp and the stars in one batch)
    const GL_OK = !/[?&]gl=0\b/.test((root.location && root.location.search) || "");
    let gl = GL_OK ? root.SlidersGLSprites?.GLSprites.create(canvas) : null;
    let ctx = gl || canvas.getContext("2d");
    if (gl) gl.onLost = () => {
      if (!gl) return;
      toCanvas2D();
      draw?.(performance.now());
    };
    /** The chip refused: a fresh 2D canvas takes over. */
    function toCanvas2D() {
      gl?.release();
      gl = null;
      const fresh = document.createElement("canvas");
      fresh.className = canvas.className;
      fresh.setAttribute("aria-hidden", "true");
      fresh.style.visibility = canvas.style.visibility;
      canvas.replaceWith(fresh);
      canvas = fresh;
      ctx = canvas.getContext("2d");
      resize();
    }
    const still = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    let stars = [];
    let shooting = null;
    let last = 0;
    let pulse = 0; // brief brightening after big explosions
    // sector theme: each cloud eases from its current colour to the target
    const colors = NEBULAE.map((n) => n.color.slice());
    let target = colors.map((c) => c.slice());

    function resize() {
      w = canvas.width = root.innerWidth;
      h = canvas.height = root.innerHeight;
      const count = Math.round((w * h) / 2600);
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        layer: Math.random() < 0.6 ? 0 : Math.random() < 0.75 ? 1 : 2,
        tw: Math.random() * Math.PI * 2,
      }));
      draw(performance.now());
    }

    // the nebula layer: quarter resolution, repainted only when needed
    const neb = document.createElement("canvas");
    const nctx = neb.getContext("2d");
    let nebAt = -Infinity;
    const NEB_SCALE = 0.25;

    function paintNebulae(t) {
      const nw = (neb.width = Math.max(1, Math.round(w * NEB_SCALE)));
      const nh = (neb.height = Math.max(1, Math.round(h * NEB_SCALE)));
      nctx.globalCompositeOperation = "source-over";
      nctx.fillStyle = "#06031a";
      nctx.fillRect(0, 0, nw, nh);
      nctx.globalCompositeOperation = "lighter";
      const base = Math.max(nw, nh);
      for (let k = 0; k < NEBULAE.length; k++) {
        const n = NEBULAE[k];
        const rgb = colors[k].map(Math.round).join(",");
        const a = t * n.speed + n.phase;
        const x = (n.x + Math.sin(a) * 0.06) * nw;
        const y = (n.y + Math.cos(a * 1.3) * 0.05) * nh;
        const r = n.r * base * (1 + Math.sin(a * 2) * 0.05);
        const g = nctx.createRadialGradient(x, y, 0, x, y, r);
        const alpha = 0.2 + pulse * 0.15;
        g.addColorStop(0, `rgba(${rgb},${alpha})`);
        g.addColorStop(0.5, `rgba(${rgb},${alpha * 0.35})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        nctx.fillStyle = g;
        nctx.fillRect(0, 0, nw, nh);
      }
      nebAt = t;
      neb.glDirty = true;
    }

    // the chip only stamps pictures: a star dot, two colours, and the shooting star's tail
    const dot = (rgb) => {
      const c = document.createElement("canvas");
      c.width = c.height = 4;
      const g2 = c.getContext("2d");
      g2.fillStyle = `rgb(${rgb})`;
      g2.fillRect(0, 0, 4, 4);
      return c;
    };
    const DOTS = gl ? [dot("255,255,255"), dot("190,240,255")] : null;
    let tail = null;
    function tailPic() {
      if (tail) return tail;
      tail = document.createElement("canvas");
      tail.width = 128;
      tail.height = 6;
      const g2 = tail.getContext("2d");
      const g = g2.createLinearGradient(0, 0, 128, 0);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(120,220,255,0)");
      g2.fillStyle = g;
      g2.fillRect(0, 2, 128, 2);
      return tail;
    }

    function draw(t) {
      if (!gl) return paint(t);
      try {
        paint(t);
      } catch (e) {
        toCanvas2D();
      }
    }

    function paint(t) {
      let changing = pulse > 0;
      for (let k = 0; k < colors.length; k++) {
        for (let j = 0; j < 3; j++) {
          const d = target[k][j] - colors[k][j];
          if (Math.abs(d) > 0.5) changing = true;
          colors[k][j] += d * 0.04;
        }
      }
      // the clouds drift very slowly: a fresh paint twice a second is plenty
      if (changing || t - nebAt > 500 || neb.width !== Math.max(1, Math.round(w * NEB_SCALE))) paintNebulae(t);
      if (gl) {
        gl.setTransform(1, 0, 0, 1, 0, 0);
        gl.clearRect();
        gl.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(neb, 0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      const drift = t * 0.004;
      for (const s of stars) {
        const speed = [0.15, 0.4, 0.9][s.layer];
        const y = (s.y + drift * speed) % h;
        const twinkle = 0.55 + 0.45 * Math.sin(t * 0.002 + s.tw);
        const size = [0.7, 1.1, 1.7][s.layer];
        if (gl) {
          gl.globalAlpha = twinkle * [0.45, 0.7, 0.95][s.layer];
          gl.drawImage(DOTS[s.layer === 2 ? 1 : 0], s.x, y, size, size);
          continue;
        }
        ctx.fillStyle = `rgba(${s.layer === 2 ? "190,240,255" : "255,255,255"},${twinkle * [0.45, 0.7, 0.95][s.layer]})`;
        ctx.fillRect(s.x, y, size, size);
      }

      if (shooting) {
        const k = (t - shooting.start) / shooting.life;
        if (k >= 1) shooting = null;
        else if (gl) {
          const x = shooting.x + shooting.dx * k;
          const y = shooting.y + shooting.dy * k;
          const len = Math.hypot(shooting.dx, shooting.dy) * 0.18;
          gl.save();
          gl.globalAlpha = 1 - k;
          gl.translate(x, y);
          gl.rotate(Math.atan2(-shooting.dy, -shooting.dx));
          gl.drawImage(tailPic(), 0, -3, len, 6);
          gl.restore();
        } else {
          const x = shooting.x + shooting.dx * k;
          const y = shooting.y + shooting.dy * k;
          const g = ctx.createLinearGradient(x, y, x - shooting.dx * 0.18, y - shooting.dy * 0.18);
          g.addColorStop(0, `rgba(255,255,255,${1 - k})`);
          g.addColorStop(1, "rgba(120,220,255,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - shooting.dx * 0.18, y - shooting.dy * 0.18);
          ctx.stroke();
        }
      } else if (!still && Math.random() < 0.004) {
        shooting = { x: Math.random() * w, y: Math.random() * h * 0.4, dx: w * 0.5, dy: h * 0.25, start: t, life: 900 };
      }
      pulse = Math.max(0, pulse - 0.02);
      if (gl) {
        gl.globalAlpha = 1;
        gl.globalCompositeOperation = "source-over";
        gl.flush();
      }
    }

    let paused = false;
    let looping = false;
    // (it sleeps between its frames: no waking up 60 times a second for nothing; covered or away, not at all)
    function loop(t) {
      if (document.hidden || paused) {
        looping = false;
        return;
      }
      last = t;
      draw(t);
      setTimeout(() => requestAnimationFrame(loop), FRAME_MS);
    }
    function wake() {
      if (looping || still || paused || document.hidden) return;
      looping = true;
      requestAnimationFrame(loop);
    }
    document.addEventListener("visibilitychange", wake);

    root.addEventListener("resize", resize);
    resize();
    wake();

    return {
      /** Stop (or go on) drawing: a room picture covers the sky. */
      setPaused(v) {
        paused = Boolean(v);
        // (covered by a room's picture: not composited either)
        canvas.style.visibility = paused ? "hidden" : "";
        wake();
      },
      /** Flash the nebula after a big explosion. */
      flare(strength = 1) {
        pulse = Math.min(1.5, pulse + strength);
      },
      /** Ease the nebula clouds to a sector's colours (four RGB triples). */
      setColors(rgbList, instant = false) {
        target = rgbList.map((c) => c.slice());
        if (instant || still) {
          target.forEach((c, k) => (colors[k] = c.slice()));
          draw(performance.now());
        }
      },
    };
  }

  root.SlidersSpace = { createSpaceBackground };
})(window);
