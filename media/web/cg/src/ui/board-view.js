/*
 * Space Sliders — board view.
 *
 * Renders the board (an n x n field + one ring of launchers, n grows with
 * the level) and owns all board animations and pointer input. Slots are
 * built once per field size; balls are DOM elements keyed by ball id and
 * moved with CSS transforms, so moving a ball never rebuilds the board.
 */
(function (root) {
  "use strict";

  const R = root.SlidersRules;
  const SVG_NS = "http://www.w3.org/2000/svg";
  /** Margin around the launchers (in cells) that holds the "next" balls. */
  const NEXT_MARGIN = 0.45;

  let FIELD = 8; // field size n
  let N = FIELD + 2; // grid size including the launcher ring

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /** How loud a clear is: 3 → 0, 4 → 1, 5 → 2, 6+ → 3. */
  const clearTier = (n) => (n >= 6 ? 3 : n === 5 ? 2 : n === 4 ? 1 : 0);
  const HIT_STOP = [70, 110, 190, 280];

  /** What a ball element shows; if this changes the element is rebuilt. */
  const ballKey = (ball) => `${ball.color}|${ball.type}|${ball.core ? 1 : 0}${ball.runner ? "|r" : ""}${ball.eye ? "|e" : ""}`;

  /** Grid position [row, col] of a field cell index. */
  function cellPos(i) {
    return [Math.floor(i / FIELD) + 1, (i % FIELD) + 1];
  }

  /** Grid position [row, col] of a feed. */
  function feedPos(feed) {
    if (feed.side === "top") return [0, feed.line + 1];
    if (feed.side === "bottom") return [N - 1, feed.line + 1];
    if (feed.side === "left") return [feed.line + 1, 0];
    return [feed.line + 1, N - 1];
  }

  // blockers drawn from pictures (styles.css: .ball.blk.pic); the boss's cells keep their CSS look
  const PICTURED = new Set(["stone", "metal", "lock", "ore", "relic", "anomaly", "bomb", "prize", "hole", "goo", "crystal", "diamond", "altar"]);

  class BoardView {
    constructor(el, handlers, size = 8) {
      FIELD = size;
      N = size + 2;
      this.el = el;
      this.handlers = handlers;
      this.balls = new Map(); // ball id -> element
      // balls a running shot animation is still moving or popping: sync leaves them to it
      this.locked = new Map(); // ball id -> how many running shots hold it
      this.slots = [];
      this.feedSlots = []; // feed index -> slot element
      this.previewMarks = [];
      this.ghosts = [];
      this.pressed = false;
      this.aimed = null;
      this.reducedMotion = root.matchMedia?.("(prefers-reduced-motion: reduce)");
      this.build();
      this.bindInput();
    }

    // ---------- building ----------

    /** Rebuild the grid when a level uses a different field size. */
    setSize(size) {
      if (size === FIELD && this.slots.length) return;
      FIELD = size;
      N = size + 2;
      this.build();
    }

    build() {
      this._cell = 0;
      this.el.innerHTML = "";
      this.slots = [];
      this.feedSlots = [];
      this.balls = new Map();
      this.previewMarks = [];
      this.ghosts = [];
      this.warns = [];
      this.el.style.setProperty("--n", N);
      this.el.dataset.size = FIELD;
      // inner grid: leaves a margin around the launchers for the "next" balls
      this.inner = this.div("board-inner");
      this.inner.style.inset = `${(NEXT_MARGIN / (N + NEXT_MARGIN * 2)) * 100}%`;
      this.el.appendChild(this.inner);

      this.slotLayer = this.div("slot-layer");
      this.frame = this.div("field-frame");
      this.pathLayer = this.div("path-layer");
      this.mineLayer = this.div("mine-layer");
      this.ballLayer = this.div("ball-layer");
      this.ghostLayer = this.div("ghost-layer");
      this.popupLayer = this.div("popup-layer");
      this.mines = new Map(); // field index → mine element
      // the coloured balls are stamped on one canvas (see ball-canvas.js); blockers stay DOM
      this.canvas?.destroy();
      this.canvas = root.SlidersBallCanvas && document.createElement("canvas").getContext ? new root.SlidersBallCanvas.BallCanvas(this.inner, this.el, () => this.cellSize) : null;
      this.inner.append(this.slotLayer, this.frame, this.pathLayer, this.mineLayer, ...(this.canvas ? this.canvas.els : []), this.ballLayer, this.ghostLayer);
      this.fx?.destroy?.();
      this.fx = root.SlidersFx.createFx(this.inner);
      this.inner.append(this.popupLayer);

      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const slot = document.createElement("div");
          const edge = r === 0 || c === 0 || r === N - 1 || c === N - 1;
          const corner = (r === 0 || r === N - 1) && (c === 0 || c === N - 1);
          slot.className = corner ? "slot void" : edge ? "slot feed" : "slot cell";
          slot.style.setProperty("--x", c);
          slot.style.setProperty("--y", r);
          this.slotLayer.appendChild(slot);
          this.slots.push(slot);
        }
      }

      const ringFeeds = R.createState({ seed: 1, size: FIELD, colors: 1, balls: 0, shots: 1 }).feeds;
      ringFeeds.forEach((feed, index) => {
        const [r, c] = feedPos(feed);
        const slot = this.slots[r * N + c];
        slot.dataset.side = feed.side;
        slot.dataset.feed = index;
        // the ball that comes next from this launcher, shown behind it
        const next = document.createElement("span");
        next.className = "next";
        next.appendChild(this.makeOrb("ember"));
        slot.appendChild(next);
        this.feedSlots[index] = slot;
      });

      if (root.ResizeObserver) {
        this.resizeObserver?.disconnect();
        this.resizeObserver = new ResizeObserver(() => {
          this._cell = 0;
          this.fx.resize();
          this.canvas?.resized();
        });
        this.resizeObserver.observe(this.inner);
      }
    }

    div(className) {
      const d = document.createElement("div");
      d.className = className;
      return d;
    }

    /** A coloured orb with its glyph (colour is never the only cue). */
    makeOrb(color) {
      const orb = document.createElement("div");
      orb.className = "orb";
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("class", "glyph");
      svg.setAttribute("aria-hidden", "true");
      const use = document.createElementNS(SVG_NS, "use");
      use.setAttribute("href", `#g-${color}`);
      svg.appendChild(use);
      orb.appendChild(svg);
      return orb;
    }

    setOrbColor(holder, color) {
      if (holder.dataset.color === color) return;
      holder.dataset.color = color;
      holder.className = holder.className.replace(/\s?c-\w+/g, "") + ` c-${color}`;
      holder.querySelector("use").setAttribute("href", `#g-${color}`);
    }

    makeBallEl(ball) {
      const el = document.createElement("div");
      el.dataset.key = ballKey(ball);
      if (R.isBlocker(ball)) {
        // boss cells and stones: no colour, no glyph
        el.className = `ball blk blk-${ball.type}${ball.rich ? " rich" : ""}${PICTURED.has(ball.type) ? " pic" : ""}`;
        if (ball.type === "stone") el.dataset.v = ball.id % 3; // three stone shapes
        if (ball.mason) el.classList.add("mason"); // a block of the mason's wall
        if (ball.eye) el.classList.add("goo-eye"); // the last boss's eye, in its putty
        const body = document.createElement("div");
        body.className = "orb";
        el.appendChild(body);
        this.ballLayer.appendChild(el);
        this.balls.set(ball.id, el);
        return el;
      }
      if (this.canvas && !ball.runner) {
        const sprite = this.canvas.add(ball.color, ball.type, Boolean(ball.core));
        sprite.dataset.key = ballKey(ball);
        if (ball.core) sprite.classList.add("core");
        this.balls.set(ball.id, sprite);
        return sprite;
      }
      el.className = `ball c-${ball.color}`;
      if (ball.type !== "normal") el.classList.add(`t-${ball.type}`);
      if (ball.core) el.classList.add("core");
      if (ball.runner) el.classList.add("runner");
      el.appendChild(this.makeOrb(ball.color));
      this.ballLayer.appendChild(el);
      this.balls.set(ball.id, el);
      return el;
    }

    place(el, [r, c], ms = 0, easing = "cubic-bezier(.2,.8,.25,1)") {
      if (el.isSprite) return el.moveTo([r, c], ms, easing);
      el.style.setProperty("--dur", `${ms}ms`);
      el.style.setProperty("--ease", easing);
      el.style.setProperty("--x", c);
      el.style.setProperty("--y", r);
    }

    // ---------- syncing ----------

    /**
     * Make the DOM match the state. New balls appear with a spawn animation
     * unless `instant` is set; balls no longer present are removed.
     */
    sync(state, { instant = false } = {}) {
      this.state = state;
      const seen = new Set();
      const show = (ball, pos, isFeed) => {
        seen.add(ball.id);
        if (this.locked.has(ball.id)) return; // still flying (or popping) in a shot
        let el = this.balls.get(ball.id);
        // an element must always show exactly this ball (colour, type, core)
        if (el && el.dataset.key !== ballKey(ball)) {
          el.remove();
          this.balls.delete(ball.id);
          el = null;
        }
        const fresh = !el;
        if (fresh) el = this.makeBallEl(ball);
        el.classList.toggle("is-feed", isFeed);
        if (ball.type === "bomb") {
          el.dataset.fuse = ball.fuse;
          el.style.fontSize = `${Math.round(this.cellSize * 0.42)}px`;
          el.classList.toggle("urgent", ball.fuse <= 2);
        }
        this.showRipeness(el, ball, isFeed, state.ripen);
        // relic stones show how many blasts they still take
        if (ball.type === "relic" || ball.type === "anomaly" || ball.type === "crystal") {
          el.dataset.hp = ball.hp;
          // its picture wears down: whole, cracked, nearly gone
          const left = ball.hp / (ball.hpMax || ball.hp || 1);
          el.dataset.stage = left > 0.67 ? 1 : left > 0.34 ? 2 : 3;
        }
        // the black putty: a small blackness, bigger, full
        if (ball.type === "goo") el.dataset.stage = ball.stage;
        // (an eye hurt: it flinches, and shows how much it still takes)
        if (ball.eye) {
          if (el.dataset.hp && Number(el.dataset.hp) > ball.hp) this.retrigger(el, "eye-hurt");
          el.dataset.hp = ball.hp;
          el.dataset.half = ball.half;
        }
        // the chase: how many shots until the stranger hops again
        if (ball.runner && state.runner) el.dataset.hop = state.runner.timer;
        // armoured cores: a shell while armour lasts, cracks once it is broken
        el.classList.toggle("armored", !isFeed && ball.armor > 0);
        el.classList.toggle("cracked", !isFeed && ball.armor === 0);
        // frozen (the ice sector): thick ice, then thin, then free
        el.classList.toggle("frozen", !isFeed && ball.ice > 0);
        el.classList.toggle("ice-thin", !isFeed && ball.ice === 1);
        this.place(el, pos, 0);
        if (fresh && !instant && ball.mason && !isFeed) this.dropWall(el, pos);
        else if (fresh && !instant && ball.type === "goo") this.retrigger(el, "goo-fill");
        else if (fresh && !instant) this.retrigger(el, "spawn");
      };

      state.cells.forEach((ball, i) => ball && show(ball, cellPos(i), false));
      state.feeds.forEach((feed, index) => {
        show(feed.queue[0], feedPos(feed), true);
        this.balls.get(feed.queue[0].id)?.classList.toggle("in-closed", Boolean(feed.closed));
        this.setOrbColor(this.feedSlots[index].firstChild, feed.queue[1].color);
        this.feedSlots[index].classList.toggle("is-blocked", !R.canFire(state, index));
        this.feedSlots[index].classList.toggle("is-closed", Boolean(feed.closed));
      });

      for (const [id, el] of this.balls) {
        if (!seen.has(id) && !this.locked.has(id)) {
          el.remove();
          this.balls.delete(id);
        }
      }
      this.dressBoss(state);
      this.showBossTarget(state);
      this.showMines(state);
      this.showGoo(state);
      this.dressGoo(state);
    }

    /**
     * The black putty's full cells run together into one blackness: each one
     * reaches over into its full neighbours, and only its outer corners are round.
     */
    dressGoo(state) {
      if (!state.goo) return;
      const n = state.size;
      // (the monster's eye counts as blackness too: its ring of putty runs into it)
      const eye = state.boss && state.boss.kind === "eye" && !state.boss.defeated;
      const full = (r, c) => r >= 0 && c >= 0 && r < n && c < n && ((state.cells[r * n + c]?.type === "goo" && state.cells[r * n + c].stage >= 3) || (eye && state.cells[r * n + c]?.type === "boss"));
      // a cell it is taking: the blackness runs right up to it (its splash picture goes on from there, no gap)
      const taking = new Set((state.status === "playing" ? state.goo.next : []).map((t) => `${t.from}>${t.index}`));
      const into = (i, r, c) => r >= 0 && c >= 0 && r < n && c < n && taking.has(`${i}>${r * n + c}`);
      state.cells.forEach((ball, i) => {
        if (!ball || ball.type !== "goo") return;
        const el = this.balls.get(ball.id);
        if (!el) return;
        const r = Math.floor(i / n);
        const c = i % n;
        const [t, rt, b, l] = ball.stage >= 3 ? [full(r - 1, c) || into(i, r - 1, c), full(r, c + 1) || into(i, r, c + 1), full(r + 1, c) || into(i, r + 1, c), full(r, c - 1) || into(i, r, c - 1)] : [false, false, false, false];
        const reach = (on) => (on ? "-12%" : "4%");
        el.style.setProperty("--gt", reach(t));
        el.style.setProperty("--gr", reach(rt));
        el.style.setProperty("--gb", reach(b));
        el.style.setProperty("--gl", reach(l));
        // a bright violet rim on its free sides only (the whole mass gets one outline, no seams inside)
        const rim = (on) => (on || ball.stage < 3 ? "transparent" : "rgba(214, 110, 255, 0.95)");
        el.style.setProperty("--rt", rim(t));
        el.style.setProperty("--rr", rim(rt));
        el.style.setProperty("--rb", rim(b));
        el.style.setProperty("--rl", rim(l));
        const round = (a, b2) => (a || b2 ? "0" : "42%");
        el.style.setProperty("--gtl", round(t, l));
        el.style.setProperty("--gtr", round(t, rt));
        el.style.setProperty("--gbr", round(b, rt));
        el.style.setProperty("--gbl", round(b, l));
      });
    }

    /**
     * The cells the black putty is taking: its blackness creeps over each a
     * stage a move, out of the putty's side (the pictures creep from the left:
     * turned towards the cell). Over the balls: one planted there shows under it.
     */
    showGoo(state) {
      this.gooMarks = this.gooMarks || new Map();
      const want = new Map();
      if (state.goo && state.status === "playing") for (const t of state.goo.next) if (t.from !== null && t.from !== undefined) want.set(t.index, t);
      for (const [i, mark] of this.gooMarks) {
        if (want.get(i)?.from === mark.from) continue;
        mark.el.remove();
        this.gooMarks.delete(i);
      }
      const n = state.size;
      for (const [i, t] of want) {
        const stage = String(Math.min(4, t.stage || 1));
        const had = this.gooMarks.get(i);
        if (had) {
          if (had.el.dataset.stage !== stage) {
            had.el.dataset.stage = stage;
            if (!this.fast) this.retrigger(had.el, "creep");
          }
          continue;
        }
        const from = t.from;
        const dr = Math.floor(i / n) - Math.floor(from / n);
        const dc = (i % n) - (from % n);
        const turn = dc > 0 ? 0 : dr > 0 ? 90 : dc < 0 ? 180 : -90;
        const el = document.createElement("div");
        el.className = "goo-mark";
        el.dataset.stage = stage;
        el.style.setProperty("--turn", `${turn}deg`);
        // (which way the blackness comes from: its seam with the mass is hidden there)
        el.dataset.from = dc > 0 ? "left" : dr > 0 ? "top" : dc < 0 ? "right" : "bottom";
        const pic = document.createElement("i");
        el.appendChild(pic);
        this.place(el, cellPos(i), 0);
        this.ghostLayer.appendChild(el);
        this.gooMarks.set(i, { el, from });
        if (!this.fast) this.retrigger(el, "spawn");
      }
    }

    /** What the black putty did this move: bites, blobs gone, blackness grown back, new cells. */
    async playGoo(ev) {
      const purple = "#8a3cff";
      const at = (i) => this.center(cellPos(i));
      for (const b of ev.bitten) {
        const [x, y] = at(b.index);
        this.fx.burst(x, y, purple, this.cellSize, 0.7);
        const el = this.balls.get(this.state.cells[b.index]?.id);
        if (el) this.retrigger(el, "goo-bite");
      }
      for (const v of ev.vanished) {
        const [x, y] = at(v.index);
        this.fx.shockwave(x, y, purple, this.cellSize, 0.6);
        this.fx.burst(x, y, "#1a0f2a", this.cellSize, 1);
        const el = this.balls.get(v.cell.id);
        if (el) el.classList.add("goo-gone");
      }
      for (const g of ev.regrown) {
        const el = this.balls.get(this.state.cells[g.index]?.id);
        if (el) {
          el.dataset.stage = g.stage;
          this.retrigger(el, "goo-grow");
        }
      }
      // a taking stopped: its blackness falls apart
      for (const st of ev.stopped || []) {
        const m = this.gooMarks?.get(st.index);
        if (!m) continue;
        this.gooMarks.delete(st.index);
        m.el.classList.add("goo-take-gone");
        setTimeout(() => m.el.remove(), 420);
        const [x, y] = at(st.index);
        this.fx.burst(x, y, purple, this.cellSize, 0.5);
      }
      let ate = false;
      if (ev.spread.length && !this.fast) {
        for (const sp of ev.spread) {
          const [x, y] = at(sp.index);
          // the last of the blackness closes over the cell; a ball under it is swallowed
          const m = this.gooMarks?.get(sp.index);
          if (m) {
            m.el.dataset.stage = "4";
            this.retrigger(m.el, "gulp");
          }
          if (sp.swallowed) {
            ate = true;
            this.fx.burst(x, y, "#120818", this.cellSize, 1.1);
            this.fx.shockwave(x, y, "#5a1d9a", this.cellSize, 0.5);
          } else this.fx.burst(x, y, "#2a1a3a", this.cellSize, 0.6);
        }
        if (ate) await wait(380);
      }
      if (ev.vanished.length && !this.fast) {
        this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
        this.retrigger(this.el, "shake-s");
      }
      await wait(this.fast || (!ev.vanished.length && !ev.bitten.length) ? 0 : 260);
    }

    /** Trap mines: pulsing marks on empty cells (a ball must not stop there). */
    showMines(state) {
      const want = new Set(state.mines || []);
      for (const [i, el] of this.mines) {
        if (!want.has(i)) {
          el.remove();
          this.mines.delete(i);
        }
      }
      for (const i of want) {
        if (this.mines.has(i)) continue;
        const el = document.createElement("div");
        el.className = "mine";
        el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="5"/></svg>';
        this.place(el, cellPos(i), 0);
        this.mineLayer.appendChild(el);
        this.mines.set(i, el);
        if (this.mines.size && !this.fast) this.retrigger(el, "spawn");
      }
    }

    /** A ball stopped on a mine: a red blast where it was. */
    mineBlast(index) {
      const [x, y] = this.center(cellPos(index));
      this.fx.shockwave(x, y, "#ff3b3b", this.cellSize, 1.1);
      this.fx.burst(x, y, "#ff5a3b", this.cellSize, 1.3);
      this.fx.burst(x, y, "#ffd23f", this.cellSize, 0.8);
      if (!this.fast) {
        this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
        this.retrigger(this.el, "shake-l");
      }
    }

    /** The time bomb went off (or was defused) at a cell. */
    bombBlast(index, defused) {
      const [x, y] = this.center(cellPos(index));
      if (defused) {
        this.fx.shockwave(x, y, "#48ffb0", this.cellSize, 0.8);
        this.fx.burst(x, y, "#48ffb0", this.cellSize, 1);
      } else {
        this.fx.shockwave(x, y, "#ff3b3b", this.cellSize, 1.6);
        this.fx.burst(x, y, "#ff7a1a", this.cellSize, 1.6);
        if (!this.fast) {
          this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
          this.retrigger(this.el, "punch");
        }
      }
    }

    /**
     * Dangerous rooms: debris carries a gold arc that fills shot by shot;
     * when it closes the ball turns into a core.
     */
    showRipeness(el, ball, isFeed, ripen) {
      const active = Boolean(ripen) && !isFeed && !ball.core && ball.type === "normal";
      el.classList.toggle("ripening", active);
      if (!active) {
        el.classList.remove("ripe-soon");
        return;
      }
      const age = ball.age || 0;
      el.style.setProperty("--ripe", ((age + 1) / ripen).toFixed(3));
      el.classList.toggle("ripe-soon", age + 1 >= ripen);
    }

    /** Debris that just turned into cores: a gold flare at each one. */
    ripenIn(turned) {
      turned.forEach((t, k) => {
        const el = this.balls.get(t.ball.id);
        setTimeout(() => {
          if (el) this.retrigger(el, "ripened");
          const [x, y] = this.center(cellPos(t.index));
          this.fx.shockwave(x, y, "#ffd23f", this.cellSize, 0.35);
          this.fx.burst(x, y, "#ffd23f", this.cellSize, 0.5);
        }, this.fast ? 0 : k * 110);
      });
    }

    /**
     * Tutorial pointer: a pulsing finger on a launcher (or a field cell when
     * `onCell` is set). Pass null to hide it.
     */
    showHand(index, { onCell = false } = {}) {
      this.hand?.remove();
      this.hand = null;
      for (const slot of this.feedSlots) slot.classList.remove("is-hint");
      if (index === null || index === undefined) return;
      const hand = document.createElement("div");
      hand.className = "hand";
      hand.innerHTML =
        '<span class="hand-ring"></span><img class="hand-pic" alt="" src="assets/ui/hand.webp" />';
      const pos = onCell ? cellPos(index) : feedPos(this.state.feeds[index]);
      hand.style.setProperty("--x", pos[1]);
      hand.style.setProperty("--y", pos[0]);
      this.popupLayer.appendChild(hand);
      this.hand = hand;
      if (!onCell) this.feedSlots[index]?.classList.add("is-hint");
    }

    /**
     * The boss's body is one picture over its 2×2 block: each cell shows its
     * quarter (data-q), and the tower wears down with its hit points (data-stage).
     */
    dressBoss(state) {
      const boss = state.boss;
      if (!boss) return;
      // the crystal monster: one picture over its 1×2 body, each cell its half
      // (the monster's eye too: its picture tires with its hit points)
      if (boss.kind === "crystal" || boss.kind === "eye") {
        const left = boss.hp / (boss.hpMax || 1);
        (boss.body || []).forEach((i, k) => {
          const el = state.cells[i] && this.balls.get(state.cells[i].id);
          if (!el) return;
          el.dataset.half = k ? "r" : "l";
          // (the eye shrinks only every five hits: it takes a beating first)
          if (boss.kind === "eye") {
            const hits = (boss.hpMax || 0) - boss.hp;
            el.dataset.stage = hits < 5 ? 1 : hits < 10 ? 2 : 3;
          }
        });
        return;
      }
      const n = state.size;
      const at = (r, c) => (r >= 0 && c >= 0 && r < n && c < n ? state.cells[r * n + c] : null);
      // the mason's tower: always its 2×2 in the middle, wearing down with its hit points
      const r0 = Math.floor(n / 2) - 1;
      const c0 = Math.floor((n - 1) / 2);
      const left = boss.hp / (boss.hpMax || boss.hp || 1);
      const stage = left > 0.67 ? 1 : left > 0.34 ? 2 : 3;
      for (let dr = 0; dr < 2; dr++) {
        for (let dc = 0; dc < 2; dc++) {
          const ball = at(r0 + dr, c0 + dc);
          const el = ball && this.balls.get(ball.id);
          if (!el || ball.type !== "boss") continue;
          el.dataset.q = `${dr}${dc}`;
          el.classList.add("boss-part");
          el.dataset.stage = stage;
        }
      }
      // the devourer: wherever its hole stands as a whole 2×2, that square shows the devourer;
      // single hole cells (a bite left over, a fresh growth) are just holes
      const whole = new Map(); // cell index -> quarter
      for (let r = 0; r < n - 1; r++) {
        for (let c = 0; c < n - 1; c++) {
          const quad = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]];
          if (quad.some(([rr, cc]) => at(rr, cc)?.type !== "hole" || whole.has(rr * n + cc))) continue;
          quad.forEach(([rr, cc], k) => whole.set(rr * n + cc, `${k >> 1}${k & 1}`));
        }
      }
      state.cells.forEach((ball, i) => {
        if (!ball || ball.type !== "hole") return;
        const el = this.balls.get(ball.id);
        if (!el) return;
        const q = whole.get(i);
        if (q) {
          el.dataset.q = q;
          el.classList.add("boss-part");
        } else {
          delete el.dataset.q;
          el.classList.remove("boss-part");
        }
        // the devourer is not there yet until its birth (devourerBirth)
        el.classList.toggle("unborn", Boolean(this.unborn));
      });
    }

    /**
     * The devourer is born: balls from the field rush to the middle and pile
     * up in a 2×2, they blow up, and out of the blast the devourer appears.
     */
    async devourerBirth(state) {
      if (!this.unborn) return;
      const n = state.size;
      // where its hole stands (the middle, a corner, or a wider 2×3 block)
      const centre = state.cells.map((c, i) => (c && c.type === "hole" ? i : -1)).filter((i) => i >= 0);
      const rows = centre.map((i) => Math.floor(i / n));
      const cols = centre.map((i) => i % n);
      const r0 = Math.min(...rows);
      const c0 = Math.min(...cols);
      const mid = [(r0 + Math.max(...rows)) / 2, (c0 + Math.max(...cols)) / 2];
      const show = () => {
        this.unborn = false;
        this.dressBoss(state);
      };
      if (this.fast || !this.canvas) return show();
      // four balls rush in from the board's empty corners and pile up in the middle
      const corners = [[0, 0], [0, N - 1], [N - 1, 0], [N - 1, N - 1]];
      const temps = corners.map((from, k) => {
        const sprite = this.canvas.add(state.colors[k % state.colors.length], "normal", false);
        sprite.moveTo(from, 0);
        sprite.classList.add("spawn");
        sprite.moveTo(cellPos(centre[k]), 420, "cubic-bezier(.5,0,.8,.6)");
        return sprite;
      });
      await wait(440);
      for (const t of temps) t.classList.add("squash");
      await wait(160);
      const [x, y] = this.center([mid[0] + 1, mid[1] + 1]);
      for (const t of temps) t.remove();
      this.fx.novaBlast(x, y, this.cellSize * 1.3);
      this.fx.shockwave(x, y, "#b06bff", this.cellSize, 1.6);
      this.fx.burst(x, y, "#b06bff", this.cellSize, 2);
      this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
      this.retrigger(this.el, "punch");
      show();
      for (const i of centre) {
        const el = state.cells[i] && this.balls.get(state.cells[i].id);
        if (el) this.retrigger(el, "warp");
      }
    }

    /** The mason's block falls into its cell: down from above, a thud and dust. */
    dropWall(el, pos) {
      this.retrigger(el, "drop");
      if (this.fast) return;
      setTimeout(() => {
        const [x, y] = this.center(pos);
        this.fx.debris(x, y, "stoneCrumble", this.cellSize, 0.8);
        this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
        this.retrigger(this.el, "shake-s");
      }, 260);
    }

    /** The marked cells the boss (and its extra mason crews) will act on next, each with its countdown. */
    showBossTarget(state) {
      for (const slot of this.feedSlots) slot.classList.remove("is-doomed");
      const boss = state.boss && !state.boss.defeated && state.status === "playing" ? state.boss : null;
      const marks = boss
        ? [{ next: boss.next, countdown: boss.countdown }, ...(boss.crews || []).map((c) => ({ next: c.next, countdown: c.countdown, crew: true }))].filter((m) => m.next)
        : [];
      this.warns = this.warns || [];
      while (this.warns.length > marks.length) this.warns.pop().remove();
      marks.forEach((m, k) => {
        let warn = this.warns[k];
        if (!warn) {
          // a targeting sight: a turning ring, four corner brackets that close in as
          // the count runs down, and in the middle the cross and the count by turns
          warn = document.createElement("div");
          warn.innerHTML = '<span class="rt-ring"></span><span class="rt-c tl"></span><span class="rt-c tr"></span><span class="rt-c bl"></span><span class="rt-c br"></span><span class="rt-dot"></span><b class="rt-num"></b>';
          this.ghostLayer.appendChild(warn);
          this.warns[k] = warn;
          if (m.crew) this.retrigger(warn, "warn-new");
        }
        warn.className = `warn warn-${m.next.action}${m.crew ? " warn-crew" : ""}`;
        warn.querySelector(".rt-num").textContent = String(m.countdown);
        warn.dataset.count = Math.min(4, m.countdown);
        warn.style.fontSize = `${Math.round(this.cellSize * 0.46)}px`;
        const [r, c] = cellPos(m.next.index);
        warn.style.setProperty("--x", c);
        warn.style.setProperty("--y", r);
        if (m.next.action === "wall") {
          // the launchers whose entry this is
          state.feeds.forEach((f, i) => {
            const [er, ec] = R.entryCell(FIELD, f.side, f.line);
            if (er * FIELD + ec === m.next.index) this.feedSlots[i].classList.add("is-doomed");
          });
        }
      });
    }

    /** Animate what a shot did to the boss: bites, broken stones, its action. */
    async playBoss(events, bossColor) {
      if (!events) return;
      const cell = this.cellSize;
      const pops = [...events.holes, ...events.stones, ...(events.defeatedCells || [])];
      pops.forEach((h, k) => {
        const el = h.cell && this.balls.get(h.cell.id);
        if (!el) return;
        setTimeout(() => {
          this.retrigger(el, h.cell.type === "stone" ? "crumble" : "pop");
          const [x, y] = this.center(cellPos(h.index));
          const bits = { stone: "stoneCrumble", relic: "stoneCrumble", ore: "stoneCrumble", lock: "armorShards" }[h.cell.type];
          if (bits) this.fx.debris(x, y, bits, cell);
          this.fx.burst(x, y, h.cell.type === "stone" ? "#b8a68a" : bossColor, cell, h.cell.type === "hole" ? 1.1 : 0.8);
        }, this.fast ? 0 : k * 60);
      });
      if (events.hits) {
        for (const el of this.ballLayer.querySelectorAll(".blk-boss")) this.retrigger(el, "hurt");
      }
      if (pops.length) await wait(this.fast ? 80 : 260 + pops.length * 60);
      if (events.action?.action === "grow" && events.action.swallowed) {
        const el = this.balls.get(events.action.swallowed.id);
        if (el) {
          this.retrigger(el, "swallow");
          await wait(this.fast ? 60 : 360);
        }
      }
    }

    /** Forget every ball element (a new level starts its ball ids from 1 again). */
    reset() {
      this.clearPreview();
      for (const w of this.warns || []) w.remove();
      this.warns = [];
      for (const el of this.balls.values()) el.remove();
      this.balls = new Map();
      this.locked = new Map();
      for (const el of this.mines.values()) el.remove();
      this.mines = new Map();
      for (const m of (this.gooMarks || new Map()).values()) m.el.remove();
      this.gooMarks = new Map();
      this.aimed = null;
    }

    /** Restart a CSS animation. Only when it is already on does the page need a reflow. */
    retrigger(el, className) {
      if (el.isSprite) return el.classList.add(className); // a sprite restarts its animation itself
      if (el.classList.contains(className)) {
        el.classList.remove(className);
        void el.offsetWidth;
      }
      el.classList.add(className);
    }

    // ---------- preview ----------

    clearPreview() {
      for (const [el, cls] of this.previewMarks) el.classList.remove(cls);
      this.previewMarks = [];
      for (const g of this.ghosts) g.remove();
      this.ghosts = [];
      this.pathLayer.innerHTML = "";
    }

    mark(el, cls) {
      if (!el) return;
      el.classList.add(cls);
      this.previewMarks.push([el, cls]);
    }

    /**
     * Show what a shot will do. assist: "full" = path, landing, knocked ball
     * and clears; "light" = aimed launcher and the balls that will explode;
     * "off" = aimed launcher only.
     */
    showPreview(state, plan, assist = "full") {
      this.clearPreview();
      if (!plan) return;
      const feed = state.feeds[plan.feedIndex];
      this.mark(this.feedSlots[plan.feedIndex], "is-aimed");
      this.mark(this.balls.get(feed.queue[0].id), "is-aimed");
      // a dark room: the aimed launcher shines along its whole line
      if (state.dark) {
        const n = state.size;
        const across = feed.side === "top" || feed.side === "bottom";
        for (let k = 0; k < n; k++) {
          const i = across ? k * n + feed.line : feed.line * n + k;
          const ball = state.cells[i];
          const el = ball && this.balls.get(ball.id);
          if (el) this.mark(el, "peek");
        }
      }
      if (!plan.ok) {
        this.mark(this.feedSlots[plan.feedIndex], "is-refused");
        return;
      }
      // a mine where the ball would stop: always shown, it is a trap rule
      if (plan.mine) this.mark(this.mines.get(plan.landing), "is-armed");
      if (assist === "off") return;
      this.markBossImpact(plan);
      if (assist === "light") {
        const { clear, effect } = plan.outcome;
        for (const i of clear) {
          const b = plan.after[i];
          const el = b && this.balls.get(b.id);
          if (el && b.id !== plan.ball.id) this.mark(el, effect.includes(i) ? "will-hit" : "will-clear");
        }
        return;
      }

      this.drawTrail(feedPos(feed), cellPos(plan.landing), "trail");
      this.addGhost(plan.ball, cellPos(plan.landing), "ghost-shot");
      if (plan.push) {
        const fromBall = state.cells[plan.push.from];
        this.drawTrail(cellPos(plan.push.from), cellPos(plan.push.to), "trail trail-push");
        this.mark(this.balls.get(fromBall.id), "will-move");
        this.addGhost(fromBall, cellPos(plan.push.to), "ghost-push");
      }
      for (const i of plan.chain) {
        const b = state.cells[i];
        if (b) this.mark(this.balls.get(b.id), "in-chain");
      }

      const { clear, effect } = plan.outcome;
      for (const i of clear) {
        const b = plan.after[i];
        const el = b && this.balls.get(b.id);
        if (el) this.mark(el, effect.includes(i) ? "will-hit" : "will-clear");
        const ghost = this.ghosts.find((g) => g.dataset.id === String(b?.id));
        if (ghost) ghost.classList.add("will-clear");
      }
    }

    markBossImpact(plan) {
      const impact = plan.impact;
      if (!impact) return;
      for (const i of [...impact.holes, ...impact.stones]) {
        const b = plan.after[i];
        const el = b && this.balls.get(b.id);
        if (el) this.mark(el, "will-hit");
      }
      if (impact.hits) for (const el of this.ballLayer.querySelectorAll(".blk-boss")) this.mark(el, "will-hit");
    }

    addGhost(ball, pos, cls) {
      const g = document.createElement("div");
      g.className = `ghost ${cls} c-${ball.color}`;
      g.dataset.id = ball.id;
      g.style.setProperty("--x", pos[1]);
      g.style.setProperty("--y", pos[0]);
      this.ghostLayer.appendChild(g);
      this.ghosts.push(g);
    }

    drawTrail(from, to, cls) {
      const t = document.createElement("div");
      t.className = cls;
      const horizontal = from[0] === to[0];
      t.style.setProperty("--x", Math.min(from[1], to[1]));
      t.style.setProperty("--y", Math.min(from[0], to[0]));
      t.style.setProperty("--w", horizontal ? Math.abs(from[1] - to[1]) + 1 : 1);
      t.style.setProperty("--h", horizontal ? 1 : Math.abs(from[0] - to[0]) + 1);
      t.classList.add(horizontal ? "h" : "v");
      this.pathLayer.appendChild(t);
    }

    // ---------- shot animation ----------

    // (the ball's flight and what it breaks are the game itself, not decoration: they play
    // even with the phone's "reduce motion" on, else everything vanishes the moment we tap)
    get fast() {
      return false;
    }

    travelTime(cells) {
      return this.fast ? 60 : 110 + cells * 38;
    }

    /** A cell in px: measured once and kept (a ResizeObserver forgets it), never a layout per call. */
    get cellSize() {
      if (!this._cell || this._cellN !== N) {
        this._cell = this.inner.clientWidth / N;
        this._cellN = N;
      }
      return this._cell;
    }

    /**
     * The arena's field shaken up: the balls in `gone` burst, the rest glide
     * to their new cells (state already holds them there), then a sync.
     */
    reshuffle(state, gone, colorOf = () => "#ffffff", ms = 700) {
      for (const { index, ball } of gone) {
        const [x, y] = this.center(cellPos(index));
        this.fx.burst(x, y, colorOf(ball.color) || "#ffffff", this.cellSize, 0.9);
        const el = this.balls.get(ball.id);
        if (el) {
          el.remove();
          this.balls.delete(ball.id);
        }
      }
      state.cells.forEach((b, i) => {
        const el = b && this.balls.get(b.id);
        if (el) this.place(el, cellPos(i), ms, "cubic-bezier(.5,0,.3,1)");
      });
      return new Promise((done) => setTimeout(() => (this.sync(state), done()), ms + 40));
    }

    center(pos) {
      const size = this.cellSize;
      return [(pos[1] + 0.5) * size, (pos[0] + 0.5) * size];
    }

    /** Light trail along a straight run of grid positions. */
    trailAlong(fromPos, toPos, color, totalMs) {
      const steps = Math.max(Math.abs(fromPos[0] - toPos[0]), Math.abs(fromPos[1] - toPos[1]));
      const points = [];
      for (let k = 0; k <= steps * 2; k++) {
        const f = steps ? k / (steps * 2) : 1;
        const pos = [fromPos[0] + (toPos[0] - fromPos[0]) * f, fromPos[1] + (toPos[1] - fromPos[1]) * f];
        const [x, y] = this.center(pos);
        points.push([x, y, (totalMs / 1000) * Math.pow(f, 0.7)]);
      }
      this.fx.trail(points, color, this.cellSize);
    }

    /** A dark room: only the lit cells (and the anomalies, faintly) can be seen. */
    /** The dark room: `lit` maps a cell to how bright it is (0…1); the rest stays dark. */
    setLit(state, lit) {
      state.cells.forEach((ball, i) => {
        const el = ball && this.balls.get(ball.id);
        if (!el) return;
        el.classList.toggle("lit", lit.has(i));
        if (lit.has(i)) el.style.setProperty("--lit", String(Math.max(0.07, lit.get(i))));
      });
    }

    /**
     * Right after a shot: the launcher it left shows its next ball at once,
     * so it can fire again while the first ball is still flying.
     */
    syncFeed(state, index) {
      const feed = state.feeds[index];
      const ball = feed.queue[0];
      if (!this.balls.has(ball.id)) {
        const el = this.makeBallEl(ball);
        el.classList.add("is-feed");
        this.showRipeness(el, ball, true, state.ripen);
        this.place(el, feedPos(feed), 0);
        this.retrigger(el, "spawn");
      }
      this.setOrbColor(this.feedSlots[index].firstChild, feed.queue[1].color);
      this.feedSlots[index].classList.toggle("is-blocked", !R.canFire(state, index));
      this.feedSlots[index].classList.toggle("is-closed", Boolean(feed.closed));
    }

    lock(ids, by) {
      for (const id of ids) this.locked.set(id, (this.locked.get(id) || 0) + by);
      for (const [id, n] of this.locked) if (n <= 0) this.locked.delete(id);
    }

    /** Animate a resolved shot (result of SlidersRules.fire). Shots may overlap. */
    async playShot(state, result, colorOf) {
      const { plan, cleared } = result;
      const held = [plan.ball.id, ...(plan.push ? [plan.push.ballId] : []), ...cleared.map((c) => c.ball.id), ...(result.cracked || []).map((c) => c.ball.id)];
      this.lock(held, 1);
      try {
        await this.animateShot(state, result, colorOf);
      } finally {
        this.lock(held, -1);
      }
    }

    async animateShot(state, result, colorOf) {
      const { plan, cleared } = result;
      this.clearPreview();
      const startPos = feedPos(state.feeds[plan.feedIndex]);
      let shotEl = this.balls.get(plan.ball.id);
      if (!shotEl) {
        // a bank rainbow: it appears at the launcher, then flies like any ball
        shotEl = this.makeBallEl(plan.ball);
        this.place(shotEl, startPos, 0);
        this.retrigger(shotEl, "forge");
        void shotEl.offsetWidth;
      }
      shotEl.classList.remove("is-feed");
      const shotTime = this.travelTime(plan.path.length);
      this.place(shotEl, cellPos(plan.landing), shotTime, "cubic-bezier(.32,.02,.3,1)");
      this.trailAlong(startPos, cellPos(plan.landing), colorOf(plan.ball.color), shotTime);
      await wait(shotTime);
      if (plan.laser) {
        // the laser ball lands, then burns through the whole line with a blinding beam
        const pts = plan.path.map((i) => this.center(cellPos(i)));
        this.laserBeam(this.center(startPos), pts[pts.length - 1] || this.center(cellPos(plan.landing)), "#ff4d6d");
        this.fx.beam(pts, "#ffffff", this.cellSize * 1.3);
        this.fx.beam(pts, "#ff5a5a", this.cellSize);
        if (plan.wide) {
          // the pirate king's blast ball: Nova after Nova goes off all along its lane, a hard shake, a flash
          const cell = this.cellSize;
          const every = Math.max(1, Math.round(pts.length / 5));
          const spots = pts.filter((_, k) => k % every === 0 || k === pts.length - 1);
          spots.forEach(([x, y], k) => {
            setTimeout(() => {
              this.fx.novaBlast(x, y, cell);
              this.fx.burst(x, y, "#ffffff", cell, 2);
              this.fx.burst(x, y, k % 2 ? "#ff8a3d" : "#ffd23f", cell, 2.6);
              this.fx.shockwave(x, y, k % 2 ? "#ff5a1f" : "#ffb02e", cell, 2.4);
            }, this.fast ? 0 : k * 70);
          });
          this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
          this.retrigger(this.el, "shake-l");
          this.flashBoard?.("#ffd9a0");
        }
      }
      if (plan.tblast) {
        // the T-blast strikes: a golden beam both ways along the line it hit (the bar of the T)
        const bar = plan.cross.map((i) => this.center(cellPos(i))).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        if (bar.length > 1) {
          this.laserBeam(bar[0], bar[bar.length - 1], "#ffd23f");
          this.fx.beam(bar, "#fff3c0", this.cellSize * 1.2);
        }
        shotEl.remove();
        this.balls.delete(plan.ball.id);
      } else this.retrigger(shotEl, "squash");
      this.fx.impact(...this.center(cellPos(plan.landing)), plan.tblast ? "#ffd23f" : colorOf(plan.ball.color), this.cellSize);
      this.handlers.onLand?.(plan, Boolean(cleared.length));

      if (plan.chain.length) {
        for (let k = 0; k < plan.chain.length; k++) {
          const b = plan.after[plan.chain[k]] || state.cells[plan.chain[k]];
          const el = b && this.balls.get(b.id);
          if (el) setTimeout(() => this.retrigger(el, "jolt"), k * 34);
        }
      }

      if (plan.push) {
        await wait(this.fast ? 0 : plan.chain.length * 34);
        const pushedEl = this.balls.get(plan.push.ballId);
        const pushTime = this.travelTime(plan.push.path.length);
        this.place(pushedEl, cellPos(plan.push.to), pushTime, "cubic-bezier(.25,.6,.3,1)");
        this.trailAlong(cellPos(plan.push.from), cellPos(plan.push.to), colorOf(plan.push.ballColor || plan.ball.color), pushTime);
        await wait(pushTime);
        this.retrigger(pushedEl, "squash");
      }

      if (cleared.length || result.cracked?.length) {
        // hit-stop: a beat of stillness makes big clears land harder
        await wait(this.fast ? 0 : HIT_STOP[clearTier(cleared.length)]);
        await this.playClear(result, colorOf);
      }
    }

    async playClear(result, colorOf) {
      const { cleared, triggered } = result;
      const cell = this.cellSize;
      this.handlers.onClear?.(result);
      // the spring ball (the Dutchman's) goes off step by step: itself first, then the
      // spring leaps to the nearest core, that one blows, then the next... (all at once
      // nobody could see what happened). `later`: each cell's own moment in that row
      const LINK_STEP = this.fast ? 0 : 260;
      const later = new Map();
      const linkAt = new Map();
      for (const t of triggered) {
        if (t.type !== "chain") continue;
        (t.links || []).forEach((j, k) => {
          const at = (k + 1) * LINK_STEP;
          linkAt.set(j, at);
          for (const i of [j, ...triggered.filter((x) => x.linked && x.index === j).flatMap((x) => x.area)]) if (!later.has(i)) later.set(i, at);
        });
      }
      const after = (ms, fn) => (ms ? setTimeout(fn, ms) : fn());
      for (const t of triggered) {
        const points = t.area.map((i) => this.center(cellPos(i)));
        this.fx.beam(points, "#e9fbff", cell);
        if (t.type === "laser" && points.length > 1) this.laserBeam(points[0], points[points.length - 1], "#ff4d6d");
        if (t.type === "chain") {
          // the spring ball: its own green blast, then the spring leaps to each core it found, one by one
          const from = this.center(cellPos(t.index));
          this.fx.springBlast(from[0], from[1], cell, 1.15);
          this.fx.burst(from[0], from[1], "#c8ff3a", cell, 2.2);
          this.fx.shockwave(from[0], from[1], "#c8ff3a", cell, 1.8);
          (t.links || []).forEach((j, k) => {
            const to = this.center(cellPos(j));
            const prev = k ? this.center(cellPos(t.links[k - 1])) : from;
            // (the leap shows a moment before the core it reaches goes off)
            after(Math.max(0, (k + 1) * LINK_STEP - 110), () => this.laserBeam(prev, to, "#b6ff3a"));
          });
          this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
          this.retrigger(this.el, "shake-l");
        }
        if (t.type === "nova" && t.linked) {
          // a core the spring reached: it goes off in its turn, green like the spring
          const [x, y] = this.center(cellPos(t.index));
          after(linkAt.get(t.index) || 0, () => {
            this.fx.springBlast(x, y, cell);
            this.fx.burst(x, y, "#ffffff", cell, 1.6);
            this.fx.burst(x, y, "#9dff2e", cell, 2.2);
            this.fx.shockwave(x, y, "#c8ff3a", cell, 1.6);
            this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
            this.retrigger(this.el, "shake-m");
          });
          continue;
        }
        if (t.type === "nova") {
          // a Nova is a real blast: three rings, a white core, sparks and a hard shake
          const [x, y] = this.center(cellPos(t.index));
          this.fx.novaBlast(x, y, cell);
          this.fx.burst(x, y, "#ffffff", cell, 2.2);
          this.fx.burst(x, y, "#ffb02e", cell, 2.8);
          [["#ffffff", 1.4], ["#ffb02e", 2.2], ["#ff5a1f", 3]].forEach(([c, size], k) =>
            setTimeout(() => this.fx.shockwave(x, y, c, cell, size), this.fast ? 0 : k * 90),
          );
          this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
          this.retrigger(this.el, "shake-l");
        }
      }
      const tier = clearTier(cleared.length);
      if (tier >= 1) {
        // 4: one ring · 5: two rings · 6+: three rings and fireworks over the board
        const pts = cleared.map((c) => this.center(cellPos(c.index)));
        const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
        const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
        const color = colorOf(cleared[0].ball.color);
        for (let k = 0; k < tier; k++) {
          setTimeout(() => this.fx.shockwave(cx, cy, k % 2 ? "#ffffff" : color, cell, 0.7 + tier * 0.3 + k * 0.25), this.fast ? 0 : k * 110);
        }
        if (tier >= 3) {
          const colors = [...new Set(cleared.map((c) => colorOf(c.ball.color)))];
          this.fx.fireworks(colors.length > 1 ? colors : [colors[0], "#ffffff", "#ffd23f"], cell, this.fast ? 2 : 3 + Math.min(4, cleared.length - 6));
        }
      }
      const byGroup = cleared.filter((c) => !c.byEffect);
      const byEffect = cleared.filter((c) => c.byEffect);
      // a big chain: only the first balls (and every core) get the full pop and
      // sparks; the rest just wink out, in quicker steps. Dozens of balls
      // animating at once, each with its glow, is what heats a phone
      const FULL_POPS = 12;
      const step = cleared.length > FULL_POPS ? 14 : 28;
      const popAll = (list, delay) =>
        list.forEach((c, k) => {
          const el = this.balls.get(c.ball.id);
          if (!el) return;
          const full = k < FULL_POPS || c.ball.core;
          // (a cell the spring's leap reached: it goes with its own core, not in the general row)
          const own = later.get(c.index);
          setTimeout(() => {
            this.handlers.onPop?.(c, k);
            if (full) {
              this.retrigger(el, "pop");
              const [x, y] = this.center(cellPos(c.index));
              this.fx.burst(x, y, colorOf(c.ball.color), cell, c.ball.core ? 1 : 0.75);
            } else {
              this.retrigger(el, "wink");
              if (k % 3 === 0) {
                const [x, y] = this.center(cellPos(c.index));
                this.fx.burst(x, y, colorOf(c.ball.color), cell, 0.5);
              }
            }
          }, this.fast ? 0 : own !== undefined ? own + (c.index % 3) * 20 : delay + k * step);
        });
      popAll(byGroup, 0);
      popAll(byEffect, byGroup.length * step + 90);
      // ice beside a blast chips off in splinters
      (result.thawed || []).forEach((c, k) => {
        const el = this.balls.get(c.ball.id);
        setTimeout(() => {
          if (el) {
            el.classList.toggle("frozen", c.ball.ice > 0);
            el.classList.toggle("ice-thin", c.ball.ice === 1);
            this.retrigger(el, "crack");
          }
          const [x, y] = this.center(cellPos(c.index));
          this.fx.debris(x, y, "armorShards", cell, 0.9);
          this.fx.burst(x, y, "#bfefff", cell, 0.7);
        }, this.fast ? 0 : 120 + k * 40);
      });
      // armoured cores do not explode: their shell breaks off
      (result.cracked || []).forEach((c, k) => {
        const el = this.balls.get(c.ball.id);
        setTimeout(() => {
          if (el) {
            el.classList.remove("armored");
            el.classList.add("cracked");
            this.retrigger(el, "crack");
          }
          const [x, y] = this.center(cellPos(c.index));
          this.fx.debris(x, y, "armorShards", cell, 1.1);
          this.fx.burst(x, y, "#cfe3ff", cell, 0.6);
          this.fx.impact(x, y, "#ffffff", cell);
        }, this.fast ? 0 : k * 40);
      });
      if (!this.fast) {
        const shakes = ["shake-s", "shake-m", "shake-l", "punch"];
        this.el.classList.remove(...shakes);
        this.retrigger(this.el, shakes[tier]);
      }
      // (a spring's row of blasts is waited out: the field settles once its last core has gone)
      const last = later.size ? Math.max(...later.values()) + 260 : 0;
      await wait(this.fast ? 120 : Math.max(300 + cleared.length * step + (byEffect.length ? 90 : 0), last));
    }

    /** Tutorial: the cores glow to be noticed. */
    hintCores(on) {
      for (const el of this.balls.values()) if (el.classList.contains("core")) el.classList.toggle("hint-core", on);
    }

    /** A spare special leaves its launcher and drops onto field cell `index` (then it is hidden). */
    async dropSpare(el, index) {
      if (!el) return;
      if (el.isSprite && !this.fast) {
        this.place(el, cellPos(index), 360, "cubic-bezier(.4,0,.3,1)");
        el.classList.add("hop");
        await wait(360);
      }
      el.style.visibility = "hidden";
    }

    /** Floating score text over a field cell. */
    popup(text, index, tone = "") {
      const p = document.createElement("div");
      p.className = `popup ${tone}`;
      p.textContent = text;
      const [r, c] = cellPos(index);
      p.style.setProperty("--x", c);
      p.style.setProperty("--y", r);
      this.popupLayer.appendChild(p);
      setTimeout(() => p.remove(), 1100);
    }

    /** New cores of a wave arrive: a flash and a ring at each one. */
    warpIn(cells, colorOf) {
      cells.forEach((c, k) => {
        const el = this.balls.get(c.ball.id);
        setTimeout(() => {
          if (el) this.retrigger(el, "warp");
          const [x, y] = this.center(cellPos(c.index));
          this.fx.shockwave(x, y, colorOf(c.ball.color), this.cellSize, 0.3);
        }, this.fast ? 0 : k * 90);
      });
    }

    /** The stranger's ship hops: a puff where it was, a flash where it lands. */
    hop(from, to, ball) {
      const [x0, y0] = this.center(cellPos(from));
      this.fx.burst(x0, y0, "#c9d2e6", this.cellSize, 0.7);
      const el = this.balls.get(ball.id);
      setTimeout(() => {
        if (el) this.retrigger(el, "warp");
        const [x, y] = this.center(cellPos(to));
        this.fx.shockwave(x, y, "#ffd23f", this.cellSize, 0.6);
      }, this.fast ? 0 : 120);
    }

    /** A spare special blown up on the field after a win: a big ring and sparks at a cell. */
    /** A short bright flash over the whole board (a really big blast). */
    flashBoard(color = "#ffffff") {
      if (this.fast) return;
      const f = document.createElement("div");
      f.className = "board-flash";
      f.style.background = `radial-gradient(circle, ${color} 0%, rgba(255,255,255,0) 75%)`;
      this.el.appendChild(f);
      f.animate([{ opacity: 0 }, { opacity: 0.75, offset: 0.15 }, { opacity: 0 }], { duration: 520, easing: "ease-out" }).finished.then(() => f.remove(), () => f.remove());
    }

    blastAt(index, color, size = 1) {
      const [x, y] = this.center(cellPos(index));
      this.fx.shockwave(x, y, color, this.cellSize, 0.8 * size);
      this.fx.burst(x, y, color, this.cellSize, 1.2 * size);
      this.fx.burst(x, y, "#ffffff", this.cellSize, 0.6 * size);
    }

    /** Several cores in one shot: gold rings at each, growing with the count. */
    coreBurst(indices, count) {
      indices.forEach((i, k) => {
        setTimeout(() => {
          const [x, y] = this.center(cellPos(i));
          this.fx.shockwave(x, y, "#ffd23f", this.cellSize, 0.5 + count * 0.15);
          this.fx.burst(x, y, "#ffd23f", this.cellSize, 0.9);
        }, this.fast ? 0 : 60 + k * 70);
      });
      if (count >= 4) this.fx.fireworks(["#ffd23f", "#ffffff", "#ff2ed6"], this.cellSize, this.fast ? 2 : 6);
    }

    /**
     * A coin or gem flies from a field cell to a HUD element, then calls
     * `done`. Drawn as a DOM token so it can leave the board.
     */
    fly(kind, index, target, delay, done) {
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const from = this.cellRect(index);
      const to = target.getBoundingClientRect();
      const token = document.createElement("div");
      token.className = `fly-token ${kind}`;
      token.innerHTML = `<svg aria-hidden="true"><use href="${kind === "special" ? "#g-rainbow" : `#i-${kind}`}"/></svg>`;
      const size = Math.max(18, Math.min(30, this.cellSize * 0.5));
      token.style.width = token.style.height = `${size}px`;
      const x0 = from.left + from.width / 2 - size / 2;
      const y0 = from.top + from.height / 2 - size / 2;
      const x1 = to.left + 4;
      const y1 = to.top + to.height / 2 - size / 2;
      token.style.left = `${x0}px`;
      token.style.top = `${y0}px`;
      document.body.appendChild(token);
      if (this.fast || reduce || !token.animate) {
        token.remove();
        setTimeout(done, this.fast ? 0 : delay);
        return;
      }
      const dx = x1 - x0;
      const dy = y1 - y0;
      const spread = (Math.random() - 0.5) * 60;
      const anim = token.animate(
        [
          { transform: "translate(0,0) scale(0.4)", opacity: 0 },
          { transform: `translate(${spread}px, -36px) scale(1.15)`, opacity: 1, offset: 0.25 },
          { transform: `translate(${dx * 0.55 + spread}px, ${dy * 0.35 - 30}px) scale(1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.6)`, opacity: 0.9 },
        ],
        { duration: 760, delay, easing: "cubic-bezier(.45,0,.3,1)", fill: "both" },
      );
      anim.onfinish = () => {
        token.remove();
        done();
      };
    }

    /** Screen rectangle of a field cell. */
    cellRect(index) {
      const [r, c] = cellPos(index);
      const box = this.inner.getBoundingClientRect();
      const size = box.width / N;
      return { left: box.left + c * size, top: box.top + r * size, width: size, height: size };
    }

    /** A laser: a thick beam of light from the launcher through the line, and a white flash over everything. */
    laserBeam([x0, y0], [x1, y1], color) {
      // the drawn beam when its picture is in; the CSS beam otherwise
      if (this.fx.laser(x0, y0, x1, y1, this.cellSize * 2)) {
        // a super shot: a fat beam with a hot core, sparks all along the line,
        // a blast where it ends and the whole board kicked
        const cell = this.cellSize;
        this.fx.laser(x0, y0, x1, y1, cell);
        const len = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(2, Math.round(len / cell));
        for (let k = 0; k <= steps; k++) {
          const x = x0 + ((x1 - x0) * k) / steps;
          const y = y0 + ((y1 - y0) * k) / steps;
          this.fx.impact(x, y, k % 2 ? "#ffffff" : color, cell);
        }
        this.fx.shockwave(x1, y1, color, cell, 0.9);
        this.fx.burst(x1, y1, "#ffffff", cell, 1.2);
        if (!this.fast) {
          this.el.classList.remove("shake-s", "shake-m", "shake-l", "punch");
          this.retrigger(this.el, "shake-l");
          const flash = document.createElement("div");
          flash.className = "laser-flash";
          document.body.appendChild(flash);
          setTimeout(() => flash.remove(), 400);
        }
        return;
      }
      const len = Math.hypot(x1 - x0, y1 - y0) + this.cellSize;
      const beam = document.createElement("div");
      beam.className = "laser-beam";
      beam.style.left = `${x0}px`;
      beam.style.top = `${y0}px`;
      beam.style.width = `${len}px`;
      beam.style.setProperty("--thick", `${Math.round(this.cellSize * 0.6)}px`);
      beam.style.setProperty("--laser", color);
      beam.style.transform = `rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)`;
      this.popupLayer.appendChild(beam);
      setTimeout(() => beam.remove(), 700);
      if (this.fast) return;
      const flash = document.createElement("div");
      flash.className = "laser-flash";
      document.body.appendChild(flash);
      setTimeout(() => flash.remove(), 400);
    }

    /** The field is completely empty: a band of light sweeps across it. */
    sweep() {
      const band = document.createElement("div");
      band.className = "sweep";
      this.popupLayer.appendChild(band);
      setTimeout(() => band.remove(), 1000);
      return wait(this.fast ? 0 : 650);
    }

    /** Big arcade text over the board (SUPER!, COMBO x3 ...). */
    callout(text, tone = "", delay = 0) {
      const el = document.createElement("div");
      el.className = `callout ${tone}`;
      el.textContent = text;
      el.style.animationDelay = `${delay}ms`;
      this.popupLayer.appendChild(el);
      // a long word must still fit the screen: shrink it until it does
      const room = Math.min(this.popupLayer.clientWidth || innerWidth, innerWidth) * 0.92;
      const wide = el.scrollWidth;
      if (wide > room) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * room) / wide}px`;
      // gone when its own animation ends (the CSS says how long each kind stays)
      const ms = parseFloat(getComputedStyle(el).animationDuration) * 1000 || 1800;
      setTimeout(() => el.remove(), ms + delay + 100);
    }

    celebrate(colors) {
      this.fx.fireworks(colors, this.cellSize, this.fast ? 3 : 5);
    }

    /** A special just landed in a launcher: make it impossible to miss. */
    charge(ballId, feedIndex, feed) {
      const el = this.balls.get(ballId);
      if (el) this.retrigger(el, "forge");
      this.retrigger(this.feedSlots[feedIndex], "charged");
      const [x, y] = this.center(feedPos(feed));
      this.fx.shockwave(x, y, "#ffffff", this.cellSize, 0.35);
    }

    refuse(feedIndex) {
      this.retrigger(this.feedSlots[feedIndex], "refuse");
    }

    // ---------- input ----------

    /** Hit-test through the real layout, so it works on the tilted board. */
    feedFromEvent(event) {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const slot = hit?.closest?.(".slot");
      if (!slot || !this.el.contains(slot) || slot.dataset.feed === undefined) return null;
      return Number(slot.dataset.feed);
    }

    setAim(feedIndex, source) {
      if (feedIndex === this.aimed) return;
      this.aimed = feedIndex;
      this.handlers.onAim(feedIndex, source);
    }

    bindInput() {
      const el = this.el;
      el.addEventListener("pointerdown", (event) => {
        if (event.button > 0) return;
        const feed = this.feedFromEvent(event);
        this.pressed = true;
        this.downAt = [event.clientX, event.clientY];
        el.setPointerCapture?.(event.pointerId);
        this.setAim(feed, event.pointerType);
        if (feed === null) this.handlers.onMissTap?.();
      });
      el.addEventListener("pointermove", (event) => {
        if (!this.pressed && event.pointerType !== "mouse") return;
        this.setAim(this.feedFromEvent(event), event.pointerType);
      });
      el.addEventListener("pointerup", (event) => {
        if (!this.pressed) return;
        this.pressed = false;
        let feed = this.feedFromEvent(event);
        // a tap stays a tap even if the layout shifted under the finger (a new
        // message can move the board a little while the finger is down)
        const moved = this.downAt ? Math.hypot(event.clientX - this.downAt[0], event.clientY - this.downAt[1]) : Infinity;
        if (feed === null && this.aimed !== null && moved < 12) feed = this.aimed;
        if (feed !== null && feed === this.aimed) this.handlers.onFire(feed);
        if (event.pointerType !== "mouse") this.setAim(null, event.pointerType);
      });
      el.addEventListener("pointercancel", () => {
        this.pressed = false;
        this.setAim(null, "touch");
      });
      el.addEventListener("pointerleave", (event) => {
        if (!this.pressed && event.pointerType === "mouse") this.setAim(null, "mouse");
      });
    }
  }

  root.SlidersBoardView = { BoardView, feedPos, cellPos, wait };
})(window);
