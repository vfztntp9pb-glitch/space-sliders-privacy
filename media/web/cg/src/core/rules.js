/*
 * Space Sliders — core rules.
 *
 * Pure game logic: no DOM, no timers. The same file runs in the browser
 * (exposed as window.SlidersRules) and in Node (module.exports) for tests
 * and the balancing bot.
 *
 * The field is n x n (n grows with the level). Cells are addressed by
 * index = row * n + col. A launcher ("feed") sits outside each line on each
 * side and fires its current ball straight in. The ball slides until the
 * next cell is blocked and stops there. Same-colour balls touching
 * horizontally or vertically form a group; 3+ explode.
 *
 * Rewards are loaded into launchers (the one that fired first):
 *   4  balls in one shot → 1 rainbow ball (matches every colour)
 *   5  balls             → 2 rainbows
 *   6+ balls             → a nova (explodes where it lands, 3x3) + 1 rainbow
 * Streaks: from the 3rd clearing shot in a row, every further clear turns a
 * random launcher ball into a rainbow (at most STREAK_RAINBOW_CAP waiting).
 *
 * Several cores in one shot (2, 3, 4+) give extra time, coins and gems.
 * Coins and gems are counted per level (state.coins / state.gems); the
 * controller moves them into the player's wallet.
 *
 * Stock (the ship's hold): rainbows, novas and lasers carried between levels
 * (state.stock). armBank(state, type) puts one in the player's hand; the next
 * shot turns that launcher's ball into it and fires it (the launcher's next
 * ball moves forward). Specials left on the field or waiting in launchers
 * when a level is won are collected (state.stockGain).
 *
 * Laser (from the stock only): flies through its whole line and destroys
 * every ball on it; only metal, boss cells and holes stop it. It can be fired
 * into an entry that a ball blocks.
 *
 * Mining runs (level def `mining`): no cores, the field is studded with ore
 * rocks that break when a ball explodes next to them and pay coins (rich ore
 * may hold a gem); broken ore is not replaced, the run ends when time is up
 * or every rock is dug (endReason "dug").
 *
 * Armoured cores (`armor` > 0): each explosion that would destroy one only
 * cracks it (armor − 1); the last hit destroys it.
 *
 * Points: balls × 10 × streak (×1 … ×5, the clearing shots in a row) ×
 * cores (×2 for one core in the shot, ×3 for two, ×4 for three …).
 * Karma (level def `overflow: 1.2`): the bar fills past full up to 120%, and
 * every shot fired while it is above 100% earns double points and coins.
 *
 * Trap rooms (the villain's trap; level def `trap`): the bar does not refill,
 * and each sector adds a twist —
 *   mines      marked empty cells: a ball that stops on one is lost and the
 *              bar loses TIME.mine seconds; the mine moves elsewhere.
 *              `mineDrift: n` — every n shots each mine creeps one cell.
 * The ambush (level def `escalate`, `debris`): every wave drains faster and
 * brings one more core, and junk is thrown onto the field every few shots.
 *
 *   time bomb  a ticking blocker with a fuse (shots). An explosion next to it
 *              defuses it (bonus points); if the fuse runs out it goes off and
 *              the bar loses TIME.bomb seconds. A new one follows.
 *
 * Two modes:
 *   puzzle — a fixed number of shots
 *   timed  — a draining time bar; clears refill it (more for bigger groups
 *            and streaks). Destroy every core star before time runs out.
 *
 * Bosses (timed mode, every 10th level; level def `boss`):
 *   devourer — a black hole (2x2 at the centre). Every few shots it swallows
 *              one more cell (the next one is marked in advance). Every ball
 *              that explodes next to it bites one hole cell away. Clear the
 *              hole completely to win; if it grows to its maximum, you lose.
 *   builder  — a tower (2x2) with hit points. Every few shots it walls one
 *              launcher's entry with a stone (marked in advance). Balls that
 *              explode next to the tower damage it; explosions next to a
 *              stone break the stone. As it weakens (hit points at or below
 *              each value of `crews`) another crew of masons joins, each
 *              with its own mark and countdown.
 *   twin     — a hole that also builds walls (alternating actions).
 *
 * Impulse (optional, off by default: level def `impulse: true`): a shot
 * stopped by a ball sends its momentum through the straight chain and the
 * last ball is knocked forward. Kept as a switch for later level elements.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SlidersRules = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MIN_GROUP = 3;
  const PALETTE = ["ember", "azure", "sol", "nebula", "aurora"];
  const RAINBOW = "rainbow";
  /** Light: what Stars' white ball leaves behind (a colour no ball has; only a rainbow joins it). */
  const LIT = "lit";
  /** Direction a ball travels when fired from each side: [dRow, dCol]. */
  const STEP = { top: [1, 0], bottom: [-1, 0], left: [0, 1], right: [0, -1] };
  /** Feeds keep this many balls ready (current + visible next + one spare). */
  const FEED_READY = 3;

  const SCORE = {
    ball: 10, // per ball in a matched group
    effect: 6, // per ball destroyed by a blast
    impulseBonus: 0.5, // +50% for a group completed by a knocked ball
    streakMax: 5, // the streak multiplies points: ×1 … ×5
    defuse: 150, // a time bomb defused (× streak)
    shotLeft: 25, // puzzle: bonus per unused shot on a win
    secondLeft: 10, // timed: bonus per remaining second on a win
    perfect: 150, // bonus for leaving the field completely empty
    bossHit: 25, // per hole cell bitten away / tower hit
    crack: 15, // per armour layer cracked
  };

  /** Seconds added to the time bar, by group size; streaks multiply it. */
  const TIME = {
    group(size) {
      if (size >= 6) return 8 + (size - 6);
      if (size === 5) return 6;
      if (size === 4) return 4.5;
      return 3;
    },
    effect: 0.4, // per ball destroyed by a blast
    comboStep: 0.5, // ×1.5 on the 2nd clear in a row, ×2 on the 3rd ...
    comboMax: 3,
    bossHit: 1.5, // per hole cell bitten away / tower hit
    wave: 15, // when a new wave arrives …
    waveCore: 1.5, // … plus this per new core
    gold: 2, // with karma: while the bar is above full, points and coins count this many times
    mine: 10, // trap: a ball stopped on a mine
    bomb: 15, // trap: a time bomb went off
    /** Extra seconds for destroying several cores with one shot. */
    multiCore(n) {
      return n >= 4 ? 10 : n === 3 ? 6 : n === 2 ? 3 : 0;
    },
  };

  /** Coins and gems (27.10: about half of before: money came far too easily). */
  const LOOT = {
    core: 1, // per core destroyed
    streak: 1, // per clearing shot from a ×3 streak on
    multiCore(n) {
      // (a diamond only for five cores at once: they piled up too fast)
      return n >= 5 ? { coins: 12, gems: 1 } : n === 4 ? { coins: 10, gems: 0 } : n === 3 ? { coins: 5, gems: 0 } : n === 2 ? { coins: 2, gems: 0 } : { coins: 0, gems: 0 };
    },
    win: 6,
    perfect: { coins: 8, gems: 1 },
    boss: { coins: 20, gems: 1 },
  };

  /** The share of the field's ordinary balls a fire ball sets alight. */
  const FIRE_SHARE = 0.7; // 70% of the coloured balls turn red

  /** Most rainbows a streak may leave waiting in launchers at once. */
  const STREAK_RAINBOW_CAP = 3;
  /** Streak length from which every clear forges a rainbow. */
  const STREAK_FROM = 3;

  /** Point multipliers of a clearing shot: the streak and the cores it destroyed. */
  function multipliers(combo, cores) {
    return { streak: Math.max(1, Math.min(SCORE.streakMax, combo)), cores: cores > 0 ? 1 + cores : 1 };
  }

  /** Main reward for the biggest group of a shot (loaded where it was fired). */
  function rewardFor(size) {
    return size >= 4 ? RAINBOW : null;
  }

  /**
   * Everything a group of `size` earns, in loading order: 4+ balls a rainbow;
   * 5+ (or 4 in one straight line, `straight`) also a laser on a ship that
   * carries lasers (`laser`), a second rainbow on one that does not. Novas
   * come from two cores in one shot (see fire), never from a group.
   */
  function rewardsFor(size, { laser = false, straight = false, tblast = false, white = false, black = false, blast = false, chain = false } = {}) {
    if (size < 4) return [];
    // the black ship: black balls in place of rainbows and Novas
    if (black) return size >= 5 || straight ? ["black", "black"] : ["black"];
    // Stars: its big groups forge a white ball (light)
    if (white && (size >= 5 || straight)) return [RAINBOW, "white"];
    // the pirate king's ship: its big groups forge a blast ball
    if (blast && (size >= 5 || straight)) return [RAINBOW, "blast"];
    // the Flying Dutchman: its big groups forge a chain ball
    if (chain && (size >= 5 || straight)) return [RAINBOW, "chain"];
    if (laser && (size >= 5 || straight)) return [RAINBOW, "laser"];
    // Maximus (Rex's ship): its big groups forge his T-blast
    if (tblast && (size >= 5 || straight)) return [RAINBOW, "tblast"];
    return size >= 5 ? [RAINBOW, RAINBOW] : [RAINBOW];
  }

  /** The longest run of cells in one row or column. */
  function straightRun(cells, n) {
    const lines = {};
    for (const i of cells) {
      (lines[`r${Math.floor(i / n)}`] ||= []).push(i % n);
      (lines[`c${i % n}`] ||= []).push(Math.floor(i / n));
    }
    let best = 0;
    for (const a of Object.values(lines)) {
      a.sort((x, y) => x - y);
      let run = 1;
      best = Math.max(best, 1);
      for (let k = 1; k < a.length; k++) {
        run = a[k] === a[k - 1] + 1 ? run + 1 : 1;
        best = Math.max(best, run);
      }
    }
    return best;
  }

  /** Add seconds to the bar without ever lowering it; it fills up to timeMax × overflow. */
  function addTime(state, seconds, cap = state.timeMax * state.overflow) {
    const before = state.time;
    state.time = Math.max(state.time, Math.min(cap, state.time + seconds));
    return state.time - before;
  }

  // ---------- geometry (n = field size) ----------

  const sizeOf = (cells) => Math.round(Math.sqrt(cells.length));
  const inBounds = (n, r, c) => r >= 0 && r < n && c >= 0 && c < n;

  function neighbors(n, i) {
    const r = Math.floor(i / n);
    const c = i % n;
    const out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  /** Launchers in clockwise ring order, so keyboard aiming is just index ± 1. */
  function buildFeeds(n) {
    const feeds = [];
    for (let i = 0; i < n; i++) feeds.push({ side: "top", line: i });
    for (let i = 0; i < n; i++) feeds.push({ side: "right", line: i });
    for (let i = n - 1; i >= 0; i--) feeds.push({ side: "bottom", line: i });
    for (let i = n - 1; i >= 0; i--) feeds.push({ side: "left", line: i });
    return feeds.map((f) => ({ ...f, queue: [] }));
  }

  function entryCell(n, side, line) {
    if (side === "top") return [0, line];
    if (side === "bottom") return [n - 1, line];
    if (side === "left") return [line, 0];
    return [line, n - 1];
  }

  // ---------- random ----------

  /**
   * mulberry32 step. The RNG state lives on a plain object (the game state or
   * a feed) so states can be cloned. Every feed has its own stream, so its
   * colours never depend on which other feeds were used.
   */
  function nextRandom(holder) {
    holder.rngState = (holder.rngState + 0x6d2b79f5) >>> 0;
    let t = holder.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function makeBall(state, color, type = "normal", core = false) {
    return { id: state.nextId++, color, type, core };
  }

  /**
   * Colours that still have cores (boss levels: colours on the field). The
   * launchers bring these a little more often than the others.
   */
  function liveColors(state) {
    const present = new Set();
    // boss levels have no cores: follow the colours of the balls on the field
    for (const cell of state.cells) {
      if (cell && (state.boss ? !isBlocker(cell) && cell.type === "normal" : cell.core)) present.add(cell.color);
    }
    // the runner changes colour as he hops: every colour stays useful
    if (state.runner) return state.colors;
    const live = state.colors.filter((c) => present.has(c));
    return live.length ? live : state.colors;
  }

  /**
   * The launchers bring every colour of the level, at random, and a ball once
   * in a launcher never changes. Two rules keep it fair: no colour comes more
   * than FEED_STREAK times in a row from one launcher, and colours that still
   * have cores weigh a little more (FEED_NEED), so a level stays winnable
   * without the launchers solving it.
   */
  const FEED_STREAK = 2;
  const FEED_NEED = 1.5;
  function feedColor(state, feed) {
    const colors = state.colors;
    if (state.fixedQueues) return colors[Math.floor(nextRandom(feed) * colors.length)];
    const live = new Set(liveColors(state));
    const tail = feed.queue.slice(-FEED_STREAK).map((b) => b.color);
    const streak = tail.length === FEED_STREAK && tail.every((c) => c === tail[0]) ? tail[0] : null;
    const weights = colors.map((c) => (c === streak ? 0 : live.has(c) ? FEED_NEED : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = nextRandom(feed) * total;
    for (let k = 0; k < colors.length; k++) {
      roll -= weights[k];
      if (roll < 0) return colors[k];
    }
    return colors[colors.length - 1];
  }

  function topUpFeed(state, feed) {
    while (feed.queue.length < FEED_READY) feed.queue.push(makeBall(state, feedColor(state, feed), state.feedType || "normal"));
  }

  // ---------- groups ----------

  const isRainbow = (ball) => Boolean(ball) && ball.type === RAINBOW;
  /** Non-ball cells: they stop shots but never match or count as balls. */
  const BLOCKERS = new Set(["hole", "stone", "boss", "metal", "bomb", "ore", "lock", "relic", "anomaly", "prize", "goo", "crystal", "diamond", "ink", "altar"]);
  /** Blockers an explosion next to them breaks (a relic stone only after `hp` blasts). */
  const BREAKABLE = new Set(["stone", "bomb", "ore", "lock", "relic", "anomaly", "crystal"]);
  /** Blockers that even a laser cannot pass. */
  // (a laser burns straight through the black putty: see resolveGoo)
  const SOLID = new Set(["metal", "boss", "hole", "anomaly", "prize", "altar"]);
  const isBlocker = (cell) => Boolean(cell) && BLOCKERS.has(cell.type);
  // a frozen ball (`ice` > 0) matches nothing until its ice is chipped off
  const matches = (ball, color) =>
    Boolean(ball) && !isBlocker(ball) && !ball.ice && (ball.color === color || ball.type === RAINBOW);


  /** Cells of `color` (rainbows count as any colour) connected to cell i. */
  function groupOfColor(cells, i, color) {
    const n = sizeOf(cells);
    const seen = new Set([i]);
    const stack = [i];
    while (stack.length) {
      const cur = stack.pop();
      for (const nb of neighbors(n, cur)) {
        if (!seen.has(nb) && matches(cells[nb], color)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    return [...seen];
  }

  /**
   * Group containing cell i, with its colour. A rainbow takes whichever
   * neighbouring colour gives the biggest group.
   */
  function findGroup(cells, i) {
    const start = cells[i];
    // (light, a Stars white ball's glow, never goes off by itself: only a rainbow touching it sets it off)
    if (!start || isBlocker(start) || start.ice || start.type === "lit") return { cells: [], color: null };
    // (a Nova or a chain ball is no colour: it never makes a group, it only goes off)
    if (start.type === "nova" || start.type === "chain") return { cells: [], color: null };
    if (!isRainbow(start)) return { cells: groupOfColor(cells, i, start.color), color: start.color };
    const n = sizeOf(cells);
    // rainbows touching this one, and every colour touching any of them
    const reach = groupOfColor(cells, i, "\u0000");
    let best = { cells: reach, color: RAINBOW };
    const tried = new Set();
    const complete = []; // every colour the rainbow completes to 3+
    for (const r of reach) {
      for (const nb of neighbors(n, r)) {
        const ball = cells[nb];
        if (!ball || isRainbow(ball) || isBlocker(ball) || tried.has(ball.color)) continue;
        tried.add(ball.color);
        const g = groupOfColor(cells, i, ball.color);
        if (g.length >= MIN_GROUP) complete.push(g);
        if (g.length > best.cells.length) best = { cells: g, color: ball.color };
      }
    }
    // a rainbow serves every colour around it at once
    if (complete.length > 1) {
      const all = new Set();
      complete.forEach((g) => g.forEach((k) => all.add(k)));
      return { cells: [...all], color: RAINBOW, colors: complete.length };
    }
    return best;
  }

  /** Just the cells of the group at i. */
  function collectGroup(cells, i) {
    return findGroup(cells, i).cells;
  }

  /** What light can take: balls, cores (they stay cores), putty, anomalies, the devourer's holes. */
  const LIGHTABLE = new Set(["normal", "white", "goo", "anomaly", "hole"]);
  /** Stars' white ball: the 3×3 round `at` turns to light. Returns the cells lit. */
  const FREEZE_MOVES = 3;
  let freezeOnly = false;
  function paintLight(cells, at, { freeze = false } = {}) {
    freezeOnly = freeze;
    const n = sizeOf(cells);
    const r = Math.floor(at / n);
    const c = at % n;
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!inBounds(n, r + dr, c + dc)) continue;
        const i = (r + dr) * n + (c + dc);
        const cell = cells[i];
        if (!cell || !LIGHTABLE.has(cell.type) || cell.ice) continue;
        const litCell = { id: cell.id ?? 900000 + i, type: "lit", color: LIT, core: Boolean(cell.core) };
        // (the monster's putty is only frozen by it: a rainbow within FREEZE_MOVES shatters it, else it thaws)
        if (cell.type === "goo" && freezeOnly) litCell.thaw = FREEZE_MOVES;
        if (cell.armor > 0) litCell.armor = cell.armor;
        cells[i] = litCell;
        out.push(i);
      }
    }
    return out;
  }

  /**
   * The black ship's black ball: where it stops, every ball in the 3×3 round
   * it turns to black putty, the enemy's own kind, and it grows fast from
   * there (every move, two cells at a time). Useless, even dangerous, in any
   * room but the dark ones: there the putty eats the black anomalies in the
   * dark, and when they are gone the room is won.
   */
  const BLACK_EVERY = 1;
  const BLACK_TAKES = 4;
  function paintBlack(cells, at, state) {
    const n = sizeOf(cells);
    const r = Math.floor(at / n);
    const c = at % n;
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!inBounds(n, r + dr, c + dc)) continue;
        const i = (r + dr) * n + (c + dc);
        const cell = cells[i];
        // only where a ball is (the black ball itself too): never walls, stones or bosses
        if (!cell || (i !== at && (isBlocker(cell) || cell.ice))) continue;
        cells[i] = makeGoo(state);
        out.push(i);
      }
    }
    return out;
  }

  /** How many cores the chain ball's lightning leaps to. */
  const CHAIN_LINKS = 5;
  /** Cells hit by a nova's blast (3x3, excluding the ball itself). */
  function blastArea(cells, i, type) {
    const n = sizeOf(cells);
    const r = Math.floor(i / n);
    const c = i % n;
    const out = [];
    if (type === "nova" || type === "chain") {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if ((dr || dc) && inBounds(n, r + dr, c + dc)) out.push((r + dr) * n + (c + dc));
        }
      }
    }
    return out;
  }

  /**
   * Given a board after the moves, find what clears.
   * movedCells: [{ index, source: "shot" | "push" }]
   */
  function resolveBoard(cells, movedCells) {
    const groups = [];
    const inGroup = new Set();
    for (const moved of movedCells) {
      if (inGroup.has(moved.index) || !cells[moved.index]) continue;
      const g = findGroup(cells, moved.index);
      if (g.cells.length < MIN_GROUP) continue;
      g.cells.forEach((m) => inGroup.add(m));
      groups.push({ cells: g.cells, color: g.color, colors: g.colors || 1, origin: moved.index, source: moved.source });
    }

    // A fired nova explodes where it lands, group or not. Novas caught in a
    // clear or blast explode too, so they can chain.
    const detonate = movedCells
      .filter((m) => m.source === "shot" && cells[m.index] && (cells[m.index].type === "nova" || cells[m.index].type === "chain"))
      .map((m) => m.index);
    // a fused Nova (a designed puzzle's) goes off when a group clears right beside it
    const n0 = sizeOf(cells);
    for (const i of inGroup) for (const j of neighbors(n0, i)) if (cells[j] && cells[j].fuse && cells[j].type === "nova" && !detonate.includes(j)) detonate.push(j);
    const clear = new Set([...inGroup, ...detonate]);
    const effect = new Set();
    const triggered = [];
    const queue = [...inGroup, ...detonate];
    const fired = new Set();
    while (queue.length) {
      const i = queue.shift();
      const ball = cells[i];
      if (!ball || (ball.type !== "nova" && ball.type !== "chain") || fired.has(i)) continue;
      fired.add(i);
      const area = blastArea(cells, i, ball.type);
      // the Dutchman's chain ball: lightning leaps on to the CHAIN_LINKS nearest cores, and each goes off like a nova
      let links = null;
      if (ball.type === "chain") {
        const n = sizeOf(cells);
        const r0 = Math.floor(i / n);
        const c0 = i % n;
        links = cells
          .map((c, j) => (c && c.core && !isBlocker(c) && j !== i && !clear.has(j) ? j : -1))
          .filter((j) => j >= 0)
          .sort((a, b) => Math.hypot(Math.floor(a / n) - r0, (a % n) - c0) - Math.hypot(Math.floor(b / n) - r0, (b % n) - c0))
          .slice(0, CHAIN_LINKS);
      }
      triggered.push({ index: i, type: ball.type, area, ...(links ? { links } : {}) });
      for (const j of links || []) {
        const zone = blastArea(cells, j, "nova");
        triggered.push({ index: j, type: "nova", area: zone, linked: true });
        for (const t of [j, ...zone]) {
          if (cells[t] && !isBlocker(cells[t]) && !clear.has(t)) {
            clear.add(t);
            effect.add(t);
            queue.push(t);
          }
        }
      }
      for (const t of area) {
        if (cells[t] && !isBlocker(cells[t]) && !clear.has(t)) {
          clear.add(t);
          effect.add(t);
          queue.push(t);
        }
      }
    }
    return { groups, clear: [...clear], effect: [...effect], triggered };
  }

  // ---------- state ----------

  /**
   * Build a level.
   * def: { seed, size = 8, colors, balls, mode = "puzzle",
   *        shots (puzzle), timeMax / time / drain (timed), score?, impulse? }
   * The starting field never contains a ready-made group of 3+.
   */
  function createState(def) {
    const n = def.size || 8;
    const mode = def.mode || "puzzle";
    const timeMax = def.timeMax || 60;
    const state = {
      size: n,
      mode,
      rngState: def.seed >>> 0,
      nextId: 1,
      colors: PALETTE.slice(0, def.colors),
      cells: new Array(n * n).fill(null),
      feeds: buildFeeds(n),
      impulse: Boolean(def.impulse),
      shotsTotal: mode === "puzzle" ? def.shots : null,
      shotsLeft: mode === "puzzle" ? def.shots : null,
      // (a designed puzzle: won only when no ball at all is left on the field, not just the cores)
      clearAll: Boolean(def.clearAll),
      shotsUsed: 0,
      timeMax: mode === "timed" ? timeMax : null,
      time: mode === "timed" ? (def.time ?? timeMax) : null,
      drain: mode === "timed" ? def.drain || 1 : null,
      gain: def.gain || 1, // timed: share of the time a clear gives back
      rainbowMoves: def.rainbowMoves || 0, // moves a rainbow shot gives (the dark room)
      score: def.score || 0,
      combo: 0,
      bestCombo: 0,
      coreTotal: 0,
      status: "playing", // playing | won | lost
      endReason: null, // shots | blocked | time
      winBonus: 0,
      perfect: false,
      boss: null,
      wave: 1,
      waves: def.waves || 1,
      waveBalls: def.balls,
      rewards: def.rewards !== false,
      ripen: def.ripen || null,
      fixedQueues: Boolean(def.queues),
      dark: Boolean(def.dark),
      monster: Boolean(def.monster), // the monster's eye room (a light ball freezes its putty)
      heroTentacle: def.heroTentacle || 0,
      finale: Boolean(def.finale), // the last boss (game.js finale*) // the last sector's tentacles: a friend comes to help (game.js heroRescue)
      tentacle: Boolean(def.tentacle), // a monster's tentacle room (likewise) // a dark room: only blasts light the field (the view shows it)
      coins: 0, // earned this level
      gems: 0,
      // the ship's hold: specials carried in (puzzles have none)
      stock: def.rewards === false ? { rainbow: 0, nova: 0, laser: 0, fire: 0, white: 0 } : { rainbow: 0, nova: 0, laser: 0, fire: 0, white: 0, ...(def.stock || {}) },
      armed: null, // a special from the hold in hand: the next shot fires it
      stockGain: { rainbow: 0, nova: 0, laser: 0, fire: 0, white: 0 }, // specials collected when the level is won
      mining: def.mining || null, // { ore, rich, coin, gemChance, specialChance, kinds } for a mining run
      mined: { rainbow: 0, nova: 0, laser: 0, fire: 0, white: 0 }, // specials charged by rich veins this run
      capsule: def.capsule || null, // time capsule (% of the bar) that fires once when time runs out
      capsuleFired: null, // set to the % when the capsule has just saved the level
      scoreGoal: def.scoreGoal || null, // trap rooms: reaching this score wins
      refill: def.refill !== false, // false: clears never add time (traps)
      mines: [], // trap: cells that must not be stopped on
      mineDrift: def.mineDrift || 0,
      mineTimer: def.mineDrift || 0,
      bombCfg: def.bomb || null, // trap: { fuse, every }
      bombWait: 1, // shots until the next bomb appears
      // karma (the stranger's lesson): the bar may fill to 120% and above 100% everything counts double
      overflow: def.overflow || 1,
      escalate: def.escalate || 0, // drain added with every new wave (the ambush)
      debris: def.debris || null, // { every, count }: junk thrown onto the field
      debrisTimer: def.debris ? def.debris.every : 0,
      locks: def.locks || 0, // treasure chest room: locks to break (the room is won when none are left)
      lockWaves: def.lockWaves || 1, // …in this many waves: when a wave of locks is broken, the next appears
      lockWave: 1,
      oreRefill: Boolean(def.oreRefill), // a chest room whose dug rocks come back (the first, a gift)
      free: Boolean(def.free), // a room with no limit at all (the first chest)
      arena: Boolean(def.arena), // the arena (sector 5): two players take turns; the game counts the clock and the points
      relics: def.relics ? def.relics.count : 0, // the wreck: relic stones to break (won when none are left)
      anomalies: def.anomalies ? def.anomalies.count : 0, // a black anomaly room: won when none are left
      feedType: def.feedType || "normal", // the wreck: every launcher holds novas
      sands: def.sands || 0, // Laika smiltis (artifact): each new wave adds this share of the bar
      // a room counted in moves: each new wave (of cores or locks) brings these
      // moves, and the Laika smiltis a few more (its level)
      waveMoves: def.waveMoves || 0,
      sandsMoves: def.sandsMoves || 0,
      // the ship's hold size: a special won while there is room flies into the hold, not a launcher
      holdCap: def.holdCap || null,
      // the Nova is a discovery: until it is found, a big group gives rainbows instead
      novaOn: def.nova !== false,
      laserOn: Boolean(def.laser), // the ship carries lasers: big or straight groups forge one
      tblastOn: Boolean(def.tblast), // Maximus: big or straight groups forge a T-blast
      whiteOn: Boolean(def.white), // Stars: two cores in one shot forge a white ball (light)
      blackOn: Boolean(def.black), // the black ship: big groups forge black balls
      blastOn: Boolean(def.blast), // the pirate king's ship: big or straight groups forge a blast ball
      chainOn: Boolean(def.chain), // the Flying Dutchman: big or straight groups forge a chain ball
      gooMustDie: Boolean(def.goo) && def.gooMayLive !== true, // (every room, every shaft) a room with black putty is won only once the putty is gone too // (sector 7 on) the putty must all be gone too before the room is won
      fireOn: Boolean(def.fire), // the Fire Spear: big groups forge a fire ball
      coreNova: Boolean(def.coreNova), // once found: two cores in one shot give a Nova
      // the chase: the runner is the only core; he hops (and changes colour) every few shots
      runner: def.runner ? { left: def.runner.hits, every: def.runner.every, timer: def.runner.every } : null,
      // the black putty (the crack sector): see resolveGoo
      goo: def.goo ? { max: def.goo.max || n * n, waveAdd: def.goo.waveAdd || 0, next: [], every: def.goo.every || GOO_EVERY, baseEvery: def.goo.every || GOO_EVERY, timer: def.goo.every || GOO_EVERY, takes: def.goo.takes || 0, regrow: def.goo.regrow || 0, start: def.goo.start || null, peak: 0 } : null,
    };

    if (def.boss) setupBoss(state, def.boss);
    // a black diamond to guard (sector 7): in the middle; the putty must never touch it
    if (def.guard) {
      const at = Math.floor((n - 1) / 2) * n + Math.floor((n - 1) / 2);
      state.cells[at] = { id: state.nextId++, color: null, type: "diamond", core: false };
      state.guard = { at, eaten: false, held: false };
    }
    // a skull room (sector 9): the altar stands in the middle all along; nothing breaks it, the skull is set on it once the room is won
    if (def.altar) {
      const at = Math.floor((n - 1) / 2) * n + Math.floor((n - 1) / 2);
      state.cells[at] = { id: state.nextId++, color: null, type: "altar", core: false };
      state.altar = at;
    }
    // the merchant's black balls (sector 7): one at a time, the next once the last one's putty is gone
    if (def.blackShots) state.blackShots = { left: def.blackShots, total: def.blackShots, light: false };
    if (def.goo) placeGoo(state, def.goo.start);

    if (def.map) placeMap(state, def.map);
    else if (def.asteroids) placeAsteroids(state, def.asteroids);
    if (def.locks) placeLocks(state, def.locks, def.lockShape);
    if (def.relics) placeRelics(state, def.relics);
    if (def.anomalies) placeAnomalies(state, def.anomalies);
    // black anomalies as obstacles only (the room is won as usual): the crack sector's great crack
    if (def.voids) placeAnomalies(state, def.voids);
    // the arena: a field 70% full, no group ready
    if (def.arena && def.fill) arenaFill(state, def.fill);
    if (def.mining) placeOre(state, def.mining.ore);
    if (def.metal) placeMetal(state, def.metal);
    // cores deeper in (`coreInset`: they keep off the outer rings of the field)
    const inset = def.coreInset ? ringCells(state, def.coreInset) : null;
    if (!def.map) {
      const placed = placeBalls(state, def.balls, !state.boss && !def.mining && !def.runner, inset);
      armorUp(state, placed, def.armored);
      freeze(state, placed, def.ice);
    }
    state.ice = def.ice || null;
    // fillers: ordinary balls around the cores, away from the entries (never cores, never ripen)
    if (def.fillers) for (const p of placeBalls(state, def.fillers, false, entryCells(state))) p.ball.filler = true;
    if (def.closedFeeds) closeFeeds(state, def.closedFeeds);
    if (def.runner) placeRunner(state);
    state.armored = def.armored || 0;
    state.coreTotal = coreCount(state);
    for (let k = 0; k < (def.mines || 0); k++) addMine(state);

    state.feeds.forEach((feed, i) => {
      feed.rngState = (Math.imul(def.seed >>> 0, 31) + Math.imul(i + 1, 0x9e3779b9)) >>> 0;
      // designed puzzles: every launcher's balls are given, in order
      if (def.queues) feed.queue = [...def.queues[i]].map((ch) => makeBall(state, COLOR_OF[ch] || ch));
      topUpFeed(state, feed);
    });
    if (state.boss) pickBossTarget(state);
    // the merchant's first black ball is already on the field
    if (state.blackShots && state.goo && !gooCells(state).length) merchantShot(state);
    if (state.goo) {
      pickGooTargets(state);
      if (state.boss && state.boss.kind === "goo") state.boss.hp = gooCells(state).length;
    }
    return state;
  }

  // ---------- the black putty ----------

  /**
   * The black putty of the crack sector: it spreads every GOO_EVERY moves.
   * Each blob marks the empty cell it reaches next (drops, a splash), and
   * fills it when its time comes (balls wall it in). Every cell of it beside
   * a blast is blown away, and a blob bigger than 2×2 that was hit shrinks
   * back one cell more; after a hit it holds still a while. Grown to `max`
   * cells: lost.
   * In a putty room (`boss.kind` "goo") the room is won when it is all gone.
   */
  const GOO_FULL = 3;
  // it takes this many moves over each new cell (and over growing back a stage)
  const GOO_EVERY = 2;
  // a blob of more than this many cells, hit, also shrinks back a cell
  const GOO_SHRINK_FROM = 4;
  const isGoo = (c) => Boolean(c) && c.type === "goo";
  /** Putty frozen by a light ball (the monster's rooms): it waits, then thaws back into putty. */
  const isFrozen = (c) => Boolean(c) && c.type === "lit" && c.thaw > 0;
  function gooCells(state) {
    const out = [];
    state.cells.forEach((c, i) => isGoo(c) && out.push(i));
    return out;
  }
  function makeGoo(state, stage = GOO_FULL) {
    return { id: state.nextId++, color: null, type: "goo", core: false, stage };
  }
  /**
   * The last boss's eyes: the monster's own eye (2×1, two cells side by side)
   * in its putty. An eye takes EYE_HP shots beside it (one a shot, wherever on
   * it) and narrows each time; the third time it goes. While it lives the
   * putty round it cannot be cut off. `count` new eyes: on its full putty, as
   * far from the other eyes as can be (on free cells if it has no room).
   */
  const EYE_HP = 3;
  function addGooEye(state, count = 1) {
    const n = state.size;
    const out = [];
    const mid = (n - 1) / 2;
    for (let k = 0; k < count; k++) {
      const eyes = state.cells.map((c, i) => (isGoo(c) && c.eye ? i : -1)).filter((i) => i >= 0);
      const far = (i) => (eyes.length ? Math.min(...eyes.map((j) => Math.abs(Math.floor(i / n) - Math.floor(j / n)) + Math.abs((i % n) - (j % n)))) : n);
      const putty = (i) => isGoo(state.cells[i]) && !state.cells[i].eye && state.cells[i].stage >= GOO_FULL;
      const free = (i) => !state.cells[i] || (!state.cells[i].core && !isBlocker(state.cells[i]));
      const pairs = (ok) => {
        const out2 = [];
        for (let i = 0; i < n * n; i++) if (i % n < n - 1 && ok(i) && ok(i + 1)) out2.push(i);
        return out2;
      };
      let spots = pairs(putty);
      if (!spots.length) spots = pairs((i) => free(i) && Math.floor(i / n) < n / 2);
      if (!spots.length) break;
      // (the farthest from the others; among equals, the one nearest the middle)
      spots.sort((a, b) => far(b) - far(a) || Math.abs((a % n) + 0.5 - mid) - Math.abs((b % n) + 0.5 - mid));
      const at = spots[Math.min(spots.length - 1, Math.floor(nextRandom(state) * Math.min(3, spots.length)))];
      const pair = state.nextId++;
      state.cells[at] = { ...makeGoo(state), eye: true, half: "l", pair, hp: EYE_HP, hpMax: EYE_HP };
      state.cells[at + 1] = { ...makeGoo(state), eye: true, half: "r", pair, hp: EYE_HP, hpMax: EYE_HP };
      out.push(at, at + 1);
    }
    return out;
  }
  const eyeCount = (state) => state.cells.filter((c) => isGoo(c) && c.eye && c.half === "l").length;
  /**
   * Where the putty starts: "corner" a 2×2 and one more cell in the top-left
   * corner; "edges" a 1×2 and a 1×1 by two opposite walls; a number: that
   * many single cells inside the field, apart from each other.
   */
  function placeGoo(state, start, { gentle = false } = {}) {
    const n = state.size;
    let cells = [];
    if (start === "corner") cells = [0, 1, n, n + 1, 2 * n];
    else if (start === "corner3") cells = [0, 1, 2, n, n + 1, n + 2, 2 * n, 2 * n + 1, 2 * n + 2];
    else if (start === "corner34") cells = [0, 1, 2, 3].flatMap((r) => [r * n, r * n + 1, r * n + 2]);
    else if (start === "middle44") {
      // one big blob, 4×4 in the middle
      const r0 = Math.floor((n - 4) / 2);
      cells = [0, 1, 2, 3].flatMap((dr) => [0, 1, 2, 3].map((dc) => (r0 + dr) * n + r0 + dc));
    }
    // the last boss hangs in from the top: its lowest rows; "half" when it comes back all at once
    else if (start === "top") cells = Array.from({ length: 2 * n }, (_, i) => i);
    else if (start === "half") cells = Array.from({ length: Math.floor(n / 2) * n }, (_, i) => i);
    // (small: a 2×2 just under the top, in the middle)
    else if (start === "small") {
      const c0 = Math.floor(n / 2) - 1;
      cells = [n + c0, n + c0 + 1, 2 * n + c0, 2 * n + c0 + 1];
    }
    else if (start === "tentacles") cells = eyeTentacles(n);
    else if (/^arm\d$/.test(start)) cells = armCells(n, Number(start.slice(3)));
    // putty in k corners (2×2 each): top left, bottom right, top right, bottom left
    else if (/^corners\d$/.test(start)) {
      const k = Number(start.slice(7));
      const corner = [[0, 0], [n - 2, n - 2], [0, n - 2], [n - 2, 0]].slice(0, k);
      cells = corner.flatMap(([r, c]) => [r * n + c, r * n + c + 1, (r + 1) * n + c, (r + 1) * n + c + 1]);
    }
    else if (start === "edges") {
      const r = Math.floor(n / 2) - 1;
      cells = [r * n, (r + 1) * n, (n - 3) * n + n - 1];
    } else {
      const ring = new Set(ringCells(state, 1));
      for (let k = 0; k < (Number(start) || 0); k++) {
        const free = emptyCells(state).filter((i) => !ring.has(i) && neighbors(n, i).every((j) => !isGoo(state.cells[j])) && !cells.includes(i));
        if (!free.length) break;
        cells.push(free[Math.floor(nextRandom(state) * free.length)]);
      }
    }
    // (growing back: over balls and empty cells only, never over a core or a wall)
    if (gentle) cells = cells.filter((i) => !state.cells[i] || (!state.cells[i].core && !isBlocker(state.cells[i])));
    for (const i of cells) state.cells[i] = makeGoo(state);
    return cells;
  }
  /** The blobs: groups of putty cells touching side by side. */
  function gooBlobs(state) {
    const n = state.size;
    const seen = new Set();
    const blobs = [];
    for (const start of gooCells(state)) {
      if (seen.has(start)) continue;
      const blob = [];
      const stack = [start];
      seen.add(start);
      while (stack.length) {
        const i = stack.pop();
        blob.push(i);
        for (const j of neighbors(n, i)) if (!seen.has(j) && isGoo(state.cells[j])) (seen.add(j), stack.push(j));
      }
      blobs.push(blob);
    }
    return blobs;
  }
  /**
   * The putty takes a cell slowly: it starts on an empty cell (stage 1) and
   * creeps over it a stage a move; on TAKE_FULL the cell is putty, and what
   * was planted there meanwhile (an ordinary ball) is eaten. Until then the
   * cell is still ours: balls can be shot into it, and a blast in it or
   * beside it (or a hit on the blob) stops the taking.
   */
  const TAKE_FULL = 4;
  // it starts only on empty space; a ball planted there later is eaten (a core, a blocker stop it)
  // (the black anomalies too, once a black ball has let putty loose: the dark rooms;
  // and then it goes for the balls as well, not only the empty cells)
  let blackLoose = false;
  // (the last sector's things out of the black hole eat everything in their way: balls, cores, stones)
  let devourAll = false;
  const gooFood = (c) => !c || (devourAll && !isFrozen(c)) || (blackLoose && (c.type === "anomaly" || (!isBlocker(c) && !c.core && !c.ice)));
  const gooEats = (c) => (!c || devourAll || (!isBlocker(c) && !c.core) || (blackLoose && c.type === "anomaly")) && !isFrozen(c);
  /** Each living blob that is not taking a cell already starts on one beside its full cells. */
  function pickGooTargets(state, fresh = true) {
    blackLoose = Boolean(state.blackLoose);
    devourAll = Boolean(state.heroTentacle || state.finale || state.devourAll);
    const n = state.size;
    const goo = state.goo;
    const blobs = gooBlobs(state);
    const blobOf = new Map();
    blobs.forEach((blob, k) => blob.forEach((i) => blobOf.set(i, k)));
    // the takings under way go on (while their blob still holds a full cell beside them)
    goo.next = goo.next.filter((t) => t.stage && isGoo(state.cells[t.from]) && state.cells[t.from].stage >= GOO_FULL && !isGoo(state.cells[t.index]) && gooEats(state.cells[t.index]));
    if (!fresh) return;
    const busy = new Set(goo.next.map((t) => blobOf.get(t.from)));
    const anomalyAt = blackLoose ? state.cells.map((c, i) => (c && c.type === "anomaly" ? i : -1)).filter((i) => i >= 0) : [];
    const taken = new Set(goo.next.map((t) => t.index));
    // (`takes`: at most this many cells taken at once, the blobs in turn: the monster's tentacles)
    const order = [...blobs.keys()];
    if (goo.takes) for (let k = order.length - 1; k > 0; k--) {
      const j = Math.floor(nextRandom(state) * (k + 1));
      [order[k], order[j]] = [order[j], order[k]];
    }
    // (with `takes`, one blob may creep at several places at once: the eye's blackness is all one)
    for (const k of goo.takes ? [...order, ...order, ...order] : order) {
      const blob = blobs[k];
      if (busy.has(k) && !goo.takes) continue;
      if (goo.takes && goo.next.length >= goo.takes) break;
      const full = blob.filter((i) => state.cells[i].stage >= GOO_FULL);
      if (!full.length) continue;
      const options = [];
      for (const i of full) for (const j of neighbors(n, i)) if (!taken.has(j) && !isGoo(state.cells[j]) && gooFood(state.cells[j]) && !options.some((o) => o.index === j)) options.push({ index: j, from: i });
      if (!options.length) continue;
      options.sort((a, b) => a.index - b.index);
      // the black ball's putty is drawn to the black anomalies: it creeps the shortest way to the nearest one
      let pool = options;
      if (blackLoose && anomalyAt.length) {
        const dist = (i) => Math.min(...anomalyAt.map((a) => Math.abs(Math.floor(a / n) - Math.floor(i / n)) + Math.abs((a % n) - (i % n))));
        const best = Math.min(...options.map((o) => dist(o.index)));
        pool = options.filter((o) => dist(o.index) === best);
      }
      const pick = pool[Math.floor(nextRandom(state) * pool.length)];
      taken.add(pick.index);
      goo.next.push({ ...pick, stage: 1 });
    }
  }
  /** After a shot: bites, the blobs that died, the blackness that grew back, the new growth. */
  function resolveGoo(state, cleared, triggered, burnt = []) {
    blackLoose = Boolean(state.blackLoose);
    devourAll = Boolean(state.heroTentacle || state.finale || state.devourAll);
    const n = state.size;
    const goo = state.goo;
    const events = { bitten: [], vanished: [], regrown: [], spread: [], added: [] };
    // 0. a laser burnt through it: those cells are simply gone
    events.eyeHit = [];
    // (an eye: one hurt a shot, both its halves together; the last hurt and the whole eye goes)
    const hurtPairs = new Set();
    const hurtEye = (i) => {
      const c = state.cells[i];
      if (!c || !c.eye) return false;
      if (hurtPairs.has(c.pair)) return true;
      hurtPairs.add(c.pair);
      const halves = state.cells.map((x, j) => (isGoo(x) && x.eye && x.pair === c.pair ? j : -1)).filter((j) => j >= 0);
      if (c.hp <= 1) {
        for (const j of halves) {
          events.bitten.push({ index: j, from: state.cells[j].stage });
          events.vanished.push({ index: j, cell: state.cells[j] });
          state.cells[j] = null;
        }
        events.eyeGone = (events.eyeGone || 0) + 1;
        return true;
      }
      for (const j of halves) state.cells[j] = { ...state.cells[j], hp: c.hp - 1 };
      events.eyeHit.push({ index: i, hp: c.hp - 1 });
      return true;
    };
    for (const i of burnt) {
      if (!isGoo(state.cells[i])) continue;
      if (hurtEye(i)) continue;
      events.vanished.push({ index: i, cell: state.cells[i] });
      state.cells[i] = null;
    }
    // 1. every cell of putty beside a blast (or in a nova's blast) is blown away
    const hit = new Set();
    for (const c of cleared) for (const j of neighbors(n, c.index)) if (isGoo(state.cells[j])) hit.add(j);
    for (const t of triggered) for (const a of t.area) if (isGoo(state.cells[a])) hit.add(a);
    const hitBlobs = gooBlobs(state).filter((blob) => blob.some((i) => hit.has(i)));
    for (const i of hit) {
      if (!isGoo(state.cells[i]) || hurtEye(i)) continue;
      events.bitten.push({ index: i, from: state.cells[i].stage });
      events.vanished.push({ index: i, cell: state.cells[i] });
      state.cells[i] = null;
    }
    // ...and a blob bigger than 2×2 that was hit shrinks back a cell more (its loosest edge)
    for (const blob of hitBlobs) {
      const left = blob.filter((i) => isGoo(state.cells[i]));
      if (left.length + blob.filter((i) => hit.has(i)).length <= GOO_SHRINK_FROM) continue;
      const loose = left
        .filter((i) => !state.cells[i].eye)
        .map((i) => [neighbors(n, i).filter((j) => isGoo(state.cells[j])).length, i])
        .sort((x, y) => x[0] - y[0] || y[1] - x[1])[0];
      if (!loose) continue;
      events.vanished.push({ index: loose[1], cell: state.cells[loose[1]] });
      state.cells[loose[1]] = null;
    }
    // it acts (grows back, spreads) every `every` moves; hit, it holds still for a whole while
    goo.timer -= 1;
    if (hit.size) goo.timer = goo.every + 1;
    const acts = goo.timer <= 0;
    if (acts) goo.timer = goo.every;
    // 2. a blob with no full cell left is cut off: it vanishes
    for (const blob of gooBlobs(state)) {
      if (blob.some((i) => state.cells[i].stage >= GOO_FULL)) continue;
      for (const i of blob) {
        events.vanished.push({ index: i, cell: state.cells[i] });
        state.cells[i] = null;
      }
    }
    // 3. what is still joined to a full cell grows back a stage (not where it was bitten just now)
    for (const i of acts ? gooCells(state) : []) {
      const c = state.cells[i];
      if (c.stage >= GOO_FULL || hit.has(i)) continue;
      state.cells[i] = { ...c, stage: c.stage + 1 };
      events.regrown.push({ index: i, stage: c.stage + 1 });
    }
    // 4. the cells being taken: a blast in or beside one stops it, a hit blob drops its taking;
    //    the rest creep on a stage, and a cell fully taken is putty (eating what stood there)
    const hurt = new Set();
    for (const blob of hitBlobs) for (const i of blob) hurt.add(i);
    const blasted = new Set();
    for (const c of cleared) for (const j of [c.index, ...neighbors(n, c.index)]) blasted.add(j);
    for (const t of triggered) for (const a of t.area) blasted.add(a);
    const going = [];
    events.stopped = [];
    for (const t of goo.next) {
      const c = state.cells[t.index];
      const source = state.cells[t.from];
      const alive = isGoo(source) && source.stage >= GOO_FULL && !hurt.has(t.from);
      if (!t.stage) t.stage = 1;
      if (!alive || blasted.has(t.index) || isGoo(c) || !gooEats(c)) {
        events.stopped.push({ index: t.index, stage: t.stage });
        continue;
      }
      // (the black ball's putty is wild: it takes a cell twice as fast)
      t.stage += blackLoose ? 2 : 1;
      if (t.stage < TAKE_FULL) {
        going.push(t);
        continue;
      }
      state.cells[t.index] = makeGoo(state);
      events.spread.push({ index: t.index, from: t.from, swallowed: c, cell: state.cells[t.index] });
    }
    goo.next = going;
    // the frozen putty thaws a move at a time; thawed, it is putty again
    events.thawed = [];
    state.cells.forEach((c, i) => {
      if (!isFrozen(c)) return;
      if (--c.thaw > 0) return;
      state.cells[i] = makeGoo(state);
      events.thawed.push({ index: i, cell: state.cells[i] });
    });
    // the monster's tentacle all but gone (a few cells left): it grows back whole, a limited number of times
    const nowLeft = gooCells(state).length + state.cells.filter(isFrozen).length;
    goo.peak = Math.max(goo.peak || 0, nowLeft);
    // (the last sector's things grow back even when blown away all at once: they are not beaten that easily)
    const wiped = nowLeft === 0 && (state.heroTentacle || state.finale);
    // (gone wild, waiting for the friend who comes to help: it cannot be finished before that)
    if ((goo.regrow > 0 || (wiped && state.rampage)) && (nowLeft > 0 || wiped) && nowLeft <= 3 && goo.start) {
      goo.regrow = Math.max(0, goo.regrow - 1);
      const before = new Set(gooCells(state));
      placeGoo(state, goo.start, { gentle: true });
      for (const i of gooCells(state)) if (!before.has(i)) events.added.push({ index: i, cell: state.cells[i] });
      goo.next = [];
      events.regrewAll = true;
    }
    // new takings when it acts (a blob already taking a cell goes on with that one)
    pickGooTargets(state, acts);
    // the merchant fires his next black ball once the last one's putty is (nearly) gone: he does not wait for the last cells
    if (state.blackShots && gooCells(state).length <= 2 && state.blackShots.left > 0) {
      events.added = merchantShot(state);
      events.blackShot = true;
    }
    const left = gooCells(state).length + state.cells.filter(isFrozen).length;
    if (state.boss && state.boss.kind === "goo") {
      state.boss.hp = left;
      if (!left) {
        state.boss.defeated = true;
        goo.next = [];
      }
    }
    // the guarded diamond: putty right beside it has eaten it
    if (state.guard && !state.guard.eaten && neighbors(n, state.guard.at).some((j) => isGoo(state.cells[j]) && state.cells[j].stage >= GOO_FULL)) {
      state.guard.eaten = true;
      state.status = "lost";
      state.endReason = "eaten";
    }
    return events;
  }
  /**
   * The merchant's black ball: a nova's worth (3×3) of putty where it lands,
   * among the balls, eating them. After a light ball of ours it comes angry:
   * a bigger splash (a plus round the 3×3), growing every move.
   */
  function merchantShot(state) {
    const n = state.size;
    const b = state.blackShots;
    const angry = b.light;
    b.light = false;
    b.left -= 1;
    const spots = [];
    for (let r = 2; r < n - 2; r++) for (let c = 2; c < n - 2; c++) spots.push(r * n + c);
    const at = spots[Math.floor(nextRandom(state) * spots.length)];
    const r0 = Math.floor(at / n);
    const c0 = at % n;
    const cells = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) cells.push((r0 + dr) * n + c0 + dc);
    if (angry) for (const [dr, dc] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) if (inBounds(n, r0 + dr, c0 + dc)) cells.push((r0 + dr) * n + c0 + dc);
    const out = [];
    for (const i of cells) {
      if (isBlocker(state.cells[i]) && !isGoo(state.cells[i])) continue;
      state.cells[i] = makeGoo(state);
      out.push({ index: i, cell: state.cells[i] });
    }
    state.goo.every = angry ? 1 : state.goo.baseEvery || state.goo.every;
    state.goo.timer = state.goo.every;
    state.goo.next = [];
    pickGooTargets(state);
    return out;
  }
  /** The clock's own growth of the putty (the diamond rooms): it acts as if a move went by, with no blast. */
  function gooTick(state) {
    if (!state.goo || state.status !== "playing") return null;
    state.goo.timer = 0;
    return resolveGoo(state, [], []);
  }
  /** A new wave in a putty room: a few new single cells of it (away from the walls). */
  function gooWave(state) {
    const added = placeGoo(state, state.goo.waveAdd);
    pickGooTargets(state);
    return added;
  }

  // ---------- bosses ----------

  /** Indices of the 2x2 block at the centre of the field. */
  function centreBlock(n) {
    const r0 = Math.floor(n / 2) - 1;
    const c0 = Math.floor((n - 1) / 2);
    return [r0 * n + c0, r0 * n + c0 + 1, (r0 + 1) * n + c0, (r0 + 1) * n + c0 + 1];
  }

  /** The monster's eye: two cells side by side, in the middle. */
  function eyeBody(n) {
    const r = Math.floor((n - 1) / 2);
    const c0 = Math.floor(n / 2) - 1;
    return [r * n + c0, r * n + c0 + 1];
  }
  /**
   * The eye's blackness: a ring of putty all round it (its 3×4), and six
   * tentacles out of the ring, two cells each: up and down from its four
   * corners, out sideways from its two ends. To hurt the eye a blast must
   * come right beside it: through the ring.
   */
  /** A monster's tentacle: from a corner (1 lower left, 2 lower right, 3 upper left, 4 upper right) curling in towards the middle, thick at its root. */
  function armCells(n, k) {
    const down = k <= 2;
    const left = k % 2 === 1;
    const cells = new Set();
    let last = null;
    const len = n + 1;
    for (let t = 0; t < len; t++) {
      // a curl: up first, then bending across
      const rr = Math.round(t * 0.7);
      const cc = Math.round((t * t) / (len * 1.4));
      const r = down ? n - 1 - rr : rr;
      const c = left ? cc : n - 1 - cc;
      if (r < 0 || r >= n || c < 0 || c >= n) continue;
      // (one mass: a step that goes up and across at once is joined by the cell between)
      if (last && last[0] !== r && last[1] !== c) cells.add(last[0] * n + c);
      last = [r, c];
      cells.add(r * n + c);
      // thick at the root
      if (t < len / 2) {
        const c2 = left ? c + 1 : c - 1;
        if (c2 >= 0 && c2 < n) cells.add(r * n + c2);
      }
    }
    return [...cells];
  }
  function eyeTentacles(n) {
    const r = Math.floor((n - 1) / 2);
    const c0 = Math.floor(n / 2) - 1;
    const ring = [-1, 0, 1].flatMap((dr) => [-1, 0, 1, 2].map((dc) => [r + dr, c0 + dc])).filter(([rr, cc]) => !(rr === r && (cc === c0 || cc === c0 + 1)));
    const arms = [
      ring,
      [[r - 2, c0 - 1], [r - 3, c0 - 1]],
      [[r - 2, c0 + 2], [r - 3, c0 + 2]],
      [[r + 2, c0 - 1], [r + 3, c0 - 1]],
      [[r + 2, c0 + 2], [r + 3, c0 + 2]],
      [[r, c0 - 2], [r, c0 - 3]],
      [[r, c0 + 3], [r, c0 + 4]],
    ];
    return arms.flat().filter(([rr, cc]) => rr >= 0 && cc >= 0 && rr < n && cc < n).map(([rr, cc]) => rr * n + cc);
  }
  /**
   * cfg: { kind: "devourer" | "builder" | "twin" | "eye", every, max (hole), hp (tower, eye) }
   */
  function setupBoss(state, cfg) {
    // the crystal monster of the cave: a 1×2 body anywhere on the field, wrapped in crystal
    if (cfg.kind === "crystal") {
      const [r0, c0] = cfg.at || [0, 0];
      const body = [r0 * n0(state) + c0, r0 * n0(state) + c0 + 1];
      for (const i of body) state.cells[i] = { id: state.nextId++, color: null, type: "boss", core: false };
      state.boss = { kind: "crystal", every: cfg.every, countdown: cfg.every, max: null, hp: cfg.hp, hpMax: cfg.hp, turn: 0, next: null, defeated: false, crews: [], squares: [], everySec: 0, clock: 0, body, reach: CRYSTAL_START };
      growCrystal(state);
      return;
    }
    // the monster's eye (sector 8): a 2×1 eye in the middle, its tentacles black putty
    // (placeGoo "tentacles" puts them round it); blasts beside it hurt it, light more
    if (cfg.kind === "eye") {
      const body = eyeBody(state.size);
      for (const i of body) state.cells[i] = { id: state.nextId++, color: null, type: "boss", core: false };
      state.boss = { kind: "eye", every: 1, countdown: 1, max: null, hp: cfg.hp, hpMax: cfg.hp, turn: 0, next: null, defeated: false, crews: [], squares: [], everySec: 0, clock: 0, body };
      return;
    }
    // the black putty: no body of its own (placeGoo puts the putty down)
    if (cfg.kind === "goo") {
      state.boss = { kind: "goo", every: 1, countdown: 1, max: cfg.max || null, hp: 0, hpMax: cfg.max || null, turn: 0, next: null, defeated: false, crews: [], squares: [], everySec: 0, clock: 0 };
      return;
    }
    const body = cfg.kind === "builder" ? "boss" : "hole";
    // the small black crack (`corner`) starts in the top-left corner instead of the middle
    const n = state.size;
    const mid = Math.floor(n / 2) - 1;
    const c0 = Math.floor((n - 1) / 2);
    // the big crack (`wide`): 2×3 in the middle
    const block = cfg.corner ? [0, 1, n, n + 1] : cfg.wide ? [0, 1].flatMap((dr) => [-1, 0, 1].map((dc) => (mid + dr) * n + c0 + dc)) : centreBlock(n);
    for (const i of block) state.cells[i] = { id: state.nextId++, color: null, type: body, core: false };
    state.boss = {
      kind: cfg.kind,
      every: cfg.every,
      countdown: cfg.every,
      max: cfg.max || null,
      hp: cfg.kind === "builder" ? cfg.hp : 4,
      hpMax: cfg.kind === "builder" ? cfg.hp : cfg.max,
      turn: 0,
      next: null,
      defeated: false,
      crews: [], // extra masons (each out of a 2×2 of stones): { clock, countdown, next }
      squares: [], // the 2×2 squares of stones that already sent out a mason (top-left cells)
      // a mason on the clock: he acts every `everySec` seconds instead of every few shots
      everySec: cfg.everySec || 0,
      clock: cfg.everySec || 0,
    };
  }

  /**
   * A mason on the clock (boss `everySec`): the seconds pass, and when his
   * clock runs out he lays a stone on the marked cell beside his fortress
   * (his tower and the stones he laid): it grows round him. Four of his
   * stones in a 2×2 square: another mason gets out there and builds too
   * (up to MAX_CREWS), each on his own, slower clock. Returns what happened
   * (for the board), or null.
   */
  function bossTick(state, seconds) {
    const boss = state.boss;
    if (!boss || !boss.everySec || boss.defeated || state.status !== "playing") return null;
    const events = { holes: [], stones: [], hits: 0, action: null, walls: [], newCrews: 0 };
    boss.clock -= seconds;
    let acted = false;
    const lay = (index) => {
      const wall = buildWall(state, index);
      if (wall && boss.kind === "builder" && squareAt(state, wall.index) && boss.crews.length < MAX_CREWS) {
        const crew = { clock: boss.everySec * 1.5, next: null };
        boss.crews.push(crew);
        pickCrewTarget(state, crew);
        events.newCrews += 1;
      }
      return wall;
    };
    if (boss.clock <= 0) {
      boss.clock += boss.everySec;
      if (boss.next && boss.next.action === "wall") events.action = lay(boss.next.index);
      boss.turn += 1;
      pickBossTarget(state);
      acted = true;
    }
    for (const crew of [...boss.crews]) {
      crew.clock = (crew.clock ?? boss.everySec * 1.5) - seconds;
      if (crew.clock > 0) continue;
      crew.clock += boss.everySec * 1.5;
      const wall = crew.next ? lay(crew.next.index) : null;
      if (wall) events.walls.push(wall);
      pickCrewTarget(state, crew);
      acted = true;
    }
    // the countdowns on the marks are whole seconds
    boss.countdown = Math.max(1, Math.ceil(boss.clock));
    for (const crew of boss.crews) crew.countdown = Math.max(1, Math.ceil(crew.clock ?? boss.everySec * 1.5));
    if (!acted) return null;
    if (!hasValidShot(state)) {
      state.status = "lost";
      state.endReason = "blocked";
    }
    return events;
  }

  /**
   * The crystal monster: its crystal grows round it in a circle, wider every
   * `every` moves, over every empty cell inside it (balls stand in its way).
   * Each crystal takes CRYSTAL_HP blasts beside it; a blast beside its body
   * hurts the monster. Its hit points gone: the crystal shatters, won.
   */
  const CRYSTAL_HP = 2;
  const CRYSTAL_START = 1.5;
  const CRYSTAL_GROWTH = 3;
  const n0 = (state) => state.size;
  function growCrystal(state) {
    const n = state.size;
    const boss = state.boss;
    const [a, b] = boss.body;
    const cy = Math.floor(a / n);
    const cx = (a % n + b % n) / 2;
    // the empty cells inside the circle, nearest first; the armour right round it takes two
    // blasts, the crystal it grows later one; at most CRYSTAL_GROWTH cells a time
    // (only cells touching its crystal or body: it grows outwards, a ring at a time)
    const first = boss.reach <= CRYSTAL_START;
    const mass = (j) => state.cells[j] && (state.cells[j].type === "crystal" || state.cells[j].type === "boss");
    const inside = [];
    for (let i = 0; i < n * n; i++) {
      if (state.cells[i]) continue;
      const d = Math.hypot(Math.floor(i / n) - cy, (i % n) - cx);
      if (d <= boss.reach && (boss.reach <= CRYSTAL_START || neighbors(n, i).some(mass))) inside.push([d, i]);
    }
    // (the outer edge of the circle first: it widens, the holes blasted next to it stay open)
    inside.sort((x, y) => (first ? x[0] - y[0] : y[0] - x[0]) || x[1] - y[1]);
    const grown = [];
    for (const [, i] of first ? inside : inside.slice(0, CRYSTAL_GROWTH)) {
      const hp = first ? CRYSTAL_HP : 1;
      state.cells[i] = { id: state.nextId++, color: null, type: "crystal", core: false, hp, hpMax: hp };
      grown.push(i);
    }
    return grown;
  }

  /** Masons at most on the field besides the boss (each new one comes out of a 2×2 of stones). */
  const MAX_CREWS = 3;

  /** The mason's fortress: his tower and every stone he laid. */
  const isFortress = (c) => Boolean(c) && (c.type === "boss" || (c.type === "stone" && c.mason));

  /** Empty cells right beside the fortress (where he builds next), except those already marked. */
  function buildSpots(state, taken = []) {
    const n = state.size;
    const skip = new Set(taken.filter((i) => i !== null && i !== undefined));
    const out = new Set();
    state.cells.forEach((c, i) => {
      if (!isFortress(c)) return;
      for (const nb of neighbors(n, i)) if (!state.cells[nb] && !skip.has(nb)) out.add(nb);
    });
    return [...out].sort((a, b) => a - b);
  }

  /** Does the mason stone at `index` close a 2×2 square of his stones (a new one, not yet counted)? */
  function squareAt(state, index) {
    const n = state.size;
    const r = Math.floor(index / n);
    const c = index % n;
    const stone = (rr, cc) => rr >= 0 && cc >= 0 && rr < n && cc < n && state.cells[rr * n + cc]?.type === "stone" && state.cells[rr * n + cc].mason;
    const counted = (state.boss.squares ||= []);
    for (const [dr, dc] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const r0 = r + dr;
      const c0 = c + dc;
      if (stone(r0, c0) && stone(r0 + 1, c0) && stone(r0, c0 + 1) && stone(r0 + 1, c0 + 1) && !counted.includes(r0 * n + c0)) {
        counted.push(r0 * n + c0);
        return true;
      }
    }
    return false;
  }

  function holeCells(state) {
    const out = [];
    state.cells.forEach((c, i) => c && c.type === "hole" && out.push(i));
    return out;
  }

  /** What the boss will do next: grow (devour a cell) or wall (an entry). */
  function nextBossAction(boss) {
    if (boss.kind === "devourer") return "grow";
    if (boss.kind === "builder") return "wall";
    return boss.turn % 2 === 0 ? "grow" : "wall";
  }

  function pickBossTarget(state) {
    const boss = state.boss;
    if (boss.kind === "goo" || boss.kind === "crystal" || boss.kind === "eye") return; // they mark nothing (pickGooTargets; the crystal's circle)
    const n = state.size;
    const action = nextBossAction(boss);
    let candidates = [];
    if (action === "grow") {
      const seen = new Set();
      for (const h of holeCells(state)) {
        for (const nb of neighbors(n, h)) {
          const c = state.cells[nb];
          if (seen.has(nb) || (c && isBlocker(c))) continue;
          seen.add(nb);
          candidates.push(nb);
        }
      }
    } else if (boss.kind === "builder") {
      // the mason builds round himself: beside his tower or a stone he laid
      candidates = buildSpots(state, boss.crews.map((c) => c.next && c.next.index));
    } else {
      candidates = freeEntries(state, boss.crews.map((c) => c.next && c.next.index));
    }
    candidates.sort((a, b) => a - b);
    boss.next = candidates.length
      ? { action, index: candidates[Math.floor(nextRandom(state) * candidates.length)] }
      : null;
  }

  /** Empty launcher entries, except the ones already marked (`taken`). */
  function freeEntries(state, taken = []) {
    const n = state.size;
    const seen = new Set(taken.filter((i) => i !== null && i !== undefined));
    const out = [];
    for (const f of state.feeds) {
      const [r, c] = entryCell(n, f.side, f.line);
      const i = r * n + c;
      if (!seen.has(i) && !state.cells[i]) out.push(i);
      seen.add(i);
    }
    return out;
  }

  /** A mason crew picks its next entry (never one another crew has marked). */
  function pickCrewTarget(state, crew) {
    const boss = state.boss;
    const taken = [boss.next && boss.next.index, ...boss.crews.filter((c) => c !== crew).map((c) => c.next && c.next.index)];
    const candidates = boss.kind === "builder" ? buildSpots(state, taken) : freeEntries(state, taken).sort((a, b) => a - b);
    crew.next = candidates.length ? { action: "wall", index: candidates[Math.floor(nextRandom(state) * candidates.length)] } : null;
  }

  /** Wall the marked entry; if it got filled meanwhile, the nearest free one. Returns the event or null. */
  function buildWall(state, index) {
    const spare = state.boss && state.boss.kind === "builder" ? buildSpots(state)[0] : freeEntries(state)[0];
    const target = state.cells[index] ? spare ?? null : index;
    if (target === null) return null;
    // mason: the stone the boss laid (the board draws it as his wall block)
    state.cells[target] = { id: state.nextId++, color: null, type: "stone", core: false, mason: true };
    return { action: "wall", index: target, cell: state.cells[target] };
  }

  /**
   * What a resolved shot does to the boss (pure: works on the `after` board).
   * Each ball that explodes next to the hole bites one hole cell away; next
   * to the tower it deals 1 damage; next to a stone it breaks the stone.
   * A nova's blast does the same to every boss cell it covers.
   */
  function bossImpact(state, after, outcome) {
    const n = state.size;
    const holes = new Set();
    const stones = new Set();
    let hits = 0;
    if (!state.boss && !after.some((c) => c && BREAKABLE.has(c.type))) return { holes: [], stones: [], hits: 0 };
    // the crystal monster also feels a blast at its corners (diagonally beside its body)
    const crystalBody = state.boss && (state.boss.kind === "crystal" || state.boss.kind === "eye") && !state.boss.defeated ? new Set(state.boss.body) : null;
    // the eye: light that goes off beside it hurts it twice
    const eye = state.boss && state.boss.kind === "eye";
    for (const i of outcome.clear) {
      let bitten = false;
      let hitTower = false;
      const strike = eye && after[i] && after[i].type === "lit" ? 2 : 1;
      if (crystalBody) {
        const r = Math.floor(i / n);
        const c = i % n;
        if ([...crystalBody].some((b) => Math.abs(Math.floor(b / n) - r) <= 1 && Math.abs((b % n) - c) <= 1) && !neighbors(n, i).some((j) => crystalBody.has(j))) {
          hits += strike;
          hitTower = true;
        }
      }
      for (const nb of neighbors(n, i)) {
        const c = after[nb];
        if (!c) continue;
        if (c.type === "hole" && !bitten && !holes.has(nb)) {
          holes.add(nb);
          bitten = true;
        } else if (c.type === "boss" && !hitTower) {
          hits += strike;
          hitTower = true;
        } else if (BREAKABLE.has(c.type)) {
          stones.add(nb);
        }
      }
    }
    for (const t of outcome.triggered) {
      for (const a of t.area) {
        const c = after[a];
        if (!c) continue;
        if (c.type === "hole") holes.add(a);
        else if (BREAKABLE.has(c.type)) stones.add(a);
        else if (c.type === "boss") hits++;
      }
    }
    return { holes: [...holes], stones: [...stones], hits };
  }

  /** After a shot: apply damage, then (maybe) let the boss act. */
  function resolveBoss(state, impact) {
    const boss = state.boss;
    const n = state.size;
    const events = { holes: [], stones: [], hits: 0, action: null };
    events.chipped = [];
    for (const i of impact.stones) {
      const cell = state.cells[i];
      if ((cell.type === "relic" || cell.type === "anomaly" || cell.type === "crystal") && cell.hp > 1) {
        // a relic stone only cracks a little
        state.cells[i] = { ...cell, hp: cell.hp - 1 };
        events.chipped.push({ index: i, cell: state.cells[i] });
        continue;
      }
      events.stones.push({ index: i, cell });
      state.cells[i] = null;
    }
    if (!boss || boss.kind === "goo") return events;
    for (const i of impact.holes) {
      events.holes.push({ index: i, cell: state.cells[i] });
      state.cells[i] = null;
    }
    if (impact.hits && (boss.kind === "builder" || boss.kind === "crystal" || boss.kind === "eye")) boss.hp = Math.max(0, boss.hp - impact.hits);
    events.hits = impact.hits;

    if (boss.kind !== "builder" && boss.kind !== "crystal" && boss.kind !== "eye") boss.hp = holeCells(state).length;
    if (boss.hp <= 0) {
      boss.defeated = true;
      boss.next = null;
      events.defeatedCells = [];
      state.cells.forEach((c, i) => {
        // (the crystal monster's crystal shatters with it)
        // (the crystal monster's crystal shatters with it; the eye's tentacles die with it)
        if (c && (c.type === "boss" || (boss.kind === "crystal" && c.type === "crystal") || (boss.kind === "eye" && c.type === "goo"))) {
          events.defeatedCells.push({ index: i, cell: c });
          state.cells[i] = null;
        }
      });
      return events;
    }
    // the crystal monster: every few moves its circle of crystal widens
    // the eye does nothing itself: its tentacles (the putty) do the creeping
    if (boss.kind === "eye") {
      events.walls = [];
      events.newCrews = 0;
      return events;
    }
    if (boss.kind === "crystal") {
      boss.countdown -= 1;
      if (boss.countdown <= 0) {
        boss.reach += 1;
        boss.countdown = boss.every;
        boss.turn += 1;
        const grown = growCrystal(state);
        events.action = { action: "ring", cells: grown.map((index) => ({ index, cell: state.cells[index] })) };
      }
      events.walls = [];
      events.newCrews = 0;
      return events;
    }

    // a mason on the clock acts in bossTick, not after shots
    if (!boss.everySec) boss.countdown -= 1;
    if (!boss.everySec && boss.countdown <= 0) {
      const next = boss.next;
      if (next && next.action === "grow" && !isBlocker(state.cells[next.index])) {
        const swallowed = state.cells[next.index];
        state.cells[next.index] = { id: state.nextId++, color: null, type: "hole", core: false };
        events.action = { action: "grow", index: next.index, swallowed, cell: state.cells[next.index] };
      } else if (next && next.action === "wall") {
        events.action = buildWall(state, next.index);
      }
      boss.turn += 1;
      boss.countdown = boss.every;
      if (boss.kind !== "builder") boss.hp = holeCells(state).length;
      pickBossTarget(state);
    }
    // the extra mason crews work on their own clocks
    events.walls = [];
    for (const crew of boss.crews) {
      if (boss.everySec) continue;
      crew.countdown -= 1;
      if (crew.countdown > 0) continue;
      const wall = crew.next ? buildWall(state, crew.next.index) : null;
      if (wall) events.walls.push(wall);
      crew.countdown = boss.every;
      pickCrewTarget(state, crew);
    }
    events.newCrews = 0;
    return events;
  }

  /**
   * Put `count` balls on empty cells without forming a ready group of 3+.
   * The first ones cycle through every colour so each colour is present.
   * Returns the placed cells.
   */
  function placeBalls(state, count, core, avoid = null) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < 5000) {
      guard++;
      const empty = emptyCells(state).filter((i) => !avoid || !avoid.has(i));
      if (!empty.length) break;
      const cell = empty[Math.floor(nextRandom(state) * empty.length)];
      const roll = Math.floor(nextRandom(state) * state.colors.length);
      const first = placed.length < state.colors.length ? placed.length : roll;
      for (let k = 0; k < state.colors.length; k++) {
        const color = state.colors[(first + k) % state.colors.length];
        state.cells[cell] = { id: 0, color, type: "normal" };
        if (groupOfColor(state.cells, cell, color).length < MIN_GROUP) {
          state.cells[cell] = makeBall(state, color, "normal", core);
          placed.push({ index: cell, ball: state.cells[cell] });
          break;
        }
        state.cells[cell] = null;
      }
    }
    return placed;
  }

  /**
   * The runner (the chase's fleeing ship) lands on a free cell away from the
   * entries, next to at least one ball when it can (so he can be caught),
   * in a colour other than the one he had. Returns the cell.
   */
  function placeRunner(state, from = null) {
    const n = state.size;
    const entries = entryCells(state);
    const old = from !== null ? state.cells[from] : null;
    if (from !== null) state.cells[from] = null;
    const free = emptyCells(state).filter((i) => !entries.has(i) && i !== from);
    const near = free.filter((i) => neighbors(n, i).some((j) => state.cells[j] && !isBlocker(state.cells[j])));
    const pool = near.length ? near : free;
    if (!pool.length) {
      if (old) state.cells[from] = old;
      return from;
    }
    const cell = pool[Math.floor(nextRandom(state) * pool.length)];
    // a new colour, and none of his new neighbours': catching him takes a plan
    const around = new Set(neighbors(n, cell).map((j) => state.cells[j] && state.cells[j].color));
    let colors = state.colors.filter((c) => (!old || c !== old.color) && !around.has(c));
    if (!colors.length) colors = state.colors.filter((c) => !around.has(c));
    if (!colors.length) colors = old && state.colors.length > 1 ? state.colors.filter((c) => c !== old.color) : state.colors;
    const color = colors[Math.floor(nextRandom(state) * colors.length)];
    state.cells[cell] = { ...makeBall(state, color, "normal", true), runner: true };
    return cell;
  }

  /**
   * Asteroids (stone cells) on free cells away from the launcher entries:
   * they stop shots and break when a ball explodes next to them.
   */
  function placeAsteroids(state, count) {
    const entries = entryCells(state);
    const n = state.size;
    for (let k = 0; k < count; k++) {
      const free = emptyCells(state).filter((i) => {
        if (entries.has(i)) return false;
        // keep them apart so they never wall off a whole region
        return neighbors(n, i).every((j) => !state.cells[j]);
      });
      if (!free.length) break;
      const cell = free[Math.floor(nextRandom(state) * free.length)];
      state.cells[cell] = { id: state.nextId++, color: null, type: "stone", core: false };
    }
  }

  /** Cells within `k` rings of the field's edge (the cores keep off them). */
  function ringCells(state, k) {
    const n = state.size;
    const out = new Set();
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n);
      const c = i % n;
      if (Math.min(r, c, n - 1 - r, n - 1 - c) < k) out.add(i);
    }
    return out;
  }

  /** Metal blocks: walls that never break, apart from each other and off the entries. */
  function placeMetal(state, count) {
    const entries = entryCells(state);
    const n = state.size;
    for (let k = 0; k < count; k++) {
      const free = emptyCells(state).filter((i) => !entries.has(i) && neighbors(n, i).every((j) => !state.cells[j]));
      if (!free.length) break;
      const cell = free[Math.floor(nextRandom(state) * free.length)];
      state.cells[cell] = { id: state.nextId++, color: null, type: "metal", core: false };
    }
  }

  /** Closed launchers (`closedFeeds`): they never fire in this level. */
  function closeFeeds(state, count) {
    const open = state.feeds.map((_, i) => i);
    for (let k = 0; k < count && open.length > 4; k++) {
      const pick = open.splice(Math.floor(nextRandom(state) * open.length), 1)[0];
      state.feeds[pick].closed = true;
    }
  }

  /** Ore rocks for a mining run, on free cells away from the entries. */
  function placeOre(state, count) {
    const entries = entryCells(state);
    const placed = [];
    for (let k = 0; k < count; k++) {
      const free = emptyCells(state).filter((i) => !entries.has(i));
      if (!free.length) break;
      const cell = free[Math.floor(nextRandom(state) * free.length)];
      const rich = nextRandom(state) < (state.mining ? state.mining.rich : 0);
      state.cells[cell] = { id: state.nextId++, color: null, type: "ore", core: false, rich };
      placed.push({ index: cell, ball: state.cells[cell] });
    }
    return placed;
  }

  /**
   * Black anomalies: dark holes in the field, apart from each other and off
   * the outer ring. A ball that runs into one and does not complete a group
   * there is swallowed; a blast next to one wears it down (`hp` blasts).
   */
  function placeAnomalies(state, { count, hp }) {
    const n = state.size;
    const edge = ringCells(state, 1);
    for (let k = 0; k < count; k++) {
      const free = emptyCells(state).filter((i) => !edge.has(i) && neighbors(n, i).every((j) => !state.cells[j] || state.cells[j].type !== "anomaly"));
      if (!free.length) break;
      const cell = free[Math.floor(nextRandom(state) * free.length)];
      state.cells[cell] = { id: state.nextId++, color: null, type: "anomaly", core: false, hp, hpMax: hp };
    }
  }

  /** The wreck: relic stones in the middle of the field, each needing `hp` blasts. */
  function placeRelics(state, { count, hp }) {
    const block = centreBlock(state.size);
    for (const cell of block.slice(0, count)) state.cells[cell] = { id: state.nextId++, color: null, type: "relic", core: false, hp, hpMax: hp };
  }

  /**
   * The chest's locks: inside the field (two cells from every edge, so a
   * shot can reach around them) and never next to each other. A golden room
   * (`shape: "triangle"`) sets three of them in a triangle round its prize,
   * a chest in the middle that no ball passes.
   */
  function placeLocks(state, count, shape = null) {
    const n = state.size;
    if (shape === "triangle") {
      const c = Math.floor((n - 1) / 2);
      const at = (r, col) => r * n + col;
      state.cells[at(c, c)] = { id: state.nextId++, color: null, type: "prize", core: false };
      for (const cell of [at(c - 2, c), at(c + 1, c - 2), at(c + 1, c + 2)]) state.cells[cell] = { id: state.nextId++, color: null, type: "lock", core: false };
      return;
    }
    const inner = (i) => {
      const r = Math.floor(i / n);
      const c = i % n;
      return r >= 2 && r < n - 2 && c >= 2 && c < n - 2;
    };
    for (let k = 0; k < count; k++) {
      const free = emptyCells(state).filter((i) => inner(i) && neighbors(n, i).every((j) => state.cells[j]?.type !== "lock"));
      if (!free.length) break;
      const cell = free[Math.floor(nextRandom(state) * free.length)];
      state.cells[cell] = { id: state.nextId++, color: null, type: "lock", core: false };
    }
  }

  /** Free cells for trap hazards: empty, not at an entry, not a mine, not next to a mine. */
  function hazardCells(state, exclude = []) {
    const entries = entryCells(state);
    const n = state.size;
    const mines = new Set([...state.mines, ...exclude]);
    return emptyCells(state).filter((i) => !entries.has(i) && !mines.has(i) && neighbors(n, i).every((j) => !mines.has(j)));
  }

  function addMine(state, exclude = []) {
    const free = hazardCells(state, exclude);
    if (!free.length) return null;
    const cell = free[Math.floor(nextRandom(state) * free.length)];
    state.mines.push(cell);
    return cell;
  }

  /** Every `mineDrift` shots each mine creeps to a free neighbouring cell. */
  function driftMines(state) {
    const moved = [];
    const entries = entryCells(state);
    state.mines = state.mines.map((m) => {
      const options = neighbors(state.size, m).filter((j) => !state.cells[j] && !entries.has(j) && !state.mines.includes(j));
      if (!options.length) return m;
      const to = options[Math.floor(nextRandom(state) * options.length)];
      moved.push({ from: m, to });
      return to;
    });
    return moved;
  }

  function placeBomb(state) {
    const free = hazardCells(state);
    if (!free.length) return null;
    const cell = free[Math.floor(nextRandom(state) * free.length)];
    state.cells[cell] = { id: state.nextId++, color: null, type: "bomb", core: false, fuse: state.bombCfg.fuse };
    return cell;
  }

  /** Give `count` of the freshly placed cores one layer of armour. */
  /**
   * The arena's field: fill the empty cells up to `share` of the field with
   * random balls (some of them cores), never so that a ball is already part
   * of a ready group (both players get no free blasts). Returns the new cells.
   */
  const ARENA_CORE_SHARE = 0.12;
  const ARENA_PAIRS = 0.6;
  /** The list in a random order (the state's own random numbers: replays stay the same). */
  function shuffle(state, list) {
    for (let k = list.length - 1; k > 0; k--) {
      const j = Math.floor(nextRandom(state) * (k + 1));
      [list[k], list[j]] = [list[j], list[k]];
    }
    return list;
  }
  function arenaFill(state, share) {
    const n = state.size;
    const want = Math.round(n * n * share);
    const filled = () => state.cells.filter(Boolean).length;
    const free = shuffle(state, emptyCells(state));
    const placed = [];
    for (const i of free) {
      if (filled() >= want) break;
      // a little help for the blasts: most new balls sit beside one of their colour (a pair, never three)
      const nbColors = neighbors(n, i).map((j) => state.cells[j] && !isBlocker(state.cells[j]) && state.cells[j].color).filter(Boolean);
      const colors = shuffle(state, [...state.colors]);
      if (nbColors.length && nextRandom(state) < ARENA_PAIRS) colors.sort((x, y) => nbColors.includes(y) - nbColors.includes(x));
      const core = nextRandom(state) < ARENA_CORE_SHARE;
      for (const color of colors) {
        state.cells[i] = { id: state.nextId++, color, type: "normal", core };
        if (findGroup(state.cells, i).cells.length < MIN_GROUP) {
          placed.push(i);
          break;
        }
        state.cells[i] = null;
      }
    }
    return placed;
  }

  /** The arena between turns: more than `share` full (misses pile balls up)? Random balls fall away (cores last). */
  function arenaTrim(state, share) {
    const want = Math.round(state.size * state.size * share);
    const balls = shuffle(state, state.cells.map((c, i) => (c && !isBlocker(c) ? i : -1)).filter((i) => i >= 0));
    balls.sort((x, y) => Boolean(state.cells[x].core) - Boolean(state.cells[y].core));
    const gone = [];
    while (balls.length && state.cells.filter(Boolean).length > want) {
      const i = balls.shift();
      gone.push({ index: i, ball: state.cells[i] });
      state.cells[i] = null;
    }
    return gone;
  }

  /**
   * The arena at the start of a turn: at least `min` launchers can blow
   * something up (their front ball takes a colour that completes a pair where
   * it lands). The same for both players; the rest is up to them.
   */
  function arenaPrime(state, min) {
    const clearable = (i) => {
      const plan = planShot(state, i);
      return plan.ok && plan.outcome && plan.outcome.clear.length > 0;
    };
    let count = state.feeds.filter((_, i) => clearable(i)).length;
    for (const i of shuffle(state, state.feeds.map((_, i) => i))) {
      if (count >= min) break;
      const feed = state.feeds[i];
      const front = feed.queue[0];
      if (feed.closed || !front || front.type !== "normal" || clearable(i)) continue;
      for (const color of shuffle(state, [...state.colors])) {
        feed.queue[0] = { ...front, id: state.nextId++, color };
        if (clearable(i)) {
          count += 1;
          break;
        }
        feed.queue[0] = front;
      }
    }
    return count;
  }

  /**
   * Ice (sector 5): some balls and cores are frozen in `layers` of ice. A
   * frozen ball matches nothing; every shot that blows up a ball beside it
   * (or catches it in a nova's blast) chips one layer off; with no ice left
   * it is an ordinary ball (or core) again. `share` of the placed balls freeze.
   */
  function freeze(state, placed, ice) {
    if (!ice) return;
    const pool = placed.filter((p) => !p.ball.armor);
    const count = Math.round(pool.length * ice.share);
    for (let k = 0; k < count && pool.length; k++) {
      const pick = pool.splice(Math.floor(nextRandom(state) * pool.length), 1)[0];
      state.cells[pick.index] = { ...pick.ball, ice: ice.layers };
      pick.ball = state.cells[pick.index];
    }
  }

  function armorUp(state, placed, count) {
    if (!count) return;
    const cores = placed.filter((p) => p.ball.core);
    for (let k = 0; k < Math.min(count, cores.length); k++) {
      const pick = cores.splice(Math.floor(nextRandom(state) * cores.length), 1)[0];
      state.cells[pick.index] = { ...pick.ball, armor: 1 };
      pick.ball = state.cells[pick.index];
    }
  }

  /**
   * Hand-drawn layouts. One string per row:
   *   R B Y P G  core stars (ember, azure, sol, nebula, aurora)
   *   r b y p g  ordinary balls of those colours
   *   #          metal block (stops shots, never breaks)
   *   o          asteroid (stops shots, breaks when a ball explodes next to it)
   *   .          empty
   */
  const COLOR_OF = { r: "ember", b: "azure", y: "sol", p: "nebula", g: "aurora" };

  function placeMap(state, rows) {
    const n = state.size;
    rows.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const i = r * n + c;
        if (ch === "#") state.cells[i] = { id: state.nextId++, color: null, type: "metal", core: false };
        else if (ch === "o") state.cells[i] = { id: state.nextId++, color: null, type: "stone", core: false };
        // (designed puzzles) a rainbow waiting on the field; a Nova with a fuse: it goes off when a group clears right beside it (or a blast catches it)
        else if (ch === "*") state.cells[i] = makeBall(state, RAINBOW, RAINBOW);
        else if (ch === "@") state.cells[i] = { ...makeBall(state, null, "nova"), fuse: true };
        else if (COLOR_OF[ch.toLowerCase()]) {
          state.cells[i] = makeBall(state, COLOR_OF[ch.toLowerCase()], "normal", ch !== ch.toLowerCase());
        }
      });
    });
  }

  /** Cells right behind the launchers: new waves keep them free. */
  function entryCells(state) {
    const n = state.size;
    return new Set(state.feeds.map((f) => {
      const [r, c] = entryCell(n, f.side, f.line);
      return r * n + c;
    }));
  }

  /** Ball objects are never mutated, so a shallow copy of the containers is enough. */
  function cloneState(state) {
    return {
      ...state,
      boss: state.boss && {
        ...state.boss,
        next: state.boss.next && { ...state.boss.next },
        squares: (state.boss.squares || []).slice(),
        crews: state.boss.crews.map((c) => ({ ...c })),
      },
      goo: state.goo && { ...state.goo, next: state.goo.next.map((t) => ({ ...t })) },
      cells: state.cells.slice(),
      stock: { ...state.stock },
      mined: { ...state.mined },
      mines: state.mines.slice(),
      feeds: state.feeds.map((f) => ({ ...f, queue: f.queue.slice() })),
    };
  }

  function emptyCells(state) {
    const out = [];
    for (let i = 0; i < state.cells.length; i++) if (!state.cells[i]) out.push(i);
    return out;
  }

  /** Balls on the field (boss cells and stones are not balls). */
  function ballCount(state) {
    let k = 0;
    for (const cell of state.cells) if (cell && !isBlocker(cell)) k++;
    return k;
  }

  /** Core balls are the level's own stars: destroying all of them wins. */
  function coreCount(state) {
    let k = 0;
    for (const cell of state.cells) if (cell && cell.core) k++;
    return k;
  }

  function canFire(state, feedIndex) {
    const feed = state.feeds[feedIndex];
    if (feed.closed) return false;
    const [r, c] = entryCell(state.size, feed.side, feed.line);
    const cell = state.cells[r * state.size + c];
    if (state.armed && (state.armed.type === "laser" || state.armed.type === "blast")) return !cell || !SOLID.has(cell.type);
    return !cell;
  }

  function hasValidShot(state) {
    return state.feeds.some((_, i) => canFire(state, i));
  }

  // ---------- shots ----------

  /**
   * Describe exactly what firing a feed would do, without changing state.
   * Used both for the live preview and for applying the shot.
   */
  function planShot(state, feedIndex) {
    const n = state.size;
    const at = (r, c) => state.cells[r * n + c];
    const feed = state.feeds[feedIndex];
    if (!feed) return { ok: false, reason: "missing", feedIndex };
    if (state.status !== "playing") return { ok: false, reason: "ended", feedIndex };
    if (feed.closed) return { ok: false, reason: "closed", feedIndex };
    // a special from the hold takes the colour of the launcher ball it replaces
    const armed = state.armed ? { ...state.armed, color: state.armed.color || feed.queue[0].color } : null;
    // a fire ball flies as a red ball (what it sets alight happened before the shot: see ignite)
    const ball = armed && armed.type === "fire" ? { ...armed, type: "normal", color: fireColor(state) } : armed || feed.queue[0];
    const [dr, dc] = STEP[feed.side];
    let [r, c] = entryCell(n, feed.side, feed.line);
    if (ball.type === "laser" || ball.type === "blast") return planLaser(state, feedIndex, feed, ball);
    if (ball.type === "tblast") return planTBlast(state, feedIndex, feed, ball);
    if (at(r, c)) return { ok: false, reason: "blocked", feedIndex, entry: r * n + c };

    const path = [r * n + c];
    while (inBounds(n, r + dr, c + dc) && !at(r + dr, c + dc)) {
      r += dr;
      c += dc;
      path.push(r * n + c);
    }
    const landing = r * n + c;

    let chain = [];
    let push = null;
    if (state.impulse && inBounds(n, r + dr, c + dc)) {
      let cr = r + dr;
      let cc = c + dc;
      chain.push(cr * n + cc);
      while (inBounds(n, cr + dr, cc + dc) && at(cr + dr, cc + dc)) {
        cr += dr;
        cc += dc;
        chain.push(cr * n + cc);
      }
      if (inBounds(n, cr + dr, cc + dc)) {
        let pr = cr + dr;
        let pc = cc + dc;
        const pushPath = [pr * n + pc];
        while (inBounds(n, pr + dr, pc + dc) && !at(pr + dr, pc + dc)) {
          pr += dr;
          pc += dc;
          pushPath.push(pr * n + pc);
        }
        const knocked = at(cr, cc);
        push = { ballId: knocked.id, ballColor: knocked.color, from: cr * n + cc, to: pr * n + pc, path: pushPath };
      }
    }

    const after = state.cells.slice();
    // a mine: the ball is lost where it stops, nothing else happens
    const mine = state.mines.includes(landing);
    if (!mine) after[landing] = ball;
    // Stars' white ball: where it stops, everything around it turns to light
    // (balls, cores, black putty, black anomalies, the devourer's holes); light
    // waits until a rainbow touches it, then all of it that touches goes off
    const lit = !mine && ball.type === "white" ? paintLight(after, landing, { freeze: Boolean(state.monster || state.tentacle) }) : null;
    // the black ship's black ball: the balls round it (3×3) turn to black putty
    const ink = !mine && ball.type === "black" ? paintBlack(after, landing, state) : null;
    const moved = mine ? [] : [{ index: landing, source: "shot" }];
    if (push) {
      after[push.to] = after[push.from];
      after[push.from] = null;
      moved.push({ index: push.to, source: "push" });
    }
    let outcome = resolveBoard(after, moved);
    // a black anomaly ahead swallows the ball, unless it completes a group right there
    const ahead = inBounds(n, r + dr, c + dc) ? at(r + dr, c + dc) : null;
    const swallow = !mine && !push && ahead && ahead.type === "anomaly" && !outcome.clear.includes(landing) ? (r + dr) * n + (c + dc) : null;
    if (swallow !== null) {
      after[landing] = null;
      outcome = resolveBoard(after, []);
    }
    const impact = bossImpact(state, after, outcome);

    return {
      ok: true,
      feedIndex,
      side: feed.side,
      line: feed.line,
      ball,
      path,
      landing,
      chain,
      absorbed: chain.length > 0 && !push,
      push,
      mine,
      swallow,
      lit,
      ink,
      after,
      outcome,
      impact,
    };
  }

  /** The colour of fire: red when the level has it, else its first colour. */
  function fireColor(state) {
    return state.colors.includes("ember") ? "ember" : state.colors[0];
  }
  /**
   * The Fire Spear's fire ball, before it is shot: a share of the coloured
   * balls on the field (cores too; not those already red), picked at random,
   * turn red. Returns the cells to set alight, in order (nothing is changed:
   * the game turns them one by one, see burnCell).
   */
  function ignitePick(state, share = FIRE_SHARE) {
    const red = fireColor(state);
    const cells = [];
    state.cells.forEach((c, i) => {
      if (c && c.type === "normal" && c.color && c.color !== red && c.color !== RAINBOW) cells.push(i);
    });
    const want = Math.max(1, Math.round(cells.length * share));
    for (let k = cells.length - 1; k > 0; k--) {
      const j = Math.floor(nextRandom(state) * (k + 1));
      [cells[k], cells[j]] = [cells[j], cells[k]];
    }
    return cells.slice(0, Math.min(want, cells.length));
  }
  function burnCell(state, index) {
    const c = state.cells[index];
    if (!c || c.type !== "normal") return null;
    state.cells[index] = { ...c, color: fireColor(state) };
    return state.cells[index];
  }

  /**
   * A T-blast (Rex's ball, the laser's opposite): it flies like any ball,
   * and where it stops (against a ball, or the far wall) it destroys the
   * whole line across its flight there, both ways, until something solid. Shot
   * from below it draws a T: its flight the stem, the line it wipes the bar.
   * The ball itself is gone in the blast.
   */
  function planTBlast(state, feedIndex, feed, ball) {
    const n = state.size;
    const [dr, dc] = STEP[feed.side];
    let [r, c] = entryCell(n, feed.side, feed.line);
    if (state.cells[r * n + c]) return { ok: false, reason: "blocked", feedIndex, entry: r * n + c };
    const path = [r * n + c];
    while (inBounds(n, r + dr, c + dc) && !state.cells[(r + dr) * n + c + dc]) {
      r += dr;
      c += dc;
      path.push(r * n + c);
    }
    const landing = r * n + c;
    // the line it bursts along: through what it hit, if that can burst (a ball);
    // against the wall or something that won't burst, the line where it stopped
    const nr = r + dr;
    const nc = c + dc;
    const hitCell = inBounds(n, nr, nc) ? state.cells[nr * n + nc] : null;
    const [hr, hc] = hitCell && !SOLID.has(hitCell.type) && !isBlocker(hitCell) ? [nr, nc] : [r, c];
    const [ar, ac] = [dc, dr]; // across the flight
    const cross = [hr * n + hc];
    for (const sgn of [1, -1]) {
      let [cr, cc] = [hr + sgn * ar, hc + sgn * ac];
      while (inBounds(n, cr, cc)) {
        const cell = state.cells[cr * n + cc];
        if (cell && SOLID.has(cell.type)) break;
        cross.push(cr * n + cc);
        cr += sgn * ar;
        cc += sgn * ac;
      }
    }
    const clear = cross.filter((i) => state.cells[i] && !isBlocker(state.cells[i]));
    const outcome = { groups: [], clear, effect: [...clear], triggered: [] };
    const after = state.cells.slice();
    const impact = bossImpact(state, after, outcome);
    const stones = new Set(impact.stones);
    for (const i of cross) if (state.cells[i] && BREAKABLE.has(state.cells[i].type)) stones.add(i);
    return {
      burnt: cross.filter((i) => isGoo(state.cells[i])),
      ok: true,
      feedIndex,
      side: feed.side,
      line: feed.line,
      ball,
      tblast: true,
      cross,
      path,
      landing,
      chain: [],
      absorbed: false,
      push: null,
      mine: false,
      after,
      outcome,
      impact: { ...impact, stones: [...stones] },
    };
  }

  /** A laser: the whole line, everything on it destroyed, until something solid. */
  function planLaser(state, feedIndex, feed, ball) {
    const n = state.size;
    const [dr, dc] = STEP[feed.side];
    let [r, c] = entryCell(n, feed.side, feed.line);
    const line = [];
    while (inBounds(n, r, c)) {
      const cell = state.cells[r * n + c];
      if (cell && SOLID.has(cell.type)) break;
      line.push(r * n + c);
      r += dr;
      c += dc;
    }
    if (!line.length) return { ok: false, reason: "blocked", feedIndex, entry: entryCell(n, feed.side, feed.line) };
    // the pirate king's blast ball: it flies like a laser, and all along its way it blows up the cell on
    // each side as well (a lane three cells wide); walls and other solid things beside it stand
    const wide = ball.type === "blast";
    const beside = [];
    if (wide) {
      for (const i of line) {
        const lr = Math.floor(i / n);
        const lc = i % n;
        for (const s of [-1, 1]) {
          const rr = lr + (dr ? 0 : s);
          const cc = lc + (dr ? s : 0);
          if (inBounds(n, rr, cc)) beside.push(rr * n + cc);
        }
      }
    }
    const lane = wide ? [...line, ...beside] : line;
    const clear = lane.filter((i) => state.cells[i] && !isBlocker(state.cells[i]));
    const outcome = { groups: [], clear, effect: [...clear], triggered: [] };
    const after = state.cells.slice();
    const impact = bossImpact(state, after, outcome);
    const stones = new Set(impact.stones);
    for (const i of lane) if (state.cells[i] && BREAKABLE.has(state.cells[i].type)) stones.add(i);
    // the putty in its way is burnt away, the whole line of it
    const burnt = lane.filter((i) => isGoo(state.cells[i]));
    return {
      burnt,
      ok: true,
      feedIndex,
      side: feed.side,
      line: feed.line,
      ball,
      laser: true,
      wide,
      path: line,
      landing: line[line.length - 1],
      chain: [],
      absorbed: false,
      push: null,
      mine: false,
      after,
      outcome,
      impact: { ...impact, stones: [...stones] },
    };
  }

  /** Seconds a clear adds to the time bar (before capping). */
  function timeGainFor(outcome, combo) {
    let base = 0;
    for (const g of outcome.groups) base += TIME.group(g.cells.length);
    base += outcome.effect.length * TIME.effect;
    if (!outcome.groups.length && outcome.triggered.length) base += 2; // a nova on its own
    const mult = Math.min(TIME.comboMax, 1 + (combo - 1) * TIME.comboStep);
    return base * mult;
  }

  /**
   * Fire a feed. Mutates state and returns a description of what happened
   * (for animation, sound and scoring feedback).
   */
  /** A new wave in a room counted in moves: its moves are added (and told). */
  function waveMovesFor(state) {
    if (state.mode !== "puzzle") return 0;
    const n = (state.waveMoves || 0) + (state.waveMoves ? state.sandsMoves || 0 : 0);
    state.shotsLeft += n;
    return n;
  }

  function fire(state, feedIndex) {
    const plan = planShot(state, feedIndex);
    if (!plan.ok) return { ok: false, plan };

    const coreColors = () => new Set(state.cells.filter((c) => c && c.core).map((c) => c.color));
    const coloursBefore = state.boss ? new Set() : coreColors();
    const feed = state.feeds[feedIndex];
    // a bank rainbow takes the place of the launcher's ball: that ball is
    // used up too, and the next one in the launcher moves forward
    const fromBank = Boolean(state.armed);
    state.armed = null;
    feed.queue.shift();
    topUpFeed(state, feed);

    state.cells = plan.after.slice();
    state.shotsUsed += 1;
    // a light ball against the merchant: his next black ball comes angry
    if (state.blackShots && plan.ball && plan.ball.type === "white") state.blackShots.light = true;
    if (state.mode === "puzzle") state.shotsLeft -= 1;
    // the dark room: a rainbow shot gives its move back, and more
    if (state.mode === "puzzle" && state.rainbowMoves && isRainbow(plan.ball)) state.shotsLeft += state.rainbowMoves;

    const { groups, clear, effect, triggered } = plan.outcome;
    const cleared = [];
    const cracked = [];
    const thawed = []; // frozen balls that lost a layer of ice this shot
    const arenaLoot = []; // the arena: specials this shot earned (for the shooter's slot)
    let gained = 0;
    let timeGained = 0;
    let coresHit = 0; // cores destroyed by this shot
    let mult = { streak: 1, cores: 1 };
    const golden = state.mode === "timed" && state.overflow > 1 && state.time > state.timeMax;
    let mineHit = null;
    let coins = 0;
    let gems = 0;
    const forged = [];
    const stored = []; // specials that flew straight into the ship's hold

    if (plan.mine) {
      // the ball is gone, the mine goes off and moves elsewhere
      state.combo = 0;
      if (state.mode === "timed") state.time = Math.max(0, state.time - TIME.mine);
      state.mines = state.mines.filter((m) => m !== plan.landing);
      const to = addMine(state, [plan.landing]);
      mineHit = { index: plan.landing, to, penalty: TIME.mine };
    } else if (clear.length) {
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      let base = 0;
      for (const g of groups) {
        const value = g.cells.length * SCORE.ball;
        base += g.source === "push" ? value * (1 + SCORE.impulseBonus) : value;
      }
      base += effect.length * SCORE.effect;

      // explode: armoured cores only crack, frozen balls (a nova's blast) only lose a layer of ice
      for (const i of clear) {
        const ball = state.cells[i];
        if (ball.ice > 0) {
          state.cells[i] = { ...ball, ice: ball.ice - 1 };
          thawed.push({ index: i, ball: state.cells[i] });
          continue;
        }
        if (ball.core && ball.armor > 0) {
          state.cells[i] = { ...ball, armor: ball.armor - 1 };
          cracked.push({ index: i, ball: state.cells[i], from: ball });
          base += SCORE.crack;
          continue;
        }
        if (ball.core) coresHit += 1;
        cleared.push({ index: i, ball, byEffect: effect.includes(i) });
        state.cells[i] = null;
      }
      // ice beside a blast chips (once per shot for each frozen ball)
      const chipped = new Set(thawed.map((t) => t.index));
      for (const c of cleared) {
        for (const nb of neighbors(state.size, c.index)) {
          const cell = state.cells[nb];
          if (!cell || !(cell.ice > 0) || chipped.has(nb)) continue;
          chipped.add(nb);
          state.cells[nb] = { ...cell, ice: cell.ice - 1 };
          thawed.push({ index: nb, ball: state.cells[nb] });
        }
      }
      mult = multipliers(state.combo, coresHit);
      gained = Math.round(base * mult.streak * mult.cores * (golden ? TIME.gold : 1));
      state.score += gained;

      if (state.mode === "timed" && state.refill) {
        timeGained += addTime(state, (timeGainFor(plan.outcome, state.combo) + TIME.multiCore(coresHit)) * state.gain);
      }

      if (state.rewards) {
        coins += coresHit * LOOT.core;
        const multi = LOOT.multiCore(coresHit);
        coins += multi.coins;
        gems += multi.gems;
        if (state.combo >= STREAK_FROM) coins += LOOT.streak;

        // rewards: the first into the launcher that fired, the rest elsewhere
        const big = groups.reduce((m, g) => (g.cells.length > m.length ? g.cells : m), []);
        const biggest = big.length;
        const straight = straightRun(big, state.size) >= 4;
        const loads = rewardsFor(biggest, { laser: state.laserOn, tblast: state.tblastOn, white: state.whiteOn, black: state.blackOn, blast: state.blastOn, chain: state.chainOn, straight });
        // on a ship that carries Novas, two cores in one shot give one (not a Nova's own blast);
        // the Fire Spear carries fire balls in their place: two cores give a fire ball
        // (Stars: a white ball also from a big group, 5+ or 4 in a line, as the others' lasers)
        if (state.whiteOn && coresHit >= 2 && !triggered.length && !loads.includes("white")) loads.push("white");
        else if (state.novaOn && state.coreNova && coresHit >= 2 && !triggered.length) loads.push("nova");
        // (the fire ball also comes from a big group of 5 or more)
        else if (state.fireOn && (coresHit >= 2 || biggest >= 5) && !triggered.length) loads.push("fire");
        // a dark anomaly room: a group a rainbow joins out of two colours (2+2) forges a black ball, the dark's own
        if (state.dark && groups.some((g) => (g.colors || 1) >= 2 && g.cells.length >= 4) && !loads.includes("black")) loads.push("black");
        if (state.mode === "timed" && state.combo >= STREAK_FROM && waitingRainbows(state) + loads.filter((t) => t === RAINBOW).length < STREAK_RAINBOW_CAP) {
          loads.push("streak");
        }
        const used = new Set();
        const anchor = groups[0] ? groups[0].origin : plan.landing;
        loads.forEach((type, k) => {
          const kind0 = type === "streak" ? RAINBOW : type;
          // the arena: a special earned waits beside the shooter's clock (the game decides whose slot)
          if (state.arena) {
            if (type !== "streak") arenaLoot.push(kind0);
            return;
          }
          if (state.holdCap) {
            const carried = state.stock[kind0] + (state.armed && state.armed.type === kind0 ? 1 : 0);
            if (carried < (state.holdCap[kind0] || 0)) {
              state.stock[kind0] += 1;
              stored.push({ type: kind0, index: anchor, streak: type === "streak" });
              return;
            }
          }
          const target = k === 0 && type !== "streak" ? feedIndex : pickRewardFeed(state, used, feedIndex);
          if (target === null) return;
          used.add(target);
          const kind = type === "streak" ? RAINBOW : type;
          const holder = state.feeds[target];
          const special = {
            id: state.nextId++,
            color: kind === RAINBOW ? RAINBOW : holder.queue[0].color,
            type: kind,
            core: false,
          };
          holder.queue[0] = special;
          forged.push({ feedIndex: target, ball: special, groupSize: biggest, streak: type === "streak" });
        });
      }
    } else {
      state.combo = 0;
    }

    const boss = resolveBoss(state, plan.impact);
    // a black ball in a room with no putty of its own: from now on it has some, and it is hungry
    if (plan.ink && plan.ink.length && !state.goo) {
      const area = state.size * state.size;
      state.goo = { max: Math.round(area * 0.75), waveAdd: 0, next: [], every: BLACK_EVERY, baseEvery: BLACK_EVERY, timer: BLACK_EVERY, takes: BLACK_TAKES };
    }
    if (plan.ink && plan.ink.length) {
      state.goo.every = Math.min(state.goo.every, BLACK_EVERY);
      state.goo.takes = Math.max(state.goo.takes || 0, BLACK_TAKES);
      state.blackLoose = true;
    }
    const goo = state.goo ? resolveGoo(state, cleared, triggered, plan.burnt || []) : null;
    const ink = plan.ink || null;
    if (goo && goo.bitten.length) {
      state.score += goo.bitten.length * SCORE.bossHit;
      gained += goo.bitten.length * SCORE.bossHit;
      if (state.mode === "timed" && state.refill) timeGained += addTime(state, goo.bitten.length * TIME.bossHit * 0.5);
    }
    if (boss.holes.length || boss.hits) {
      const bites = boss.holes.length + boss.hits;
      state.score += bites * SCORE.bossHit;
      gained += bites * SCORE.bossHit;
      if (state.mode === "timed" && state.refill) timeGained += addTime(state, bites * TIME.bossHit);
    }

    // trap hazards: the time bomb ticks, mines creep
    let bomb = null;
    const defused = boss.stones.find((st) => st.cell.type === "bomb");
    if (defused) {
      const bonus = SCORE.defuse * mult.streak;
      state.score += bonus;
      gained += bonus;
      // (and the time it would have taken comes the other way: defused, it gives as much as it would have cost)
      const plus = state.mode === "timed" ? addTime(state, TIME.bomb) : 0;
      timeGained += plus;
      bomb = { defused: defused.index, bonus, time: plus };
      state.bombWait = state.bombCfg.every;
    } else if (state.bombCfg) {
      const at = state.cells.findIndex((c) => c && c.type === "bomb");
      if (at >= 0) {
        const fuse = state.cells[at].fuse - 1;
        if (fuse <= 0) {
          state.cells[at] = null;
          if (state.mode === "timed") state.time = Math.max(0, state.time - TIME.bomb);
          bomb = { exploded: at, penalty: TIME.bomb };
          state.bombWait = state.bombCfg.every;
        } else {
          state.cells[at] = { ...state.cells[at], fuse };
          bomb = { ticking: at, fuse };
        }
      } else if (--state.bombWait <= 0) {
        const cell = placeBomb(state);
        if (cell !== null) bomb = { placed: cell, fuse: state.bombCfg.fuse };
      }
    }
    // mining: every broken ore rock pays out
    let ore = null;
    const oreBroken = boss.stones.filter((st) => st.cell.type === "ore");
    if (oreBroken.length && state.mining) {
      let oreCoins = 0;
      let oreGems = 0;
      const specials = []; // { index, kind }
      const kinds = state.mining.kinds || [];
      for (const st of oreBroken) {
        oreCoins += state.mining.coin * mult.streak;
        if (!st.cell.rich) continue;
        // a rich vein: a gem, a charged special, or just coins
        const roll = nextRandom(state);
        if (roll < state.mining.gemChance) oreGems += 1;
        else if (kinds.length && roll < state.mining.gemChance + (state.mining.specialChance || 0)) {
          const kind = kinds[Math.floor(nextRandom(state) * kinds.length)];
          state.mined[kind] += 1;
          specials.push({ index: st.index, kind });
        }
      }
      coins += oreCoins;
      gems += oreGems;
      ore = { broken: oreBroken.map((st) => st.index), coins: oreCoins, gems: oreGems, specials };
    }
    const locksBroken = boss.stones.filter((st) => st.cell.type === "lock").map((st) => st.index);
    // the chase: caught → he loses a life and pops up elsewhere; missed → every few shots he hops
    let runner = null;
    if (state.runner) {
      const r = state.runner;
      if (cleared.some((c) => c.ball.runner)) {
        const left = r.left - 1;
        state.runner = { ...r, left, timer: r.every };
        runner = { caught: cleared.find((c) => c.ball.runner).index, left, to: left > 0 ? placeRunner(state) : null };
      } else if (r.timer <= 1) {
        const from = state.cells.findIndex((c) => c && c.runner);
        state.runner = { ...r, timer: r.every };
        runner = { from, to: from >= 0 ? placeRunner(state, from) : null };
      } else {
        state.runner = { ...r, timer: r.timer - 1 };
      }
    }
    // a colour whose last core just went (while others remain) is finished
    const left = coreColors();
    const finished = left.size ? [...coloursBefore].filter((c) => !left.has(c)) : [];
    let minesMoved = [];
    if (state.mineDrift && state.mines.length && --state.mineTimer <= 0) {
      minesMoved = driftMines(state);
      state.mineTimer = state.mineDrift;
    }


    let wave = null;
    let lockWave = null;
    let ripened = [];
    const lost = (state.boss && !["builder", "goo", "crystal", "eye"].includes(state.boss.kind) && holeCells(state).length >= state.boss.max) || (state.goo && gooCells(state).length >= state.goo.max);
    if (lost) {
      state.status = "lost";
      state.endReason = "devoured";
    } else if (state.locks && !state.cells.some((c) => c && c.type === "lock")) {
      // the treasure chest room: every lock of the wave is broken; the last wave opens the chest
      if (state.lockWave < state.lockWaves) {
        state.lockWave += 1;
        placeLocks(state, state.locks);
        lockWave = { number: state.lockWave, cells: state.cells.map((c, i) => (c && c.type === "lock" ? i : -1)).filter((i) => i >= 0), moves: waveMovesFor(state) };
      } else state.status = "won";
    } else if (state.anomalies) {
      // a black anomaly room: every anomaly gone wins; the moves are counted
      if (!state.cells.some((c) => c && c.type === "anomaly")) state.status = "won";
      else if (state.mode === "puzzle" && state.shotsLeft <= 0) {
        state.status = "lost";
        state.endReason = "shots";
      } else if (!hasValidShot(state)) {
        state.status = "lost";
        state.endReason = "blocked";
      }
    } else if (state.relics) {
      // the wreck: only the relic stones count
      if (!state.cells.some((c) => c && c.type === "relic")) state.status = "won";
      else if (state.mode === "puzzle" && state.shotsLeft <= 0) {
        state.status = "lost";
        state.endReason = "shots";
      } else if (!hasValidShot(state)) {
        state.status = "lost";
        state.endReason = "blocked";
      }
    } else if (state.mining) {
      // broken ore is not replaced (except in a gift room, `oreRefill`): a run ends
      // when the clock runs out or the rock is all dug
      let left = state.cells.filter((c) => c && c.type === "ore").length;
      if (state.oreRefill && left < state.mining.ore) {
        const fresh = placeOre(state, state.mining.ore - left);
        left += fresh.length;
        if (ore) ore.fresh = fresh;
        else ore = { broken: [], coins: 0, gems: 0, specials: [], fresh };
      }
      if (!left && !state.locks) {
        state.status = "lost";
        state.endReason = "dug";
      } else if (state.mode === "timed" && state.time <= 0) {
        state.status = "lost";
        state.endReason = "time";
      } else if (state.mode === "puzzle" && state.shotsLeft <= 0) {
        // a chest room without a clock: the moves ran out
        state.status = "lost";
        state.endReason = "shots";
      } else if (!hasValidShot(state)) {
        state.status = "lost";
        state.endReason = "blocked";
      }
    } else if (state.scoreGoal && state.score >= state.scoreGoal) {
      // a trap room: enough points to break out
      state.status = "won";
    } else if (state.arena) {
      // the arena never ends by itself: the game counts the turns, the misses and the clocks
    } else if (!state.boss && coreCount(state) === 0 && state.wave < state.waves) {
      // next wave: new cores warp in on free cells (never right at an entry)
      state.wave += 1;
      if (state.escalate) {
        state.drain += state.escalate;
        state.waveBalls += 1;
      }
      const cells = placeBalls(state, state.waveBalls, true, new Set([...entryCells(state), ...state.mines]));
      armorUp(state, cells, state.armored);
      freeze(state, cells, state.ice);
      state.coreTotal = coreCount(state);
      wave = { number: state.wave, of: state.waves, cells, moves: waveMovesFor(state) };
      // the crack: new putty comes with the cores
      if (state.goo && state.goo.waveAdd) wave.goo = gooWave(state).map((index) => ({ index, cell: state.cells[index] }));
      if (state.mode === "timed" && state.refill) {
        timeGained += addTime(state, TIME.wave + cells.length * TIME.waveCore);
      }
      if (state.mode === "timed" && state.sands) {
        wave.sands = addTime(state, state.timeMax * state.sands);
        timeGained += wave.sands;
      }
      if (!hasValidShot(state)) {
        state.status = "lost";
        state.endReason = "blocked";
      }
    } else if ((state.boss ? state.boss.defeated : state.clearAll ? !state.cells.some((c) => c && c.type === "normal") : coreCount(state) === 0) && !(state.gooMustDie && state.goo && gooCells(state).length)) {
      state.status = "won";
      state.perfect = ballCount(state) === 0;
      state.winBonus =
        (state.mode === "puzzle" ? state.shotsLeft * SCORE.shotLeft : Math.ceil(state.time) * SCORE.secondLeft) +
        (state.perfect ? SCORE.perfect : 0);
      state.score += state.winBonus;
      if (state.rewards) {
        coins += LOOT.win;
        if (state.perfect) {
          coins += LOOT.perfect.coins;
          gems += LOOT.perfect.gems;
        }
        if (state.boss) {
          coins += LOOT.boss.coins;
          gems += LOOT.boss.gems;
        }
        state.stockGain = specialsLeft(state);
      }
    } else if (state.mode === "timed" && state.time <= 0 && !fireCapsule(state)) {
      state.status = "lost";
      state.endReason = "time";
    } else if (state.mode === "puzzle" && state.shotsLeft <= 0) {
      state.status = "lost";
      state.endReason = "shots";
    } else if (!hasValidShot(state) && !state.finale) {
      // (the last boss's field blocked: not an end; the game cuts a way through, see game.js finaleUnblock)
      state.status = "lost";
      state.endReason = "blocked";
    }

    if (golden) {
      coins *= TIME.gold;
      gems *= TIME.gold;
    }
    if (state.ripen && state.status === "playing" && !wave) ripened = ripen(state, plan);
    let debris = [];
    // (junk comes only for the shots that blast nothing: while we keep blasting, the field stays ours)
    if (state.debris && state.status === "playing" && !cleared.length && !triggered.length && --state.debrisTimer <= 0) {
      debris = placeBalls(state, state.debris.count, false, new Set([...entryCells(state), ...state.mines]));
      state.debrisTimer = state.debris.every;
      if (!hasValidShot(state)) {
        state.status = "lost";
        state.endReason = "blocked";
      }
    }
    state.coins += coins;
    state.gems += gems;

    return {
      ok: true,
      plan,
      cleared,
      cracked,
      thawed,
      arenaLoot,
      coresHit,
      coins,
      gems,
      fromBank,
      triggered,
      forged,
      stored,
      gained,
      timeGained,
      combo: state.combo,
      impulseClear: groups.some((g) => g.source === "push"),
      boss,
      goo,
      ink,
      wave,
      lockWave,
      ripened,
      mult,
      golden,
      mine: mineHit,
      bomb,
      debris,
      finished, // colours whose cores just ran out: the balls behind the launchers switched
      ore,
      locksBroken,
      runner,
      laser: Boolean(plan.laser),
      tblast: Boolean(plan.tblast),
      minesMoved,
      multiColor: groups.reduce((m, g) => Math.max(m, g.colors || 0), 0),
      status: state.status,
    };
  }

  /** Rainbows waiting at the front of launchers. */
  function waitingRainbows(state) {
    return state.feeds.filter((f) => f.queue[0].type === RAINBOW).length;
  }

  /** Specials still on the field or at a launcher front: they go to the hold on a win. */
  function specialsLeft(state) {
    const out = { rainbow: 0, nova: 0, laser: 0, fire: 0, white: 0 };
    for (const f of state.feeds) if (out[f.queue[0].type] !== undefined) out[f.queue[0].type] += 1;
    for (const c of state.cells) if (c && c.type === RAINBOW) out.rainbow += 1;
    return out;
  }

  /**
   * A launcher to receive an extra reward: one holding an ordinary ball, not
   * already used this shot, preferring launchers that can fire right now.
   */
  function pickRewardFeed(state, used, exclude) {
    const open = [];
    const shut = [];
    state.feeds.forEach((f, i) => {
      if (i === exclude || used.has(i) || f.queue[0].type !== "normal") return;
      (canFire(state, i) ? open : shut).push(i);
    });
    const pool = open.length ? open : shut;
    return pool.length ? pool[Math.floor(nextRandom(state) * pool.length)] : null;
  }

  // ---------- bank ----------

  /** Take a special from the hold into the player's hand (the next shot fires it). */
  function armBank(state, type = RAINBOW) {
    if (state.armed || !(state.stock[type] > 0) || state.status !== "playing") return false;
    state.stock[type] -= 1;
    state.armed = { id: state.nextId++, color: type === RAINBOW ? RAINBOW : null, type, core: false };
    return true;
  }

  /** Put the special in hand back into the hold. */
  function disarmBank(state) {
    if (!state.armed) return false;
    state.stock[state.armed.type] += 1;
    state.armed = null;
    return true;
  }

  /**
   * Dangerous rooms (level def `ripen: k`): every ordinary ball that stays on
   * the field ages one step per shot; after k shots it becomes a core that
   * must be destroyed too. The ball just fired starts at 0.
   */
  function ripen(state, plan) {
    const turned = [];
    state.cells.forEach((c, i) => {
      if (!c || c.type !== "normal" || c.core || c.filler) return;
      const fresh = i === plan.landing && c.id === plan.ball.id;
      const age = fresh ? 0 : (c.age || 0) + 1;
      if (age >= state.ripen) {
        state.cells[i] = { id: state.nextId++, color: c.color, type: "normal", core: true };
        turned.push({ index: i, from: c, ball: state.cells[i] });
      } else {
        state.cells[i] = { ...c, age };
      }
    });
    if (turned.length) state.coreTotal += turned.length;
    return turned;
  }

  /**
   * Time capsule: when the bar runs out, a capsule (if one is loaded) refills
   * it by its share of the full bar, once per level. Returns true if it fired.
   */
  function fireCapsule(state) {
    if (!state.capsule) return false;
    state.capsuleFired = state.capsule;
    state.time = (state.timeMax * state.capsule) / 100;
    state.capsule = null;
    return true;
  }

  /** Timed mode: let `seconds` pass. Returns true if time just ran out. */
  function tick(state, seconds) {
    if (state.mode !== "timed" || state.status !== "playing") return false;
    state.time = Math.max(0, state.time - seconds * state.drain);
    // a diamond room: held out to the end, the diamond lights up
    if (state.time <= 0 && state.guard) {
      state.guard.held = true;
      state.status = "won";
      state.endReason = "held";
      return true;
    }
    if (state.time <= 0 && !fireCapsule(state)) {
      state.status = "lost";
      state.endReason = "time";
      return true;
    }
    return false;
  }

  return {
    gooTick,
    addGooEye,
    eyeCount,
    placeGooAt: (state, start) => {
      devourAll = Boolean(state.heroTentacle || state.finale || state.devourAll);
      const cells = placeGoo(state, start);
      pickGooTargets(state);
      return cells;
    },
    bossTick,
    MIN_GROUP,
    PALETTE,
    COLOR_OF,
    RAINBOW,
    STEP,
    SCORE,
    TIME,
    LOOT,
    multipliers,
    STREAK_FROM,
    STREAK_RAINBOW_CAP,
    rewardFor,
    rewardsFor,
    armBank,
    ignitePick,
    burnCell,
    arenaFill,
    arenaTrim,
    arenaPrime,
    fireColor,
    disarmBank,
    specialsLeft,
    entryCell,
    findGroup,
    collectGroup,
    blastArea,
    resolveBoard,
    createState,
    cloneState,
    ballCount,
    coreCount,
    isBlocker,
    holeCells,
    gooCells,
    canFire,
    hasValidShot,
    planShot,
    timeGainFor,
    fire,
    topUpFeed,
    tick,
    fireCapsule,
  };
});
