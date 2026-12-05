/*
 * Space Sliders — the star map.
 *
 * The timed voyage drawn sector by sector, climbing from the bottom of the
 * screen, each sector in its own colours (see src/data/levels.js for the
 * route model):
 *
 *   road      a few planets in a row
 *   fork      two branches side by side. The branch you choose leads to the
 *             villain's trap (a lock that fills with points); after breaking
 *             it you come back and fly the other branch onwards.
 *   boss      the sector's last planet
 *
 * Visited planets are lit, the ship waits at the next stop, planets further
 * on are misty, undecided branches stay in mist until chosen, and the sector
 * after the one reached lies hidden in fog. Pure DOM/SVG; the controller
 * supplies the progress and reacts to choices.
 */
(function (root) {
  "use strict";
  const T = (typeof SlidersI18n !== "undefined" ? SlidersI18n : require("../i18n.js")).t; // every text the player sees is tagged with T (see src/i18n.js)

  const SVG = "http://www.w3.org/2000/svg";
  const W = 360; // drawing width of a sector
  const STEP = 66; // vertical distance between rows
  const PAD = 50;
  const COL = { L: W * 0.25, R: W * 0.75 };
  /**
   * Which forks stand mirrored: their detour (the trap, the outpost, the mine)
   * off to the right and the boss road on the left. Fixed per fork, so the
   * map never shifts, but mixed, so the player cannot tell which way leads on.
   */
  const FLIP_FORKS = new Set(["1:f2", "2:f1", "2:f3", "4:f2", "5:f1", "6:f2", "6:f3", "7:f1", "8:f2", "9:f1", "9:f3"]);
  const forkCols = (f) => (FLIP_FORKS.has(f.id) ? { L: COL.R, R: COL.L, dir: -1 } : { L: COL.L, R: COL.R, dir: 1 });
  /** The police sector holds far more places (arena, chests, jail, cave, warehouse, bypass): its rows stand further apart. */
  const STRETCH = { 4: 1.5 };
  const rowStep = (s) => STEP * (STRETCH[s] || 1);

  function el(tag, attrs = {}, parent) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }

  /** A sector's sky: its nebula colours, deep and dark. Neighbours blend into each other. */
  const VOID = [6, 3, 26];
  function skyOf(sector) {
    const [a, , b] = sector.nebulae;
    return VOID.map((v, i) => Math.round(v + ((a[i] + b[i]) / 2 - v) * 0.3));
  }
  const mix = (a, b, t = 0.5) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c, a = 1) => `rgba(${c.join(",")},${a})`;

  /** A small seeded random (the same decoration for every player and every visit). */
  function seeded(n) {
    let h = (Math.imul(n + 7, 0x9e3779b9) ^ 0x85ebca6b) >>> 0;
    return () => {
      h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
      return h / 4294967296;
    };
  }

  /**
   * The user's map pictures (paths written out in full: the one-file build
   * inlines them). Planets fill 90% of their square, places most of theirs.
   */
  // keyed by name: the one-file build turns the paths into data, so a path cannot be searched by its name
  const PLANET_ART = {
    rock: "assets/map/planet-rock.webp",
    ice: "assets/map/planet-ice.webp",
    lava: "assets/map/planet-lava.webp",
    gas: "assets/map/planet-gas.webp",
    jungle: "assets/map/planet-jungle.webp",
    desert: "assets/map/planet-desert.webp",
    ocean: "assets/map/planet-ocean.webp",
    crystal: "assets/map/planet-crystal.webp",
    moon: "assets/map/planet-moon.webp",
    dead: "assets/map/planet-dead.webp",
    white: "assets/map/planet-white.webp",
  };
  /** The monster's target: a thin spinning ring with four ticks, and a dot (it blinks). */
  function targetPic(zoom, r) {
    const ring = el("g", { class: "target-ring" }, zoom);
    el("circle", { r, class: "target-line" }, ring);
    const a = r + 8;
    const b = r * 0.6;
    for (const [x1, y1, x2, y2] of [[0, -a, 0, -b], [0, b, 0, a], [-a, 0, -b, 0], [b, 0, a, 0]]) el("line", { x1, y1, x2, y2, class: "target-line" }, ring);
    el("circle", { r: r > 30 ? 4 : 3, class: "target-dot" }, zoom);
  }
  const PLACE_ART = {
    boss: "assets/map/place-boss.webp",
    chest: "assets/map/place-chest.webp",
    mine: "assets/map/place-mine.webp",
    station: "assets/map/place-station.webp",
    precinct: "assets/cast/parrot-badge.webp",
    arena: "assets/map/place-arena.webp",
    lightPortal: "assets/map/place-light-portal.webp",
    wreck: "assets/map/place-wreck.webp",
    anomaly: "assets/map/place-anomaly.webp",
    pirates: "assets/map/place-pirates.webp",
    // the pirate king's great base: a crescent, its planet sits in the hollow
    kingBase: "assets/map/king-base.webp",
    // Kais's golden ship, from above (nose up)
    kaiShip: "assets/ships/kai-top.webp",
    trap: "assets/map/place-trap.webp",
    temple: "assets/map/place-temple.webp",
    mineAnomaly: "assets/map/place-mine-anomaly.webp",
    outpostAnomaly: "assets/map/place-outpost-anomaly.webp",
    beam: "assets/map/light-beam.webp",
  };
  const NEBULA_ART = ["assets/map/decor-nebula-1.webp", "assets/map/decor-nebula-2.webp", "assets/map/decor-nebula-3.webp"];
  const ROCKS_ART = ["assets/map/decor-asteroids-1.webp", "assets/map/decor-asteroids-2.webp", "assets/map/decor-asteroids-3.webp", "assets/map/decor-asteroids-4.webp"];
  const COMET_ART = "assets/map/decor-comet.webp";
  const CLOUD_ART = ["assets/map/fog-1.webp", "assets/map/fog-2.webp", "assets/map/fog-3.webp"];
  const RIFT_ART = ["assets/map/rift-1.webp", "assets/map/rift-2.webp", "assets/map/rift-3.webp"];
  /** A picture centred on (0,0) of a group, `size` units across. */
  const PORTAL_ART = { portal: "assets/map/place-black-portal.webp", room: "assets/map/place-diamond-room.webp", roomLit: "assets/map/place-diamond-room-lit.webp" };
  const DARK_ART = {
    smoke: "assets/map/dark-smoke.webp",
    cracks: ["assets/map/crack-1.webp", "assets/map/crack-2.webp", "assets/map/crack-3.webp", "assets/map/crack-4.webp"],
    holes: ["assets/map/crack-hole-1.webp", "assets/map/crack-hole-2.webp", "assets/map/crack-hole-3.webp"],
  };
  const TENTACLE_ART = { body: "assets/map/monster-body.webp", a: "assets/map/monster-tentacle.webp", b: "assets/map/monster-tentacle-b.webp", dead: "assets/map/monster-tentacle-dead.webp", deadBody: "assets/map/monster-dead.webp" };
  /**
   * The later monsters' bodies (sectors 9 and 10): each picture with its
   * sockets, where a tentacle grows out: [x, y] as a share of the (square)
   * picture, and the way it points (degrees, 0 to the right, 90 down).
   */
  const MONSTER_SIZE = 170;
  const MONSTER_BODIES = {
    1: [[0.15, 0.46, 180], [0.84, 0.46, 0]],
    2: [[0.26, 0.62, 180], [0.74, 0.62, 0], [0.5, 0.77, 90]],
    3: [[0.11, 0.32, 200], [0.43, 0.93, 110]],
    4: [[0.25, 0.43, 220], [0.21, 0.6, 180], [0.75, 0.42, 320], [0.77, 0.59, 0], [0.33, 0.77, 120], [0.6, 0.77, 60]],
    5: [[0.19, 0.41, 135], [0.8, 0.41, 45], [0.3, 0.7, 180], [0.7, 0.7, 0], [0.5, 0.96, 90]],
    6: [[0.24, 0.4, 225], [0.76, 0.4, 315], [0.25, 0.65, 135], [0.75, 0.65, 45]],
    7: [[0.94, 0.49, 0], [0.25, 0.81, 110], [0.7, 0.81, 70]],
  };
  const monsterArt = (body) => (body ? `assets/map/monster-body-${body}.webp` : TENTACLE_ART.body);
  /** A tentacle's socket on the body, from the body's middle (map units), and its direction (radians). */
  function socketOf(mid, k) {
    const list = MONSTER_BODIES[mid.body];
    if (!list || !list[k]) return null;
    const [sx, sy, deg] = list[k];
    return { x: (sx - 0.5) * MONSTER_SIZE, y: (sy - 0.5) * MONSTER_SIZE, a: (deg * Math.PI) / 180 };
  }
  function picture(g, href, size, cls, h = size) {
    return el("image", { href, x: -size / 2, y: -h / 2, width: size, height: h, class: cls }, g);
  }
  /**
   * Each sector has its own few kinds of planet (they fit its name): the
   * Ruby belt burns, the Ice arc is frozen, the Black well is dead...
   * Neighbours along a road differ.
   */
  const ART = (name) => PLANET_ART[name];
  const SECTOR_PLANETS = [
    ["lava", "desert", "rock"], // Rubīna josla
    ["desert", "gas", "moon"], // Saules vējš
    ["crystal", "gas", "dead"], // Violetais miglājs
    ["ice", "ocean", "jungle"], // Ziemeļblāzma
    ["ice", "moon", "ocean"], // Ledus loks
    ["crystal", "ice", "rock"], // Kristāla lauks
    ["rock", "dead", "moon"], // Tārpu alas
    ["jungle", "ocean", "gas"], // Varavīksnes miglājs
    ["dead", "lava", "rock"], // Melnā aka
    ["ocean", "jungle", "moon"], // Mājupceļš
  ].map((names) => names.map(ART));
  const sectorPlanets = (s) => SECTOR_PLANETS[s % SECTOR_PLANETS.length];
  const planetArt = (s, k) => sectorPlanets(s)[k % sectorPlanets(s).length];
  /** How many black rifts a sector's sky has: none in the first, then more and bigger. */
  const riftsIn = (s) => (s < 1 ? 0 : s < 4 ? 1 : s < 7 ? 2 : 3);

  /**
   * The sky behind a sector's roads: soft nebula clouds, a dust of stars
   * (some twinkle) and one big far-away body (a ringed giant or a spiral
   * galaxy) at the edge. Pure decoration: drawn first, never in the way.
   */
  function drawSky(svg, defs, s, sector, H) {
    const rnd = seeded(s);
    const g = el("g", { class: "map-sky" }, svg);
    sector.nebulae.forEach((c, k) => {
      const id = `neb-${s}-${k}`;
      const grad = el("radialGradient", { id }, defs);
      el("stop", { offset: "0%", "stop-color": rgb(c), "stop-opacity": "0.34" }, grad);
      el("stop", { offset: "55%", "stop-color": rgb(c), "stop-opacity": "0.12" }, grad);
      el("stop", { offset: "100%", "stop-color": rgb(c), "stop-opacity": "0" }, grad);
      // clouds stay inside the sector, so its edges are only the blended sky
      const rx = 120 + rnd() * 90;
      const ry = rx * (0.55 + rnd() * 0.35);
      const cy = H * (0.18 + rnd() * 0.64);
      el("ellipse", { cx: (k % 2 ? W * 0.72 : W * 0.28) + (rnd() - 0.5) * 80, cy, rx, ry: Math.min(ry, cy - 10, H - cy - 10), fill: `url(#${id})`, transform: `rotate(${Math.round((rnd() - 0.5) * 50)} ${W / 2} ${cy})` }, g);
    });
    // the far body: left or right edge, half outside the drawing
    const side = s % 2 ? -1 : 1;
    const bx = side > 0 ? W + 6 : -6;
    const by = H * (0.3 + rnd() * 0.4);
    if (s % 3 === 2) {
      // a spiral galaxy
      const id = `gal-${s}`;
      const grad = el("radialGradient", { id }, defs);
      el("stop", { offset: "0%", "stop-color": "#ffffff", "stop-opacity": "0.55" }, grad);
      el("stop", { offset: "25%", "stop-color": rgb(sector.nebulae[1]), "stop-opacity": "0.3" }, grad);
      el("stop", { offset: "100%", "stop-color": rgb(sector.nebulae[1]), "stop-opacity": "0" }, grad);
      const gal = el("g", { class: "map-galaxy", transform: `translate(${bx - side * 18} ${by}) rotate(-28)` }, g);
      el("ellipse", { rx: 62, ry: 22, fill: `url(#${id})` }, gal);
      el("path", { d: "M-46 4 C-20 -18 20 -16 30 -2 M46 -4 C20 18 -20 16 -30 2", class: "galaxy-arm" }, gal);
    } else {
      const id = `giant-${s}`;
      const grad = el("radialGradient", { id, cx: "35%", cy: "30%", r: "80%" }, defs);
      el("stop", { offset: "0%", "stop-color": sector.planet[0] }, grad);
      el("stop", { offset: "100%", "stop-color": rgb(VOID) }, grad);
      const r = 46 + rnd() * 18;
      const giant = el("g", { class: "map-giant", transform: `translate(${bx} ${by})` }, g);
      picture(giant, sectorPlanets(s)[(s + 1) % sectorPlanets(s).length], (r * 2) / 0.9, "giant-img");
    }
    // stars: small, a few brighter; one in five twinkles
    for (let k = 0; k < 46; k++) {
      const big = rnd() < 0.12;
      el("circle", {
        cx: (rnd() * (W + 20) - 10).toFixed(1),
        cy: (8 + rnd() * (H - 16)).toFixed(1),
        r: big ? 1.6 : 0.6 + rnd() * 0.7,
        class: `map-star${rnd() < 0.2 ? " twinkle" : ""}`,
        style: `animation-delay:${(rnd() * 4).toFixed(2)}s`,
      }, g);
    }
    // the pictures: a nebula wisp, a drift of asteroids at the edge, now and then a comet
    const wisp = el("g", { class: "map-decor nebula", transform: `translate(${(W * (0.2 + rnd() * 0.6)).toFixed(0)} ${(H * (0.15 + rnd() * 0.7)).toFixed(0)}) rotate(${Math.round((rnd() - 0.5) * 90)})` }, g);
    picture(wisp, NEBULA_ART[s % NEBULA_ART.length], 170 + rnd() * 80, "decor-img");
    const rockSide = side > 0 ? 24 + rnd() * 18 : W - 24 - rnd() * 18; // the other edge from the far body
    const rocks = el("g", { class: "map-decor rocks", transform: `translate(${rockSide.toFixed(0)} ${(H * (0.2 + rnd() * 0.6)).toFixed(0)}) rotate(${Math.round(rnd() * 360)})` }, g);
    picture(rocks, ROCKS_ART[(s + 1) % ROCKS_ART.length], 64 + rnd() * 26, "decor-img");
    if (s % 2 === 1) {
      const comet = el("g", { class: "map-decor comet", transform: `translate(${(W * (0.25 + rnd() * 0.5)).toFixed(0)} ${(H * (0.1 + rnd() * 0.8)).toFixed(0)}) rotate(${Math.round(-20 - rnd() * 30)})` }, g);
      picture(comet, COMET_ART, 120, "decor-img", 30);
    }
    // the black rifts: nobody speaks of them, they only grow sector by sector
    for (let k = 0; k < riftsIn(s); k++) {
      const wide = (s < 4 ? 90 : 120) + rnd() * (s < 4 ? 30 : 60) + s * 4;
      const rx = k % 2 ? W * (0.62 + rnd() * 0.25) : W * (0.12 + rnd() * 0.25);
      const ry = H * (0.12 + ((k + rnd()) / Math.max(1, riftsIn(s))) * 0.76);
      const rift = el("g", { class: "map-rift", transform: `translate(${rx.toFixed(0)} ${ry.toFixed(0)}) rotate(${Math.round((rnd() - 0.5) * 50)})` }, g);
      picture(rift, RIFT_ART[(s + k) % RIFT_ART.length], wide, "rift-img", wide / 2);
    }
    drawDarkness(g, defs, s, H, rnd);
  }

  /**
   * Space going black (from sector 7: the monster came out of a black hole):
   * the top of sector 7's map, most of 8's, all of 9's and 10's. Black smoke,
   * cracks in space, and here and there a crack torn wide open, its cracks
   * running out from it. Darker and denser sector by sector.
   */
  const DARK_FROM = 6;
  const darkShare = (s) => (s < DARK_FROM ? 0 : s === 6 ? 0.5 : s === 7 ? 0.8 : 1);
  // (the darkness at a sector's top edge is exactly the next one's at its bottom edge: no line between them)
  const darkEdge = (k) => (k <= DARK_FROM ? 0 : 0.35 + 0.12 * (k - DARK_FROM - 1));
  function drawDarkness(g, defs, s, H, rnd) {
    const share = darkShare(s);
    if (!share) return;
    const deep = s - DARK_FROM; // 0, 1, 2, 3
    const top = 0;
    const bottom = H * share;
    const zone = el("g", { class: "map-dark" }, g);
    // the space itself dims towards the top of the dark part
    const id = `dark-${s}`;
    const grad = el("linearGradient", { id, x1: "0", y1: "1", x2: "0", y2: "0" }, defs);
    el("stop", { offset: "0%", "stop-color": "#04010a", "stop-opacity": String(darkEdge(s)) }, grad);
    if (share < 1) el("stop", { offset: `${Math.round((1 - share) * 100)}%`, "stop-color": "#04010a", "stop-opacity": "0" }, grad);
    el("stop", { offset: "100%", "stop-color": "#04010a", "stop-opacity": String(darkEdge(s + 1)) }, grad);
    el("rect", { x: -20, y: 0, width: W + 40, height: H, fill: `url(#${id})` }, zone);
    const inZone = (pad = 0.1) => bottom * (pad + rnd() * (1 - pad * 2));
    // black smoke
    for (let k = 0; k < 4 + deep * 2; k++) {
      const w = 260 + rnd() * 160;
      const sm = el("g", { class: "dark-smoke", transform: `translate(${(W * (0.1 + rnd() * 0.8)).toFixed(0)} ${Math.max(w * 0.4, Math.min(bottom - w * 0.4, inZone())).toFixed(0)}) rotate(${Math.round((rnd() - 0.5) * 40)})` }, zone);
      picture(sm, DARK_ART.smoke, w, "decor-img", w * 0.66);
    }
    // the cracks torn wide open: huge, side by side up the dark part (they take half of it and more,
    // up to nine tenths deep in), each with cracks running out of it
    const holes = Math.max(2, Math.round((bottom / (W * 0.85)) * (0.75 + deep * 0.12)));
    for (let k = 0; k < holes; k++) {
      const x = W * (k % 2 ? 0.62 + rnd() * 0.18 : 0.2 + rnd() * 0.18);
      const size = W * (0.6 + deep * 0.12 + rnd() * 0.3);
      // (kept clear of the sector's edges: a hole cut off by the edge is a hard line across the map)
      const reach = size * 0.8;
      const y = Math.max(reach, Math.min(bottom - reach, bottom * ((k + 0.5 + (rnd() - 0.5) * 0.5) / holes)));
      const hole = el("g", { class: "dark-hole", transform: `translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${Math.round(rnd() * 360)})` }, zone);
      for (let j = 0; j < 3; j++) {
        const arm = el("g", { transform: `rotate(${j * 120 + Math.round(rnd() * 40)}) translate(${(size * 0.62).toFixed(0)} 0)` }, hole);
        picture(arm, DARK_ART.cracks[(k + j) % DARK_ART.cracks.length], size * 0.9, "crack-img", size * 0.6);
      }
      picture(hole, DARK_ART.holes[k % DARK_ART.holes.length], size, "crack-hole-img");
    }
    // loose cracks across the black
    for (let k = 0; k < 3 + deep * 3; k++) {
      const w = 70 + rnd() * 70;
      const c = el("g", { class: "dark-crack", transform: `translate(${(W * (0.06 + rnd() * 0.88)).toFixed(0)} ${Math.max(w, Math.min(bottom - w, inZone(0.05))).toFixed(0)}) rotate(${Math.round(rnd() * 360)})` }, zone);
      picture(c, DARK_ART.cracks[k % DARK_ART.cracks.length], w, "crack-img", w * 0.8);
    }
  }

  /** Holes already seen closing (so only a new one plays its closing). */
  let sealedSeen = null;
  function sealHoles(svg, pos, isDone, s) {
    if (!sealedSeen) {
      try {
        sealedSeen = new Set(JSON.parse(localStorage.getItem("ss-sealed") || "[]"));
      } catch (e) {
        sealedSeen = new Set();
      }
    }
    const spots = Object.entries(pos).filter(([, p]) => Array.isArray(p));
    if (!spots.length) return;
    let fresh = false;
    svg.querySelectorAll(".dark-hole, .dark-crack, .map-rift").forEach((g, k) => {
      const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute("transform") || "");
      if (!m) return;
      const x = Number(m[1]);
      const y = Number(m[2]);
      const near = spots.map(([id, p]) => [id, Math.hypot(p[0] - x, p[1] - y)]).sort((a, b) => a[1] - b[1]);
      // the planets around it (or, alone in the dark, the two nearest)
      const ring = near.filter(([, d]) => d < 150);
      const watch = (ring.length ? ring : near.slice(0, 2)).map(([id]) => id);
      if (!watch.every(isDone)) return;
      const key = `${s}:${g.getAttribute("class")}:${k}`;
      g.classList.add(sealedSeen.has(key) ? "sealed" : "sealing");
      if (!sealedSeen.has(key)) {
        sealedSeen.add(key);
        fresh = true;
      }
    });
    if (fresh)
      try {
        localStorage.setItem("ss-sealed", JSON.stringify([...sealedSeen]));
      } catch (e) {
        /* (it only replays the closing) */
      }
  }

  /** Smooth curve through points (vertical S-bends). */
  function curve(points) {
    let d = `M ${points[0][0]} ${points[0][1]}`;
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const my = (y0 + y1) / 2;
      d += ` C ${x0} ${my}, ${x1} ${my}, ${x1} ${y1}`;
    }
    return d;
  }

  /**
   * Positions of every stop of a sector. Rows count from the bottom: the
   * road, then per fork its branch rows plus one row for the trap, then the boss.
   */
  /** Extra rows the skull gate's ring takes on its fork. */
  const SKULL_ROWS = 2.8;
  /** Rows the last sector's five tentacles take under the black hole. */
  const FINALE_ROWS = 17.5;
  /**
   * The thing out of the black hole (the last boss) on the map: as wide as the
   * map itself, five sockets underneath (FINALE_SOCKETS, in parts of its picture),
   * a tentacle hanging from each, all of them different lengths.
   */
  const FINALE_ART = { body: "assets/map/finale/body.webp", eyes: "assets/map/finale/eyes-closed.webp", mouth: "assets/map/finale/mouth-contract.webp" };
  const FINALE_EYES = [0.0908, 0.1325, 0.8857, 0.6721];
  const FINALE_MOUTH = [0.0156, 0.376, 0.9893, 0.9023];
  // (wider than the map: its sides go out of sight; its top fades into the dark)
  const FINALE_W = W * 1.4;
  const FINALE_HOLE = "assets/bosses/vs/melnais-caurums.webp";
  const FINALE_H = FINALE_W * (1290 / 1024);
  const FINALE_SOCKETS = [[97, 1235], [297, 1255], [509, 1265], [714, 1255], [917, 1235]].map(([x, y]) => [x / 1024, y / 1290]);
  // the user's tentacles for the last boss (root at the top of each picture): [picture, width/height, root's x]
  const FINALE_TENT = [
    ["assets/map/finale/tentacle-1.webp", 0.421, 0.533],
    ["assets/map/finale/tentacle-2.webp", 0.416, 0.511],
    ["assets/map/finale/tentacle-3.webp", 0.419, 0.458],
    ["assets/map/finale/tentacle-4.webp", 0.399, 0.525],
    ["assets/map/finale/tentacle-5.webp", 0.35, 0.466],
  ];
  const FINALE_DEAD = [
    ["assets/map/finale/tentacle-dead-1.webp", 0.446, 0.558],
    ["assets/map/finale/tentacle-dead-2.webp", 0.414, 0.529],
    ["assets/map/finale/tentacle-dead-3.webp", 0.416, 0.469],
  ];
  const FINALE_ARMS = [[330, -14], [210, -6], [430, 4], [250, 10], [360, 16]]; // length, sway of the tip
  function place(layout, s, levels) {
    const quest = layout.quest;
    // the stranger's road climbs beside the main road, starting where he asks
    const questEnd = quest ? quest.afterRoad + quest.levels.length + 1 : 0;
    const roadRows = Math.max(layout.road.length, questEnd);
    // the crack sector has a road of its own (CRACK_SPOTS)
    const chains = layout.chains || {};
    const mids = layout.mids || (layout.mid ? [layout.mid] : []);
    // (a monster takes two rows; one of the later, bigger ones three)
    const midRows = (m) => (m.tentacles ? (MONSTER_BODIES[m.body] ? 3.6 : 2) : 0) + (chains[m.after] ? 1 : 0);
    const chainRows = Object.values(chains).reduce((n, ids) => n + ids.length, 0) + mids.reduce((n, m) => n + midRows(m), 0);
    const rows = layout.script ? CRACK_ROWS : roadRows + layout.forks.reduce((n, f) => n + f.L.length + 1 + (f.skull ? SKULL_ROWS : 0), 0) + (layout.tail || []).length + chainRows + (layout.finale ? FINALE_ROWS : 0) + 1;
    const rs = rowStep(s);
    const H = PAD * 2 + rs * (rows - 1);
    const y = (row) => H - PAD - row * rs;
    const pos = {};
    let row = 0;
    const roadX = (i) => (quest ? W * 0.38 + Math.sin(i * 1.1 + s) * 38 : W / 2 + Math.sin(i * 1.1 + s * 1.7) * 64);
    layout.road.forEach((id, i) => (pos[id] = [roadX(i), y(i)]));
    if (quest) {
      quest.levels.forEach((id, j) => (pos[id] = [W * 0.82 + Math.sin(j * 1.6) * 12, y(quest.afterRoad + j)]));
      pos[quest.ambush] = [W * 0.8, y(quest.afterRoad + quest.levels.length)];
    }
    row = roadRows;
    // stops strung on the road (sector 6: the raid after the road, the duels after a fork): one a row, swaying
    const chain = (ids) =>
      ids.forEach((id, k) => {
        pos[id] = [W / 2 + Math.sin(row * 1.3 + s) * 56, y(row)];
        row++;
      });
    chain(chains[0] || []);
    // sector 7's glimmers: off to the side of the road, climbing from its last planet
    if (layout.light) {
      const [, y0] = pos[layout.light.from];
      layout.light.ids.forEach((id, k) => (pos[id] = [W * 0.86 + Math.sin(k * 1.9) * 14, y0 - rs * (0.8 + k * 0.95)]));
    }
    for (const f of layout.forks) {
      for (let j = 0; j < f.L.length; j++) {
        const wiggle = Math.sin(j * 1.3 + s + f.k) * 18;
        const c = forkCols(f);
        pos[f.L[j]] = [c.L + wiggle * c.dir, y(row)];
        pos[f.R[j]] = [c.R - wiggle * c.dir, y(row)];
        row++;
      }
      // (the skull gate's fork: the gate and its five altars stand where the trap would, in rows of their own)
      if (f.skull) {
        const c = forkCols(f);
        pos[f.trap] = c.dir > 0 ? { L: [W * 0.3, y(row + 1)], R: [W * 0.7, y(row + 1)] } : { L: [W * 0.7, y(row + 1)], R: [W * 0.3, y(row + 1)] };
        row += SKULL_ROWS;
      } else {
        const c = forkCols(f);
        pos[f.trap] = { L: [c.L - 22 * c.dir, y(row)], R: [c.R + 22 * c.dir, y(row)] };
      }
      const here = mids.filter((m) => m.after === f.k);
      for (const m of here) if (!chains[f.k] && !m.tentacles) pos[m.id] = [W / 2, y(row)];
      row++;
      // the monsters: a place of their own, two or three rows high, their tentacles reaching out round them
      for (const m of here.filter((x) => x.tentacles)) {
        if (MONSTER_BODIES[m.body]) {
          const [mx, my] = (pos[m.id] = [W / 2, y(row + 1.3)]);
          m.tentacles.forEach((id, k) => {
            const so = socketOf(m, k);
            const reach = 100;
            const tx = mx + so.x + Math.cos(so.a) * reach;
            const ty = my + so.y + Math.sin(so.a) * reach * 0.9;
            pos[id] = [Math.max(26, Math.min(W - 26, tx)), ty];
          });
          row += 3.6;
        } else {
          const [mx, my] = (pos[m.id] = [W / 2, y(row + 0.5)]);
          const reach = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
          m.tentacles.forEach((id, k) => (pos[id] = [mx + reach[k % 4][0] * Math.min(W * 0.33, 135), my + reach[k % 4][1] * rs * 0.62]));
          row += 2;
        }
      }
      if (chains[f.k]) {
        chain(chains[f.k]);
        for (const m of here) {
          pos[m.id] = [W / 2, y(row)];
          row++;
        }
      }
    }
    // the road on after the forks (sector 5): one planet a row, swaying a little about the middle
    (layout.tail || []).forEach((id, k) => {
      pos[id] = [W / 2 + Math.sin(k * 1.2 + s) * 58, y(row)];
      row++;
    });
    // the last sector: the black hole at the top, its five tentacles reaching down from it
    if (layout.finale) {
      row += FINALE_ROWS;
      const top = y(row) - 30;
      layout.finale.forEach((id, k) => {
        const [sx, sy] = FINALE_SOCKETS[k];
        const [len, sway] = FINALE_ARMS[k];
        pos[id] = [Math.max(36, Math.min(W - 36, W / 2 + (sx - 0.5) * FINALE_W * 0.82 + sway)), top + sy * FINALE_H + len];
      });
      pos[layout.boss] = [W / 2, top + FINALE_H / 2];
    } else pos[layout.boss] = [W / 2, y(row)];
    if (layout.script) {
      const c = layout.script;
      for (const [id, [fx, r]] of Object.entries(crackSpots(c))) pos[id] = [W * fx, y(r)];
      pos[layout.boss] = [W / 2, y(CRACK_ROWS - 1)];
    }
    // extras off the route: the shop sits in the middle beside its anchor's row,
    // the secret road curls out to the free left side of the first road rows
    const extras = levels.extrasFor(s);
    const cfg = levels.EXTRAS[s] || {};
    if (extras.shop && cfg.shop.beyond && pos[extras.shop.anchor]) {
      // the putty held the shop: once broken, the shop stands where the trap was
      const t = pos[extras.shop.anchor].L || pos[extras.shop.anchor];
      pos[extras.shop.id] = [t[0], t[1]];
    } else if (extras.shop && cfg.shop.at) {
      // beside its road planet, out to the right
      const i = layout.road.indexOf(extras.shop.anchor);
      pos[extras.shop.id] = [pos[extras.shop.anchor][0] + 96, y(i + 0.15)];
    } else if (extras.shop) {
      const anchorRow = layout.road.length + cfg.shop.branchJ - 1;
      pos[extras.shop.id] = [W / 2, y(anchorRow)];
    }
    if (extras.secret) {
      // sector 1: a small loop out to the left and back down, clear of the road
      // and the branches; sector 2: up along the left edge, beside the road
      const spots = SECRET_SPOTS[s] || (layout.road.length <= 3 ? SECRET_SPOTS.short : SECRET_SPOTS[0]);
      const ids = [...extras.secret.levels, extras.secret.chest];
      ids.forEach((id, j) => {
        const [fx, r] = spots[Math.min(j, spots.length - 1)];
        pos[id] = [W * fx, y(r)];
      });
    }
    if (extras.chase) {
      // the chase climbs the middle between the branches of its fork, the
      // catch just below the boss
      const f = layout.forks.find((x) => x.k === extras.chase.fork);
      const r0 = Math.abs(y(0) - pos[f.L[0]][1]) / rs;
      const zig = [0, 30, -30];
      extras.chase.levels.forEach((id, j) => (pos[id] = [W / 2 + zig[j % 3], y(r0 + 0.1 + j * 0.75)]));
      pos[extras.chase.catch] = [W / 2 + 22, y(r0 + 0.1 + extras.chase.levels.length * 0.75 + 0.15)];
      // his treasure map: a road of its own out of the start of the sector, up the left side
      if (extras.chase.map) {
        const ids = [...extras.chase.map.levels, extras.chase.map.chest];
        ids.forEach((id, j) => {
          const [fx, r] = CHASE_MAP_SPOTS[Math.min(j, CHASE_MAP_SPOTS.length - 1)];
          pos[id] = [W * fx, y(r)];
        });
      }
    }
    return { pos, H };
  }

  /**
   * The crack sector's road (see crackScript in levels.js): [x as a share of
   * W, row] per stop. Up the middle to 62 (on the crack), the first black room
   * out to its left, the other side up the right to the besieged mine, the
   * "merchant's" road back across, one level and the crack's monster in the
   * middle; there it parts: the great crack up the left to the big monster,
   * the last road up the right to the boss.
   */
  const CRACK_ROWS = 22;
  function crackSpots(c) {
    const road = [[0.5, 0], [0.42, 1], [0.55, 2], [0.45, 3], [0.56, 4], [0.47, 5], [0.5, 6]];
    const at = {};
    road.forEach((p, i) => (at[`${c.crack.split(":")[0]}:r${i + 1}`] = p));
    at[c.crack] = [0.2, 6.7];
    [[0.74, 7.2], [0.82, 8.2], [0.74, 9.2], [0.82, 10.2]].forEach((p, j) => (at[c.east[j]] = p));
    at[c.siege] = [0.66, 11.3];
    // the false merchant's detour: off to the left of the road, a dead end
    at[c.fake[0]] = [0.4, 11.8];
    at[c.fake[1]] = [0.22, 12.3];
    at[c.room] = [0.19, 13.4];
    at[c.lone] = [0.62, 13.5];
    at[c.monster] = [0.52, 15.6];
    [[0.26, 16.5], [0.18, 17.4], [0.26, 18.3]].forEach((p, j) => (at[c.rift[j]] = p));
    at[c.big] = [0.22, 19.9];
    [[0.76, 16.5], [0.82, 17.7], [0.74, 18.7]].forEach((p, j) => (at[c.last[j]] = p));
    return at;
  }

  /** Kais's map road: [x as a share of W, row] per level, then the chest. */
  const CHASE_MAP_SPOTS = [[0.27, 0], [0.16, 0.5], [0.16, 1.15], [0.25, 2.15]]; // in from the edge: the ship must stay in view

  /** Where each sector's secret road runs: [x as a share of W, row] per level, then the chest. */
  const SECRET_SPOTS = {
    0: [[0.36, 1.8], [0.2, 2.6], [0.1, 1.6], [0.12, 0.7]],
    1: [[0.12, 3.9], [0.1, 4.9], [0.12, 5.9], [0.1, 6.9]],
    // the crack sector: out to the right of its long road, above the shop
    3: [[0.84, 2.6], [0.92, 3.5], [0.88, 4.4], [0.8, 5.2]],
    // sectors with a short road (3 planets): a small loop out to the right, under the right branch
    // the last sector: out to the right of its short road, the chest kept above the sector's edge (not under its banner)
    9: [[0.84, 1.45], [0.93, 0.95], [0.9, 0.45], [0.8, 0.08]],
    short: [[0.8, 1.75], [0.93, 1.0], [0.9, 0.25], [0.86, -0.4]],
    // sector 4: its shop stands out to the right of the same planet, so the chest road leaves to the left
    3: [[0.2, 1.75], [0.07, 1.0], [0.1, 0.25], [0.14, -0.4]],
  };

  function createStarMap(screen, { sectors, levels, branches, levelInfo, onPlay, onChoose, onTrap, onQuest, onMine, onShop, onChest, onOutpost, onAnomaly, onPortal, onShip, onParked, onArena, onBlackPortal, onPrecinct, onSkullGate }) {
    const scroller = screen.querySelector(".map-scroll");
    let stops = {}; // stop id → { svg, x, y } of everything drawn
    let skullAt = {}; // sector → where its skull gate stands (the end of its fork's detour)
    let wasFogged = null; // the sectors still in fog at the last drawing (the first drawing lifts none)
    let ship = null; // { marker, svg, x, y }
    let bossRoads = {}; // sector → { svg, pts }: the way from its first stop to its boss

    /**
     * Draw the map.
     *   done     Set of finished stop ids (levels and traps)
     *   next     the stop the player flies to next (or the fork to decide)
     *   current  the stop being played (outlined)
     *   routes   { forkId: "L" | "R" }
     *   traps    trapId => { points, goal, open }
     */
    /**
     * The map's own clock: its flights run on it, and a tap on the speed
     * button (bottom right, while something flies) makes it run three times faster.
     */
    let speed = 1;
    let vLast = performance.now();
    let vTime = vLast;
    function vnow() {
      const real = performance.now();
      vTime += (real - vLast) * speed;
      vLast = real;
      return vTime;
    }
    let busy = 0;
    function busyOn() {
      if (busy++ === 0) {
        screen.classList.add("flying-now");
        // a flight moves the ships themselves: their light copies step aside
        landShips();
      }
    }
    function busyOff() {
      busy = Math.max(0, busy - 1);
      if (!busy) {
        screen.classList.remove("flying-now");
        // landed: their idle bobbing goes back onto the graphics chip
        for (const svg of screen.querySelectorAll(".map-svg")) liftLoops(svg, true);
      }
    }
    let shipKind = "rattler";
    let shipTop = "";
    // (the merchant fled: his shops and outposts drawn shut, for the draw helpers outside render)
    let shopsShut = false;
    let brussGone = false;
    /**
     * The map shut while a room is played: all its pictures let go (the phone's
     * memory is small, and a full map with a room on top was too much for it);
     * the next render draws it again where it was.
     */
    let releasedAt = null;
    /**
     * The map's places close to where our ship stands (for the lobby's window):
     * shops, outposts, mines, chests, pirate bases, the king's base. Read off the
     * drawn map; kept for when the map has been put away.
     */
    let nearCache = [];
    const NEAR_KINDS = [
      [".extra.shop", PLACE_ART.station, "shop"],
      [".trap.outpost.pictured:not(.bar)", PLACE_ART.station, "outpost"],
      [".trap.mine-hub", PLACE_ART.mine, "mine"],
      [".extra.chest", PLACE_ART.chest, "chest"],
      [".pirate-base", PLACE_ART.pirates, "pirates"],
      [".extra.mid-stop.king-base", PLACE_ART.kingBase, "kingBase"],
    ];
    function nearby(max = 210) {
      const marker = scroller.querySelector(".ship-marker");
      if (!marker) return nearCache;
      const at = (g) => {
        const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute("transform") || "");
        return m ? [Number(m[1]), Number(m[2])] : null;
      };
      const svg = marker.ownerSVGElement;
      const me = at(marker);
      if (!me) return nearCache;
      me[0] += PARK;
      const out = [];
      for (const [sel, art, kind] of NEAR_KINDS) {
        svg.querySelectorAll(sel).forEach((g) => {
          const p = at(g);
          if (!p) return;
          const d = Math.hypot(p[0] - me[0], p[1] - me[1]);
          if (d <= max) out.push({ kind, art, d });
        });
      }
      nearCache = out.sort((a, b) => a.d - b.d);
      return nearCache;
    }
    function release() {
      nearby();
      if (!scroller.firstChild) return;
      releasedAt = scroller.scrollHeight - scroller.scrollTop;
      scroller.innerHTML = "";
      stops = {};
      ship = null;
    }
    function render(view) {
      shopsShut = Boolean(view.shopsClosed);
      brussGone = Boolean(view.brussGone);
      shipKind = view.ship || "rattler";
      shipTop = view.shipTop || "";
      // (where we were, counted from the bottom: the map grows upwards, a redraw must not jump into the smoke at its top)
      const fromBottom = scroller.firstChild ? scroller.scrollHeight - scroller.scrollTop : releasedAt;
      releasedAt = null;
      scroller.innerHTML = "";
      stops = {};
      skullAt = {};
      forkSpots = {};
      ship = null;
      bossRoads = {};
      const nextSector = Number(String(view.next).split(":")[0]);
      // the reached sectors + one in fog, never past the last sector on the map
      const shown = Math.min(sectors.SECTORS.length, Math.max(4, nextSector + 2));
      const column = document.createElement("div");
      column.className = "map-column";
      for (let s = 0; s < shown; s++) {
        const sec = drawSector(s, view, s > nextSector);
        // a sector we just flew into: its smoke parts before us (once)
        if (s <= nextSector && wasFogged?.has(s)) sec.classList.add("fog-lift");
        column.appendChild(sec);
      }
      wasFogged = new Set(Array.from({ length: shown }, (_, s) => s).filter((s) => s > nextSector));
      scroller.appendChild(column);
      if (fromBottom !== null) scroller.scrollTop = scroller.scrollHeight - fromBottom;
      // (once drawn: the map holds still, only a few lifted things move: see calmMap)
      requestAnimationFrame(() => calmMap(column));
      // ships parked beside a place (the stranger's freed ship at the bar)
      for (const p of view.parked || []) {
        const at = stops[p.at];
        if (!at) continue;
        // (beside a big place, the arena: further off, on the side towards the middle, not over it)
        const dx = p.far ? (at.x > W / 2 ? -1 : 1) * p.far : PARK_DX;
        const dy = p.far ? 26 : PARK_DY;
        const g = el("g", { class: "parked-ship", transform: `translate(${at.x + dx} ${at.y + dy})`, ...(p.id ? { "data-parked": p.id, role: "button", tabindex: "0", "aria-label": p.label || "" } : {}) }, at.svg);
        el("image", { href: p.art, x: -18, y: -18, width: 36, height: 37, class: "ship-sprite" }, g);
      }
    }
    /**
     * The phone's battery: every endless animation inside the map's pictures
     * (SVG) makes the browser repaint the whole picture 60 times a second.
     * Once a map is drawn, those loops are frozen where they are (one-off
     * effects, reveals and the ship's flight still play), and the few things
     * that must keep moving, the next planet and a fork's two planets, are
     * lifted out of the picture into light HTML copies that the phone's
     * graphics chip animates by itself.
     */
    // the loops that may still play where the map is looked at: twinkling, drifting, a soft pulse
    // (opacity and movement only, never a filter or a shadow: those cost the most)
    const LIGHT = new Set(["opacity", "transform", "translate", "scale", "rotate"]);
    let watcher = null;
    let farWatcher = null;
    // everything that calls the player: the next planet, a fork's first planets, a place to go now
    // (a shop we know calls only while its treasure map waits for us: "quiet" otherwise)
    const CALLING = ".planet.next, .planet.choosable.fork-first, .ready:not(.quiet), .next";
    function calmMap(column) {
      if (!column.isConnected) return;
      watcher?.disconnect();
      watcher = "IntersectionObserver" in root ? new IntersectionObserver((seen) => seen.forEach((e) => breathe(e.target, e.isIntersecting)), { root: null, rootMargin: "60px" }) : null;
      // (sectors far off the screen are not painted at all: the phone keeps no picture of them.
      // they keep their place and size, so the map stays one whole, with no seams between sectors)
      farWatcher?.disconnect();
      farWatcher = "IntersectionObserver" in root ? new IntersectionObserver((seen) => seen.forEach((e) => e.target.classList.toggle("map-far", !e.isIntersecting)), { root: null, rootMargin: "1000px 0px" }) : null;
      for (const svg of column.querySelectorAll(".map-svg")) {
        liftLoops(svg);
        liftPlanets(svg);
        watcher?.observe(svg);
        farWatcher?.observe(svg.parentElement);
      }
    }
    /**
     * Every endless loop inside a sector's picture (twinkling stars, a
     * pulsing rift, a spinning ring, the ships bobbing…) is taken out of the
     * SVG: the picture there stays still and is never repainted, and a light
     * HTML copy of the moving thing lies over it, playing the same loop,
     * smoothly, all on the graphics chip (opacity and movement only). The
     * few loops that change anything else (a filter, a colour) just stop.
     */
    const SHIPS = ".ship-marker, .king-marker, .villain-marker";
    // (on a wide screen the scroller is turned a quarter: the copies are measured with it standing
    // straight for a moment, so their places are the picture's own, and they turn with it again)
    function liftLoops(svg, shipsOnly = false) {
      const turn = root.matchMedia && root.matchMedia("(min-width: 640px) and (min-aspect-ratio: 5/4)").matches;
      if (!turn) return liftLoopsIn(svg, shipsOnly);
      const was = scroller.style.transform;
      scroller.style.transform = "translate(-50%, -50%)";
      try {
        return liftLoopsIn(svg, shipsOnly);
      } finally {
        scroller.style.transform = was;
      }
    }
    function liftLoopsIn(svg, shipsOnly = false) {
      if (!svg.isConnected) return;
      const box = svg.getBoundingClientRect();
      if (!box.width) return;
      const art = svg.parentElement;
      const loops = svg.getAnimations({ subtree: true }).filter((a) => a.effect?.target && a.effect.getTiming().iterations === Infinity);
      for (const a of loops) {
        const t = a.effect.target;
        // (where the player must go, the HTML beacon above it does the pulsing)
        if (t.closest(CALLING) && !t.closest(SHIPS) && !t.closest(".monster-arm")) {
          a.pause();
          continue;
        }
        if (shipsOnly && !t.closest(SHIPS)) continue;
        const props = (a.effect.getKeyframes() || []).flatMap((k) => Object.keys(k)).filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k));
        const light = props.every((p) => LIGHT.has(p));
        // a ship's flame flickers inside its ship: the ship's copy carries it
        if (t.closest(SHIPS) && !t.matches(".map-ship")) {
          a.cancel();
          continue;
        }
        // (already lifted: its copy plays)
        if (t.liftedCopy?.isConnected) {
          a.cancel();
          continue;
        }
        // (the single-axis properties folded into one transform: that is what a phone's chip moves on its own)
        const frames = a.effect.getKeyframes().map((k) => {
          if (k.rotate === undefined && k.scale === undefined && k.translate === undefined) return k;
          const f = { ...k };
          const parts = [];
          if (k.translate !== undefined && k.translate !== "none") parts.push(`translate(${String(k.translate).trim().split(/\s+/).join(", ")})`);
          if (k.rotate !== undefined && k.rotate !== "none") parts.push(`rotate(${k.rotate})`);
          if (k.scale !== undefined && k.scale !== "none") parts.push(`scale(${String(k.scale).trim().split(/\s+/).join(", ")})`);
          delete f.rotate;
          delete f.scale;
          delete f.translate;
          f.transform = [f.transform && f.transform !== "none" ? f.transform : "", ...parts].join(" ").trim() || "none";
          return f;
        });
        const timing = a.effect.getTiming();
        const at = a.currentTime || 0;
        a.cancel();
        if (!light) continue;
        const r = t.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        // turned inside the picture (a monster's tentacle): a straight copy would not fit it, it keeps its loop
        // there, in slow steps (the picture repainted a few times a beat, as before)
        const m = t.getScreenCTM();
        if (!m) continue;
        // (a leg turned straight down is turned too: no slant, but upside down)
        const turned = Math.abs(m.b) > 0.001 || Math.abs(m.c) > 0.001 || m.a < 0 || m.d < 0;
        // the point it turns and grows round, where the picture's own styles put it
        const cs0 = getComputedStyle(t);
        const [ox, oy] = cs0.transformOrigin.split(" ").map(parseFloat);
        const bb0 = t.getBBox();
        const local = cs0.transformBox === "view-box" ? { x: ox, y: oy, m: svg.getScreenCTM() } : { x: bb0.x + ox, y: bb0.y + oy, m };
        const sx = local.m.a * local.x + local.m.c * local.y + local.m.e;
        const sy = local.m.b * local.x + local.m.d * local.y + local.m.f;
        const origin = `${(((sx - r.left) / r.width) * 100).toFixed(1)}% ${(((sy - r.top) / r.height) * 100).toFixed(1)}%`;
        // the copy: the same picture, nothing moving inside it (its looks written into it: the copy
        // stands outside the picture, where the map's styles for it no longer reach)
        const copy = t.cloneNode(true);
        const srcs = [t, ...t.querySelectorAll("*")];
        const dsts = [copy, ...copy.querySelectorAll("*")];
        srcs.forEach((src, k) => {
          const cs = getComputedStyle(src);
          const dst = dsts[k];
          dst.removeAttribute("class");
          dst.style.cssText = "";
          for (const prop of ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-linecap", "filter", "display", "mix-blend-mode"]) dst.style.setProperty(prop, cs.getPropertyValue(prop));
          // (hidden only what is hidden in itself: the original may already be hidden behind an older copy)
          dst.style.visibility = k && cs.visibility === "hidden" && getComputedStyle(src.parentElement).visibility !== "hidden" ? "hidden" : "visible";
          // (the root's own opacity is what the loop animates; its insides keep theirs)
          if (k) dst.style.opacity = cs.opacity;
          dst.style.animation = "none";
        });
        copy.removeAttribute("transform");
        let inner;
        if (t.tagName === "image") inner = `<img alt="" src="${t.getAttribute("href")}" />`;
        else {
          const bb = t.getBBox();
          inner = `<svg viewBox="${bb.x} ${bb.y} ${bb.width} ${bb.height}" preserveAspectRatio="none">${new XMLSerializer().serializeToString(copy)}</svg>`;
        }
        const d = document.createElement("div");
        d.className = `map-loop${t.closest(SHIPS) ? " ship-loop" : ""}`;
        let mover = d;
        if (turned) {
          // turned inside the picture (a monster's tentacle): the copy is laid down turned the same way,
          // from its own corner, and sways inside that turn
          const bb = t.getBBox();
          const k = Math.hypot(m.a, m.b);
          const px = m.a * bb.x + m.c * bb.y + m.e;
          const py = m.b * bb.x + m.d * bb.y + m.f;
          d.style.left = `${px - box.left}px`;
          d.style.top = `${py - box.top}px`;
          d.style.width = `${bb.width * k}px`;
          d.style.height = `${bb.height * k}px`;
          d.style.transformOrigin = "0 0";
          d.style.transform = `rotate(${Math.atan2(m.b, m.a)}rad)`;
          d.style.willChange = "auto";
          mover = document.createElement("div");
          mover.className = "map-loop-in";
          const lx = cs0.transformBox === "view-box" ? ox : bb.x + ox;
          const ly = cs0.transformBox === "view-box" ? oy : bb.y + oy;
          mover.style.transformOrigin = `${(((lx - bb.x) / bb.width) * 100).toFixed(1)}% ${(((ly - bb.y) / bb.height) * 100).toFixed(1)}%`;
          mover.innerHTML = inner;
          d.appendChild(mover);
        } else {
          d.style.left = `${((r.left - box.left) / box.width) * 100}%`;
          d.style.top = `${((r.top - box.top) / box.height) * 100}%`;
          d.style.width = `${(r.width / box.width) * 100}%`;
          d.style.height = `${(r.height / box.height) * 100}%`;
          d.innerHTML = inner;
          d.style.transformOrigin = origin;
        }
        art.appendChild(d);
        const loop = mover.animate(frames, { duration: timing.duration, delay: timing.delay, direction: timing.direction, iterations: Infinity, easing: timing.easing === "steps(8, jump-none)" ? "linear" : timing.easing });
        loop.currentTime = at;
        (svg.lightLoops = svg.lightLoops || []).push(loop);
        d.sourceEl = t;
        t.liftedCopy = d;
        // (unseen, but still there to be tapped: a hidden element takes no touch, and a glimmer
        // whose every part moves would have nothing left to tap)
        t.style.opacity = "0";
      }
    }
    /** A flight begins: the ships' copies go, the ships themselves are seen again. */
    function landShips() {
      for (const d of screen.querySelectorAll(".map-loop.ship-loop")) {
        if (d.sourceEl) {
          d.sourceEl.style.opacity = "";
          d.sourceEl.liftedCopy = null;
        }
        d.remove();
      }
    }
    /** A sector on screen: its light loops play; off screen: they wait. */
    // (the whole map out of sight, behind a level or the lobby: every loop stops, not just the far ones)
    let awake = true;
    function breathe(svg, on) {
      svg.inView = on;
      if (!awake) on = false;
      for (const a of svg.lightLoops || []) {
        if (on && a.playState === "paused") a.play();
        else if (!on && a.playState === "running") a.pause();
      }
    }
    function liftPlanets(svg) {
      const art = svg.parentElement;
      art.querySelectorAll(".map-lift").forEach((x) => x.remove());
      const [, , W0, H0] = svg.getAttribute("viewBox").split(" ").map(Number);
      for (const img of svg.querySelectorAll(".planet.next .planet-img, .planet.choosable.fork-first .planet-img")) {
        const g = img.closest(".planet");
        const m = g.transform.baseVal.consolidate();
        if (!m) continue;
        const w = Number(img.getAttribute("width"));
        const h = Number(img.getAttribute("height"));
        const cx = m.matrix.e + Number(img.getAttribute("x")) + w / 2;
        const cy = m.matrix.f + Number(img.getAttribute("y")) + h / 2;
        const lift = document.createElement("div");
        lift.className = `map-lift${g.classList.contains("fork-first") ? " fork" : ""}${g.classList.contains("side-R") ? " side-R" : ""}${g.classList.contains("side-open") ? " side-open" : ""}`;
        lift.style.left = `${(cx / W0) * 100}%`;
        lift.style.top = `${(cy / H0) * 100}%`;
        lift.style.width = `${(w / W0) * 100}%`;
        lift.innerHTML = `<i class="lift-glow"></i><i class="lift-ring"></i><img alt="" src="${img.getAttribute("href")}" /><b></b>`;
        const no = g.querySelector(".planet-no");
        if (no) {
          // (the light girl's temple carries no number)
          lift.querySelector("b").textContent = g.classList.contains("stars-room") ? "" : no.textContent;
          no.style.visibility = "hidden";
        }
        img.style.opacity = "0";
        art.appendChild(lift);
      }
      // the places that call (a shop, the arena, a room, a chest…): a bright beacon of light over them
      const box = svg.getBoundingClientRect();
      // (only in the sector the ship is in: old sectors' shops stay quiet)
      if (!box.width || !svg.querySelector(".planet.next, .planet.choosable")) return;
      for (const g of svg.querySelectorAll("g.ready:not(.quiet), g.next, g.planet.choosable.fork-first")) {
        if (g.querySelector(".planet-img") && g.matches(".planet.next, .planet.choosable.fork-first")) continue;
        if (g.parentElement?.closest(CALLING)) continue;
        const pic = g.querySelector("image") || g;
        const r = pic.getBoundingClientRect();
        if (!r.width) continue;
        const beacon = document.createElement("div");
        beacon.className = "map-lift beacon";
        beacon.style.left = `${((r.left + r.width / 2 - box.left) / box.width) * 100}%`;
        beacon.style.top = `${((r.top + r.height / 2 - box.top) / box.height) * 100}%`;
        beacon.style.width = `${(Math.max(r.width, r.height) / box.width) * 100}%`;
        beacon.innerHTML = `<i class="lift-glow"></i><i class="lift-ring"></i>`;
        art.appendChild(beacon);
      }
    }
    let forkSpots = {}; // where each fork's branches part (the way back from a trap passes there)
    // where a parked ship stands beside its place
    const PARK_DX = 36;
    const PARK_DY = -10;

    function drawSector(s, view, fogged) {
      const sector = sectors.sectorFor(s);
      const layout = levels.sectorLayout(s);
      const { pos, H } = place(layout, s, levels);
      const order = levels.playOrder(s, view.routes);
      const reachable = new Set(order.stops);
      // pirates waiting on the way to a planet: a tap on that planet flies on (they jump us on the way)
      const pirateAhead = !fogged && view.pirates ? view.pirates(s).find((x) => x.id === view.next && x.anchor) : null;
      // a fork whose trap is broken: its other branch shows at once (even with pirates waiting before it)
      const opened = new Set(layout.forks.filter((f) => view.done.has(f.trap)).flatMap((f) => [...f.L, ...f.R]));
      const isDone = (id) => !fogged && view.done.has(id);
      // the planet beyond pirates waiting on the way glows as the next one (a tap flies on and they jump us)
      // (a detour's next stop glows too: the false merchant's road in sector 4)
      // (a detour left open beside the boss road: its next planet glows too, dimmer)
      const sideOpen = (id) => !fogged && Boolean(view.sideOpen && view.sideOpen.has(id));
      const isNext = (id) => !fogged && (id === view.next || id === view.sideNext || sideOpen(id) || (pirateAhead && pirateAhead.anchor === id));

      const wrap = document.createElement("section");
      wrap.className = `map-sector${fogged ? " fogged" : ""}`;
      // the sky runs on from the sector below into the one above: no seams
      const sky = skyOf(sector);
      const below = s > 0 ? mix(skyOf(sectors.sectorFor(s - 1)), sky) : mix(VOID, sky);
      const above = mix(sky, skyOf(sectors.sectorFor(s + 1)));
      // (the strip with the sector's name, under its drawing, is as dark as the drawing's edge there)
      const shade = darkEdge(s);
      // (a soft fade, not a hard band: the hard edge read as a black stripe between the sectors)
      wrap.style.background = `${shade ? `linear-gradient(0deg, rgba(4, 1, 10, ${(shade * 0.6).toFixed(2)}) 0, rgba(4, 1, 10, ${(shade * 0.35).toFixed(2)}) 40px, transparent 96px), ` : ""}linear-gradient(0deg, ${rgb(below)} 0%, ${rgb(sky)} 50%, ${rgb(above)} 100%)`;
      wrap.style.setProperty("--sector-accent", sector.accent.pink);

      // where the sector starts: its number, its name and how much of it is found
      const head = document.createElement("header");
      head.className = "map-sector-head";
      const pct = !fogged && view.completion ? view.completion(s) : null;
      head.innerHTML = `<span class="sec-no"></span><span class="sec-name"></span>${pct === null ? "" : `<span class="sec-pct"></span>`}`;
      head.children[0].textContent = String(s + 1);
      head.children[1].textContent = fogged ? "???" : sector.name;
      if (pct !== null) {
        head.children[2].textContent = `${pct}%`;
        head.children[2].classList.toggle("full", pct >= 100);
        head.title = T`Sektors izpētīts par ${pct}%`;
      }

      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "map-svg", role: "group", "aria-label": fogged ? T`Neizpētīts sektors` : sector.name });
      // (its height told in advance: drawn or skipped out of sight, the map's scroll stays put)
      wrap.style.containIntrinsicSize = `auto ${Math.round((H * Math.max(200, (scroller.clientWidth || window.innerWidth || 390) - 24)) / W + 64)}px`;
      const defs = el("defs", {}, svg);
      drawSky(svg, defs, s, sector, H);
      const grad = el("radialGradient", { id: `pl-${s}`, cx: "35%", cy: "30%", r: "75%" }, defs);
      el("stop", { offset: "0%", "stop-color": "#ffffff" }, grad);
      el("stop", { offset: "35%", "stop-color": sector.planet[0] }, grad);
      el("stop", { offset: "100%", "stop-color": sector.planet[1] }, grad);

      const routeLayer = el("g", {}, svg);
      const stopLayer = el("g", {}, svg);
      const veils = []; // the planets not reached yet: a bank of smoke over them (drawn after them all)
      const line = (pts, lit, extra = "") => el("path", { d: curve(pts), class: `map-route${lit ? " lit" : ""}${extra}` }, routeLayer);
      const at = (id, side) => (pos[id].L ? pos[id][side] : pos[id]);
      const remember = (id, [x, y]) => (stops[id] = { svg, x, y });

      // ---- routes ----
      const bottom = [pos[layout.road[0]][0], H + 12];
      line([bottom, pos[layout.road[0]]], !fogged && (isDone(layout.road[0]) || isNext(layout.road[0])));
      for (let i = 1; i < layout.road.length; i++) {
        const id = layout.road[i];
        line([pos[layout.road[i - 1]], pos[id]], isDone(id) || isNext(id));
      }
      let from = pos[layout.road[layout.road.length - 1]];
      const quest = layout.quest;
      const questAnswer = quest ? view.routes[quest.id] || null : null;
      if (quest) {
        const ids = [...quest.levels, quest.ambush];
        const from = pos[layout.road[quest.afterRoad - 1]];
        const extra = questAnswer === "N" ? " faded quest" : questAnswer ? " quest" : " misty quest";
        line([from, pos[ids[0]]], isDone(ids[0]) || isNext(ids[0]), extra);
        for (let j = 1; j < ids.length; j++) line([pos[ids[j - 1]], pos[ids[j]]], isDone(ids[j]) || isNext(ids[j]), extra);
        if (questAnswer === "Y") {
          const a = pos[quest.ambush];
          line([a, [a[0] + 46, (a[1] + from[1]) / 2], from], isDone(quest.ambush), " return");
        }
      }
      const forkFrom = {}; // where each fork's branches start
      const along = (ids) => {
        for (const id of ids || []) {
          if (!from) return;
          line([from, pos[id]], isDone(id) || isNext(id));
          // the white road: a road of light all the way to the temple, seen from the sector's start
          // (a glowing trail, and a beam over every step of it: brighter once we are on it)
          const wk = levels.parseStop(id).kind;
          if ((wk === "whiteRoad" || wk === "starsRoom") && !fogged) {
            const [x0, y0] = from;
            const [x1, y1] = pos[id];
            const on = isDone(id) || isNext(id);
            el("path", { d: `M ${x0} ${y0} L ${x1} ${y1}`, class: `light-road${on ? " on" : ""}` }, routeLayer);
            el("path", { d: `M ${x0} ${y0} L ${x1} ${y1}`, class: `light-road-core${on ? " on" : ""}` }, routeLayer);
            const len = Math.hypot(x1 - x0, y1 - y0);
            const deg = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
            const h = Math.max(70, len * 0.55);
            el("image", { href: PLACE_ART.beam, x: -h * 0.2, y: -h / 2, width: len + h * 0.4, height: h, preserveAspectRatio: "none", class: `light-beam${on ? " on" : ""}`, transform: `translate(${x0} ${y0}) rotate(${deg.toFixed(1)})` }, routeLayer);
          }
          from = pos[id];
        }
      };
      if (layout.chains) along(layout.chains[0]);
      for (const f of layout.forks) {
        const chosen = view.routes[f.id] || null;
        const picking = !fogged && !chosen && view.next === f.id;
        forkFrom[f.id] = from;
        forkSpots[f.id] = { svg, x: from[0], y: from[1] };
        for (const side of ["L", "R"]) {
          const ids = f[side];
          const faded = picking ? ` choosable side-${side}` : !chosen ? " misty" : "";
          const lit = (id) => isDone(id) || isNext(id) || opened.has(id);
          line([from, pos[ids[0]]], lit(ids[0]), faded);
          for (let j = 1; j < ids.length; j++) line([pos[ids[j - 1]], pos[ids[j]]], lit(ids[j]), faded);
        }
        if (chosen) {
          const last = f[chosen][f[chosen].length - 1];
          // the skull gate's fork: from the detour's last planet, a dashed way to the gate (a side trip, nothing to come back from)
          if (f.skull) line([pos[last], at(f.trap, chosen)], isDone(last), " dashed");
          else {
            line([pos[last], at(f.trap, chosen)], isDone(f.trap) || isNext(f.trap), " dashed");
            // the way back from the trap to the fork
            line([at(f.trap, chosen), [at(f.trap, chosen)[0] + (chosen === "L" ? -26 : 26), (at(f.trap, chosen)[1] + from[1]) / 2], from], isDone(f.trap), " return");
          }
          from = pos[f[chosen === "L" ? "R" : "L"][f.L.length - 1]];
          if (layout.chains) along(layout.chains[f.k]);
          // the sector's middle stop (the king's base, the monster) comes after this fork
          for (const mid of (layout.mids || []).filter((m) => m.after === f.k)) {
            line([from, pos[mid.id]], isDone(mid.id) || isNext(mid.id) || (mid.tentacles || []).some((id) => isDone(id) || isNext(id)), " mid");
            from = pos[mid.id];
          }
        } else {
          // undecided: the detour's dashed way to its trap shows already (misty)
          if (picking) {
            const d = levels.DETOUR;
            line([pos[f[d][f[d].length - 1]], at(f.trap, d)], false, " dashed misty");
          }
          from = null;
        }
        if (!from) break;
      }
      if (layout.script) {
        // the crack sector's own road (see crackSpots)
        const c = layout.script;
        const r7 = layout.road[layout.road.length - 1];
        const seg = (a, b, extra = "") => line([pos[a], pos[b]], isDone(b) || isNext(b), extra);
        const chain = (ids, extra = "") => ids.slice(1).forEach((id, j) => seg(ids[j], id, extra));
        seg(r7, c.crack, " dashed");
        if (isDone(c.crack)) line([pos[c.crack], [pos[c.crack][0] + 20, (pos[c.crack][1] + pos[r7][1]) / 2 + 14], pos[r7]], true, " return");
        seg(r7, c.east[0]);
        chain([...c.east, c.siege]);
        // the "merchant's" detour shows once the mine is free; it flickers until his room is played
        if (isDone(c.siege)) chain([c.siege, ...c.fake, c.room], isDone(c.room) ? "" : " fake");
        seg(c.siege, c.lone);
        seg(c.lone, c.monster);
        // the great crack: up the left to the big monster, then back to the parting
        chain([c.monster, ...c.rift, c.big]);
        if (isDone(c.big)) line([pos[c.big], [pos[c.big][0] + 34, (pos[c.big][1] + pos[c.monster][1]) / 2], pos[c.monster]], true, " return");
        chain([c.monster, ...c.last, layout.boss]);
        from = null;
      }
      if (from) {
        for (const id of layout.tail || []) {
          line([from, pos[id]], isDone(id) || isNext(id));
          from = pos[id];
        }
        // (the last sector: the way leads to the first tentacle's tip)
        if (layout.finale) {
          // (beaten and gone: no road leads there any more)
          if (!isDone(layout.boss)) line([from, pos[layout.finale[0]]], layout.finale.some((id) => isDone(id) || isNext(id)));
        }
        else line([from, pos[layout.boss]], isDone(layout.boss) || isNext(layout.boss));
      }

      // ---- stops ----
      const planetEls = {};
      let riftAt = null; // sector 4: the black rift (the planets beyond it blacken)
      const planet = (id, k) => {
        const p = levels.parseStop(id);
        const info = levelInfo(id);
        const [x, y] = pos[id];
        const playable = isDone(id) || isNext(id) || (pirateAhead && pirateAhead.anchor === id);
        const misty = !playable && (!reachable.has(id) || (p.kind !== "road" && !opened.has(id)));
        const state = isNext(id) ? "next" : isDone(id) ? "done" : "locked";
        const declined = p.kind === "quest" && questAnswer === "N";
        const g = el("g", { class: `planet ${state}${sideOpen(id) ? " side-open" : ""}${info.boss ? " boss" : ""}${id === view.current ? " current" : ""}${misty ? " mist" : ""}${declined ? " other" : ""}${p.kind === "quest" ? " quest" : ""}`, transform: `translate(${x} ${y})` }, stopLayer);
        planetEls[id] = g;
        remember(id, [x, y]);
        const r = info.boss ? 27 : 16 + ((k * 7) % 5);
        if (playable) {
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "button");
          g.setAttribute("aria-label", T`${info.number ? T`${info.number}. līmenis` : T`Līmenis`}${info.boss ? T`, boss ${info.boss}` : ""}`);
          g.dataset.stop = id;
        }
        el("circle", { r: r + 10, class: "planet-halo" }, g);
        el("circle", { r, class: "planet-body", fill: info.boss ? "#1b0820" : `url(#pl-${s})` }, g);
        // the picture over the body: a planet, or the boss's dark world
        picture(g, info.boss ? PLACE_ART.boss : planetArt(s, k), info.boss ? r * 2.5 : (r * 2) / 0.9, "planet-img");
        const label = el("text", { class: "planet-no", y: 5 }, g);
        label.textContent = info.number ? String(info.number) : "?";
        // a planet not reached yet: only its dark shape, deep in a bank of smoke (it clears when we get there)
        // (the white road's planets shine through: no smoke over the way of light)
        if (state === "locked" && !fogged && !["whiteRoad", "starsRoom"].includes(levels.parseStop(id).kind)) veils.push([g, k]);
        if (info.boss && !fogged) {
          const name = el("text", { class: "planet-name", y: -r - 12 }, g);
          name.textContent = info.boss;
        }
      };

      /** The crack sector's stops (its road is drawn above). */
      const drawCrackRoad = (c) => {
        const r7 = layout.road[layout.road.length - 1];
        const rift = (at, size, art) => {
          const g = el("g", { class: "time-rift", transform: `translate(${at[0]} ${at[1]})` }, stopLayer);
          stopLayer.insertBefore(g, stopLayer.firstChild); // under the planets
          picture(el("g", { class: "time-rift-pulse" }, g), art, size, "time-rift-img", size * 0.58);
        };
        if (!fogged) {
          // the black crack under 62, until its black room is beaten; then it closes
          if (!isDone(c.crack)) {
            rift(pos[r7], 160, RIFT_ART[1]);
            riftAt = pos[r7];
          }
          // the great crack along the left road, until the big monster falls
          if (!isDone(c.big)) {
            [c.rift[0], c.rift[1], c.rift[2], c.big].forEach((id, j) => rift(pos[id], 120 + j * 14, RIFT_ART[j % RIFT_ART.length]));
            if (!riftAt) riftAt = pos[c.rift[1]];
          }
        }
        // the first black room; beaten, an outpost stands where the crack was
        if (isDone(c.crack)) drawCrackOutpost(c.crack, pos[c.crack], fogged, stopLayer);
        else drawCrack(c.crack, pos[c.crack], isNext(c.crack), false, stopLayer);
        c.east.forEach((id, j) => planet(id, j + 1));
        // the mine: besieged by pirates until they are driven off, then the sector's mine
        if (isDone(c.siege)) drawTrap({ trap: c.siege, k: 1 }, pos[c.siege], view, fogged, stopLayer, Object.values(pos));
        else drawSiegeStop(c.siege, pos[c.siege], isNext(c.siege), stopLayer);
        if (isDone(c.siege)) {
          c.fake.forEach((id, j) => {
            planet(id, j + 2);
            if (!isDone(c.room)) planetEls[id]?.classList.add("flicker");
          });
          drawFakeShop(c.room, pos[c.room], isNext(c.room), isDone(c.room), stopLayer);
        }
        planet(c.lone, 3);
        drawCrack(c.monster, pos[c.monster], isNext(c.monster), isDone(c.monster), stopLayer);
        c.rift.forEach((id, j) => planet(id, j + 4));
        drawCrack(c.big, pos[c.big], isNext(c.big), isDone(c.big), stopLayer, true);
        c.last.forEach((id, j) => planet(id, j + 2));
      };

      layout.road.forEach((id, i) => planet(id, i));
      if (quest) {
        quest.levels.forEach((id, j) => planet(id, j + 2));
        drawAmbush(quest, pos[quest.ambush], view, fogged, questAnswer, stopLayer);
      }
      layout.forks.forEach((f) => {
        const chosen = view.routes[f.id] || null;
        f.L.forEach((id, j) => planet(id, j + f.k));
        f.R.forEach((id, j) => planet(id, j + f.k + 1));
        // (no road names on the map: nobody reads them)
        // the detour side's trap shows even before the choice: so the player sees which road leads to it
        const deciding = !fogged && !chosen && order.pending === f.id;
        // (the skull gate's fork has no trap: the gate stands there, drawn with the sector's extras)
        if (f.skull) skullAt[s] = at(f.trap, chosen || levels.DETOUR);
        else if (chosen || deciding) drawTrap(f, at(f.trap, chosen || levels.DETOUR), view, fogged, stopLayer, Object.values(pos));
      });
      for (const mid of layout.mids || []) if (pos[mid.id] && view.routes[`${s}:f${mid.after}`]) drawMid(mid, pos[mid.id], isDone(mid.id), isNext(mid.id), fogged, stopLayer, { pos, isDone, isNext, sideOpen });
      if (layout.script) drawCrackRoad(layout.script);
      (layout.tail || []).forEach((id, k) => planet(id, k + 2));
      // (the road planets among the chains; their pirates are drawn with the pirates)
      Object.values(layout.chains || {}).flat().filter((id) => levels.parseStop(id).kind === "road").forEach((id, k) => planet(id, k + 3));
      // sector 7's glimmers: nothing shows but a glimmer where the way goes on;
      // a room won becomes a white planet, and a beam joins it to where we came from
      (layout.light ? layout.light.ids : []).forEach((id, k) => {
        if (fogged) return;
        const temple = levels.parseStop(id).kind === "starsRoom";
        const won = isDone(id);
        if (won) {
          const [x0, y0] = k ? pos[layout.light.ids[k - 1]] : pos[layout.light.from];
          const [x1, y1] = pos[id];
          el("path", { d: `M ${x0} ${y0} L ${x1} ${y1}`, class: "light-road on" }, routeLayer);
          el("path", { d: `M ${x0} ${y0} L ${x1} ${y1}`, class: "light-road-core on" }, routeLayer);
        }
        if (!won && !sideOpen(id)) return;
        if (!won && !(temple && view.templeSeen)) {
          const [x, y] = pos[id];
          const g = el("g", { class: "light-glimmer", transform: `translate(${x} ${y})`, tabindex: "0", role: "button", "aria-label": T`Kaut kas spīd` }, stopLayer);
          g.dataset.stop = id;
          el("circle", { r: 34, class: "glimmer-halo" }, g);
          el("path", { d: "M0 -30 L4 -4 L30 0 L4 4 L0 30 L-4 4 L-30 0 L-4 -4 Z", class: "glimmer-star" }, g);
          el("path", { d: "M0 -16 L2 -2 L16 0 L2 2 L0 16 L-2 2 L-16 0 L-2 -2 Z", class: "glimmer-star small", transform: "rotate(45)" }, g);
          el("circle", { r: 5, class: "glimmer-core" }, g);
          remember(id, [x, y]);
          return;
        }
        planet(id, k + 1);
        const g = planetEls[id];
        if (!g) return;
        g.classList.add("white-road", ...(temple ? ["stars-room"] : []));
        // their own pictures: the white planets, and the light girl's temple
        const img = g.querySelector(".planet-img");
        if (img) {
          img.setAttribute("href", temple ? PLACE_ART.temple : PLANET_ART.white);
          if (temple) {
            const w = 60;
            Object.entries({ x: -w / 2, y: -w / 2, width: w, height: w }).forEach(([a, v]) => img.setAttribute(a, v));
          }
        }
        // the temple shown for the first time: it comes out of the glimmer
        if (temple && view.fx && view.fx.templeReveal === id) g.classList.add("temple-reveal");
      });
      if (layout.finale) drawFinale(layout, pos, stopLayer, { isDone, isNext, fogged });
      else planet(layout.boss, 0);
      // the way to the boss: the road, then each fork's left side
      const bossAt = pos[layout.boss];
      // on the right-hand road he would sit on the wreck: then he waits on the left
      const villainLeft = layout.forks.some((f) => view.routes[f.id] === "R");
      const bossWay = layout.script ? [...layout.road, ...layout.script.east, layout.script.lone, layout.script.monster, ...layout.script.last] : [...layout.road, ...layout.forks.flatMap((f) => f.L), ...(layout.tail || [])];
      bossRoads[s] = { svg, pts: bossWay.map((id) => pos[id]), park: [bossAt[0] + (villainLeft ? -VILLAIN_PARK : VILLAIN_PARK), bossAt[1] - 22] };
      const reveal = (view.fx && view.fx.reveal) || null;
      // the smoke over the planets not reached yet: big soft banks, not a little cloud on each
      const veil = veils.length ? el("g", { class: "planet-veils" }, stopLayer) : null;
      veils.forEach(([g, k], n) => {
        g.classList.add("veiled");
        const t = g.getAttribute("transform");
        const cloud = el("g", { class: `planet-veil v${n % 3}`, transform: `${t} rotate(${(k * 67) % 360})` }, veil);
        picture(cloud, CLOUD_ART[(k + s) % CLOUD_ART.length], 124 + (k % 3) * 18, "cloud-img");
      });
      if (!fogged && view.extras) drawExtras(s, pos, view.extras(s), line, stopLayer, reveal);
      if (!fogged && view.pirates) drawPirates(s, layout, pos, view, line, stopLayer, reveal);
      if (!fogged && view.light) drawLight(s, layout, pos, view, line, stopLayer, reveal);
      if (!fogged && view.anomaly) drawAnomaly(view.anomaly(s), pos, H, line, stopLayer, reveal);
      if (!fogged && view.police) {
        const pol = view.police(s);
        drawPolice(pol, H, stopLayer, reveal, pos, view);
        // Rex's bypass went round them: those planets stay in the clouds
        for (const id of (pol && pol.bypass && pol.bypass.skipped) || []) {
          const g = planetEls[id];
          if (!g) continue;
          g.classList.add("mist", "clouded");
          delete g.dataset.stop;
          g.removeAttribute("role");
          g.removeAttribute("tabindex");
          const [cx, cy] = pos[id];
          // (under everything else: the bypass's own stops stay clear on top)
          const cloud = el("g", { class: "bypass-cloud", transform: `translate(${cx} ${cy})` }, stopLayer);
          picture(cloud, CLOUD_ART[(id.length + cx) % CLOUD_ART.length | 0], 96, "cloud-img", 70);
          stopLayer.insertBefore(cloud, g.nextSibling);
        }
      }
      if (!fogged && view.blackPortal) drawBlackPortal(view.blackPortal(s), H, stopLayer, reveal);
      if (!fogged && view.greatChests) {
        // (a chest that cannot be drawn must never take the whole map down with it)
        for (const gc of view.greatChests(s) || []) {
          try {
            drawGreatChest(gc, pos, line, stopLayer, reveal);
          } catch (e) {
            console.error("great chest", e);
            root.__logError?.((e && e.stack) || e, "great chest");
          }
        }
      }
      if (!fogged && view.skullGate) drawSkullGate(view.skullGate(s), skullAt[s], stopLayer, reveal);
      // the black holes and cracks close one by one: each once every planet around it is flown
      // (no putty and no monster left near it); a newly closed one closes before our eyes
      // (the side of a fork not taken counts as passed: it will never be played)
      const notTaken = new Set(layout.forks.flatMap((f) => (view.routes[f.id] === "L" ? f.R : view.routes[f.id] === "R" ? f.L : [])));
      if (!fogged) sealHoles(svg, pos, (id) => isDone(id) || notTaken.has(id), s);

      // Nezināmais waits beside the boss, nose towards us
      if (!fogged && view.villain && view.villain.sector === s) {
        // beside the boss, or beside the place he chose for a test (the crack sector's first black room)
        const [vx, vy] = view.villain.at && pos[view.villain.at] ? [pos[view.villain.at][0] + VILLAIN_PARK, pos[view.villain.at][1] - 22] : bossRoads[s].park;
        drawVillain(svg, vx, vy, view.villain.art);
      }

      // the ship waits where the player last landed (or below the first stop)
      if (!fogged && stops[view.shipAt] && stops[view.shipAt].svg === svg) {
        const { x, y } = stops[view.shipAt];
        drawShipMarker(svg, x, y);
      } else if (!fogged && view.shipAt === null && stops[view.next]) {
        const { x, y } = stops[view.next];
        if (stops[view.next].svg === svg) drawShipMarker(svg, x, y + 60);
      }

      // (a wide screen turns the map a quarter: the names beside the places are turned back upright about
      // their place, not about themselves – the offsets they keep from it, given as variables to the styles)
      for (const t of svg.querySelectorAll("text.extra-label, text.trap-label, text.planet-name")) {
        const x = Number(t.getAttribute("x")) || 0;
        const y = Number(t.getAttribute("y")) || 0;
        t.style.setProperty("--ux", `${y - x}px`);
        t.style.setProperty("--uy", `${-x - y}px`);
      }
      const art = document.createElement("div");
      art.className = "map-art";
      art.appendChild(svg);
      // the sector's name sits where the route enters it (at its bottom)
      wrap.append(art, head);

      // the stranger's request: a card where his road begins
      const asking = order.pending === quest?.id && view.next === quest?.id;
      const waiting = questAnswer === "N" && !view.done.has(quest?.ambush);
      if (!fogged && quest && (asking || waiting)) {
        const ask = document.createElement("div");
        ask.className = "fork-choice quest-ask";
        ask.style.left = "42%";
        ask.style.right = "3%";
        ask.style.top = `${((pos[quest.levels[0]][1] + pos[quest.levels[1]][1]) / 2 / H) * 100}%`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "fork-btn quest-btn";
        btn.innerHTML = asking
          ? T`<b>Kais lūdz palīdzību</b><span>Uzspied, lai uzklausītu.</span>`
          : T`<b>Kais vēl gaida</b><span>Vari atgriezties un palīdzēt.</span>`;
        if (waiting) ask.classList.add("waiting");
        btn.addEventListener("click", () => onQuest(quest.id));
        ask.appendChild(btn);
        art.appendChild(ask);
      }


      // the choice: both branches blink, each with a picture of what waits there;
      // a tap anywhere on a branch (picture, planet, road) takes it
      const pendingFork = !fogged && order.pending && layout.forks.find((f) => f.id === order.pending);
      if (pendingFork && view.next === pendingFork.id) {
        for (const side of ["L", "R"]) {
          const ids = pendingFork[side];
          const name = branches(s, side).name;
          // a wide, invisible band along the branch catches a tap anywhere on it
          const o = forkFrom[pendingFork.id];
          const p0 = pos[ids[0]];
          const start = o ? [(o[0] + p0[0]) / 2, (o[1] + p0[1]) / 2] : p0;
          el("path", { d: curve([start, ...ids.map((id) => pos[id])]), class: "fork-hit", "data-choose": side, "data-fork": pendingFork.id }, stopLayer);
          for (const id of ids) {
            const g = planetEls[id];
            g.classList.remove("mist");
            g.classList.add("choosable", `side-${side}`);
            // only the first planet of each road calls: it pulses and shines
            if (id === ids[0]) g.classList.add("fork-first");
            g.dataset.choose = side;
            g.dataset.fork = pendingFork.id;
          }
          // the pictures sit low, beside our ship at the fork, one on each side
          const [x1, y1] = o ? [o[0], o[1] - 34] : p0;
          const ex = pos[ids[0]][0] < W / 2 ? Math.max(34, x1 - 96) : Math.min(W - 34, x1 + 96);
          const emblem = el("g", { class: `fork-emblem side-${side}`, transform: `translate(${ex} ${y1})`, tabindex: "0", role: "button", "aria-label": T`Izvēlēties: ${name}`, "data-choose": side, "data-fork": pendingFork.id }, stopLayer);
          drawBranchPicture(emblem, branches(s, side).icon);
        }
        // a little secret of the stars: between the two roads a faint "67" flares up now and then
        const l0 = pos[pendingFork.L[0]];
        const r0 = pos[pendingFork.R[0]];
        if (l0 && r0) drawStarDigits("67", (l0[0] + r0[0]) / 2, (l0[1] + r0[1]) / 2, stopLayer);
      }
      // the black rift eats the planets beyond it: the nearer, the blacker
      if (riftAt) {
        for (const [id, g] of Object.entries(planetEls)) {
          const [x, y] = pos[id] || [];
          if (y === undefined || y >= riftAt[1] - 20 || isNext(id)) continue;
          const eat = Math.max(0, 1 - Math.hypot(x - riftAt[0], y - riftAt[1]) / 420);
          if (eat <= 0.05) continue;
          g.classList.add("eaten");
          g.style.setProperty("--eat", eat.toFixed(2));
        }
      }
      return wrap;
    }

    /** Digits drawn in stars (3×5 dots each), centred on (x, y): they flare up and fade, again and again. */
    const STAR_DIGITS = { 6: ["###", "#..", "###", "#.#", "###"], 7: ["###", "..#", ".#.", ".#.", ".#."] };
    function drawStarDigits(text, x, y, parent) {
      const gap = 8;
      const width = text.length * 3 * gap + (text.length - 1) * gap;
      const g = el("g", { class: "star-digits", transform: `translate(${x - width / 2 + gap / 2} ${y - 2 * gap})`, "aria-hidden": "true" }, parent);
      [...text].forEach((ch, k) => {
        (STAR_DIGITS[ch] || []).forEach((row, r) =>
          [...row].forEach((dot, c) => {
            if (dot !== "#") return;
            const star = el("circle", { cx: k * 4 * gap + c * gap, cy: r * gap, r: 1.7 }, g);
            star.style.animationDelay = `${((k * 15 + r * 3 + c) % 7) * 0.08}s`;
          }),
        );
      });
      return g;
    }

    /** Sector 4: the small black crack at the end of the first fork's branch (a room of its own). */
    function drawCrack(id, [x, y], ready, done, parent, big = false) {
      const svg = parent.ownerSVGElement;
      const g = el("g", { class: `extra crack-stop${big ? " big" : ""}${ready ? " ready next" : ""}${done ? " opened" : ""}`, transform: `translate(${x} ${y})` }, parent);
      stops[id] = { svg, x, y };
      const r = big ? 26 : 18;
      el("circle", { r: r + 6, class: "extra-halo" }, g);
      el("circle", { r, class: "extra-body" }, g);
      if (!done) picture(el("g", { class: "time-rift-pulse" }, g), RIFT_ART[0], big ? 92 : 64, "place-img", big ? 58 : 40);
      const label = el("text", { class: "extra-label", y: r + 20 }, g);
      label.textContent = done ? T`Aizvērta` : big ? T`Lielā melnā plaisa` : T`Melnā plaisa`;
      if (ready) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Melnā plaisa`);
        g.dataset.stop = id;
      }
    }

    /** Where the first black room was: an outpost now (it sells like any outpost). */
    function drawCrackOutpost(id, [x, y], fogged, parent) {
      const g = el("g", { class: "trap open outpost pictured", transform: `translate(${x} ${y})` }, parent);
      stops[id] = { svg: parent.ownerSVGElement, x, y };
      el("circle", { r: 24, class: "trap-body" }, g);
      picture(g, PLACE_ART.station, 54, "place-img");
      const label = el("text", { class: "trap-label", y: 44 }, g);
      label.textContent = T`Priekšpostenis`;
      if (!fogged) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", label.textContent);
        g.dataset.outpost = id;
      }
    }

    /** The crack sector's mine before it is freed: pirates circle it. */
    function drawSiegeStop(id, [x, y], ready, parent) {
      const g = el("g", { class: `trap mine-hub sieged siege-stop${ready ? " ready" : " locked"}`, transform: `translate(${x} ${y})` }, parent);
      stops[id] = { svg: parent.ownerSVGElement, x, y };
      el("circle", { r: 26, class: "extra-halo" }, g);
      el("circle", { r: 24, class: "trap-body" }, g);
      picture(g, PLACE_ART.mine, 56, "place-img");
      const ring = el("g", { class: "siege-ring" }, g);
      for (const deg of [200, 270, 340]) {
        const a = (deg * Math.PI) / 180;
        const ship = el("g", { class: "pirate-node siege-ship", transform: `translate(${(Math.cos(a) * 34).toFixed(1)} ${(Math.sin(a) * 34).toFixed(1)})` }, ring);
        el("circle", { r: 12, class: "pirate-body" }, ship);
        el("image", { href: PLACE_ART.pirates, x: -11, y: -11, width: 22, height: 22, class: "pirate-mark" }, ship);
      }
      const label = el("text", { class: "trap-label siege-label", y: 50 }, g);
      label.textContent = T`Ielenktas raktuves`;
      if (ready) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Pirātu ielenktas raktuves`);
        g.dataset.stop = id;
      }
    }

    /**
     * Stops off the route (see extrasFor in levels.js):
     *   shop    a "?" on a dashed spur until the ship has been there, then a
     *           shop; tappable once its anchor planet is done
     *   secret  appears only once the treasure map is bought: unnumbered
     *           star planets leading to a treasure chest
     * `info` comes from the controller: { shop: {id, anchor, ready, visited},
     * secret: {id, from, levels, chest, open, done:Set, next, opened} }.
     */
    function drawExtras(s, pos, info, line, parent, reveal = null) {
      const svg = parent.ownerSVGElement;
      const { shop, secret, chase } = info;
      const hide = trailHider(reveal);
      if (chase && chase.answer === "Y") drawChase(chase, pos, line, parent, hide);
      // (a shop the putty holds: only the held place shows, until it is broken)
      const heldShop = shop && /:t\d+$/.test(shop.anchor || "");
      if (shop && shop.anchor && pos[shop.id] && (!heldShop || shop.ready)) {
        const [x, y] = pos[shop.id];
        const from = pos[shop.anchor] && pos[shop.anchor].L ? pos[shop.anchor].L : pos[shop.anchor];
        line([from, [x, y]], shop.visited, " spur");
        // (a shop we know only glows while it calls: its map affordable and still on the shelf)
        const g = el("g", { class: `extra shop${shop.visited ? " visited" : " unknown"}${shop.ready ? " ready" : ""}${shop.visited && !shop.calling ? " quiet" : ""}${shopsShut ? " closed" : ""}`, transform: `translate(${x} ${y})` }, parent);
        stops[shop.id] = { svg, x, y };
        el("circle", { r: 22, class: "extra-halo" }, g);
        el("circle", { r: 17, class: "extra-body" }, g);
        if (shop.visited || heldShop) {
          // the trading station
          g.classList.add("pictured");
          picture(g, PLACE_ART.station, 50, "place-img");
        } else {
          const q = el("text", { class: "extra-q", y: 7 }, g);
          q.textContent = "?";
        }
        const label = el("text", { class: "extra-label", y: 36 }, g);
        label.textContent = shop.visited || heldShop ? T`Veikals` : T`Nezināms`;
        if (shop.ready) {
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "button");
          g.setAttribute("aria-label", shop.visited ? T`Veikals` : T`Nezināma vieta`);
          g.dataset.shop = shop.id;
        }
      }
      if (secret && secret.open) drawSecretRoad(secret, pos, line, parent, hide);
    }

    /**
     * A treasure map's road (the merchant's or Kais's): from a road planet,
     * unnumbered star planets to the chest. `road` is {from, levels, chest,
     * next, opened, done:Set}.
     */
    function drawSecretRoad(secret, pos, line, parent, hide) {
      const svg = parent.ownerSVGElement;
      const ids = [...secret.levels, secret.chest];
      hide(line([pos[secret.from], pos[ids[0]]], secret.done.has(ids[0]) || secret.next === ids[0], " secret"), ids[0]);
      for (let j = 1; j < ids.length; j++) hide(line([pos[ids[j - 1]], pos[ids[j]]], secret.done.has(ids[j]) || secret.next === ids[j], " secret"), ids[j]);
      secret.levels.forEach((id) => {
        const [x, y] = pos[id];
        const done = secret.done.has(id);
        const next = secret.next === id;
        const g = el("g", { class: `planet secret-planet ${next ? "next" : done ? "done" : "locked"}`, transform: `translate(${x} ${y})` }, parent);
        hide(g, id);
        stops[id] = { svg, x, y };
        el("circle", { r: 26, class: "planet-halo" }, g);
        el("circle", { r: 16, class: "planet-body" }, g);
        el("path", { d: "M0 -8 L2.4 -2.5 L8 -2.5 L3.6 1.2 L5.2 7 L0 3.6 L-5.2 7 L-3.6 1.2 L-8 -2.5 L-2.4 -2.5 Z", class: "secret-star" }, g);
        if (done || next) {
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "button");
          g.setAttribute("aria-label", T`Slepenā ceļa līmenis`);
          g.dataset.stop = id;
        }
      });
      hide(drawChest(secret.chest, pos, secret.opened, secret.next === secret.chest, parent), secret.chest);
    }

    /**
     * The chase after the stranger: orange planets with a chevron, then the
     * catch (his little ship). Once caught, the chest from his map appears
     * beside the merchant's station.
     */
    function drawChase(chase, pos, line, parent, hide) {
      const svg = parent.ownerSVGElement;
      const ids = [...chase.levels, chase.catch];
      const lit = (id) => chase.done.has(id) || chase.next === id;
      // he was spotted where the road enters the fork: the chase leaves from that planet
      const road = levels.sectorLayout(levels.parseStop(chase.catch).sector).road;
      hide(line([pos[road[road.length - 1]], pos[ids[0]]], lit(ids[0]), " chase"), ids[0]);
      for (let j = 1; j < ids.length; j++) hide(line([pos[ids[j - 1]], pos[ids[j]]], lit(ids[j]), " chase"), ids[j]);
      chase.levels.forEach((id) => {
        const [x, y] = pos[id];
        const done = chase.done.has(id);
        const next = chase.next === id;
        const g = el("g", { class: `planet secret-planet chase-planet ${next ? "next" : done ? "done" : "locked"}`, transform: `translate(${x} ${y})` }, parent);
        hide(g, id);
        stops[id] = { svg, x, y };
        el("circle", { r: 26, class: "planet-halo" }, g);
        el("circle", { r: 16, class: "planet-body" }, g);
        el("path", { d: "M-7 -6 L-1 0 L-7 6 M1 -6 L7 0 L1 6", class: "chase-arrow", fill: "none", "stroke-width": 3, stroke: "#ff8a3d" }, g);
        if (done || next) {
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "button");
          g.setAttribute("aria-label", T`Pakaļdzīšanās`);
          g.dataset.stop = id;
        }
      });
      // the catch: the stranger's ship
      const [x, y] = pos[chase.catch];
      const ready = chase.next === chase.catch;
      const g = el("g", { class: `extra catch${chase.caught ? " caught" : ""}${ready ? " ready" : ""}`, transform: `translate(${x} ${y})` }, parent);
      hide(g, chase.catch);
      stops[chase.catch] = { svg, x, y };
      el("circle", { r: 22, class: "extra-halo" }, g);
      el("circle", { r: 17, class: "extra-body" }, g);
      picture(g, PLACE_ART.kaiShip, 40, "place-img");
      // the label sits above: the chase comes up from below
      const label = el("text", { class: "extra-label", y: -28 }, g);
      label.textContent = chase.caught ? T`Noķerts` : T`Kais`;
      if (ready) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Noķer Kaisu`);
        g.dataset.stop = chase.catch;
      }
      if (chase.map && chase.map.open) drawSecretRoad(chase.map, pos, line, parent, hide);
    }

    /** A hidden road draws itself from its start to its end, then stays as it is drawn normally. */
    /**
     * A hidden road draws itself: its own dashed line appears from one end to
     * the other (a growing mask over it), so the dashes are there as it grows.
     */
    let maskNo = 0;
    function drawRoad(road, reduce) {
      const show = () => road.classList.remove("trail-hidden");
      if (reduce || !road.getTotalLength) return show(), Promise.resolve();
      const length = road.getTotalLength();
      const svg = road.ownerSVGElement;
      let defs = svg.querySelector("defs");
      if (!defs) defs = svg.insertBefore(document.createElementNS(SVG, "defs"), svg.firstChild);
      const id = `road-mask-${++maskNo}`;
      const mask = el("mask", { id, maskUnits: "userSpaceOnUse", x: -50, y: -50, width: 10000, height: 100000 }, defs);
      const pen = el("path", { d: road.getAttribute("d"), fill: "none", stroke: "#fff", "stroke-width": 40, "stroke-linecap": "round" }, mask);
      pen.style.strokeDasharray = `${length}`;
      pen.style.strokeDashoffset = `${length}`;
      road.setAttribute("mask", `url(#${id})`);
      show();
      void pen.getBoundingClientRect();
      const time = Math.min(900, 300 + length * 2.2);
      pen.style.transition = `stroke-dashoffset ${time}ms ease-out`;
      pen.style.strokeDashoffset = "0";
      return new Promise((done) =>
        setTimeout(() => {
          road.removeAttribute("mask");
          mask.remove();
          done();
        }, time + 40),
      );
    }

    /**
     * The light portal is born: the whole map flashes white, small lights fly
     * in from all over to its place, brighter and brighter, then it is there.
     */
    async function portalBirth(node, wait) {
      centre(node, false);
      await wait(250);
      const flash = document.createElement("div");
      flash.className = "portal-flash";
      screen.appendChild(flash);
      // where the portal stands on screen: from its own place on the map (a picture still hidden for its
      // entrance measures wrong on a phone, at the map's corner)
      let cx;
      let cy;
      const at = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(node.getAttribute("transform") || "");
      const ctm = at && node.parentNode && node.parentNode.getScreenCTM && node.parentNode.getScreenCTM();
      if (ctm) {
        cx = ctm.a * Number(at[1]) + ctm.c * Number(at[2]) + ctm.e;
        cy = ctm.b * Number(at[1]) + ctm.d * Number(at[2]) + ctm.f;
      } else {
        const box = node.getBoundingClientRect();
        cx = box.left + box.width / 2;
        cy = box.top + box.height / 2;
      }
      // (relative to the screen box the lights are drawn in)
      const sb = screen.getBoundingClientRect();
      cx -= sb.left;
      cy -= sb.top;
      const motes = [];
      for (let k = 0; k < 36; k++) {
        const m = document.createElement("i");
        m.className = "portal-mote";
        const a = Math.random() * Math.PI * 2;
        const r = 160 + Math.random() * 380;
        const x0 = cx + Math.cos(a) * r;
        const y0 = cy + Math.sin(a) * r;
        m.style.left = `${cx}px`;
        m.style.top = `${cy}px`;
        screen.appendChild(m);
        const delay = Math.random() * 900;
        motes.push(
          m.animate(
            [
              { transform: `translate(${x0 - cx}px, ${y0 - cy}px) scale(0.4)`, opacity: 0 },
              { opacity: 1, offset: 0.2 },
              { transform: "translate(0, 0) scale(1.4)", opacity: 1 },
            ],
            { duration: 1300 / speed, delay: delay / speed, easing: "cubic-bezier(.6,0,.9,.6)", fill: "forwards" },
          ).finished.then(() => m.remove()),
        );
      }
      const core = document.createElement("i");
      core.className = "portal-core";
      core.style.left = `${cx}px`;
      core.style.top = `${cy}px`;
      screen.appendChild(core);
      await Promise.all(motes);
      core.classList.add("burst");
      await wait(500 / speed);
      flash.remove();
      setTimeout(() => core.remove(), 900);
    }

    /** Elements of a trail that is about to be revealed start hidden; playReveal() shows them in order. */
    function trailHider(reveal) {
      return (node, id) => {
        if (node && reveal && reveal.includes(id)) {
          node.classList.add("trail-hidden");
          node.dataset.trail = String(reveal.indexOf(id));
        }
        return node;
      };
    }

    /**
     * The light ship's secret: in a finished sector a faint line links the
     * path's planets in order, a thin gold ring marks each one walked, and
     * at the end a golden portal opens beside the boss. Never explained.
     */
    function drawLight(s, layout, pos, view, line, parent, reveal) {
      const info = view.light(s);
      if (!info) return;
      const svg = parent.ownerSVGElement;
      const pts = info.path.map((id) => pos[id]).filter(Boolean);
      // soft curves above the routes (but under the planets): each one bows to
      // the side away from other planets, so it never runs through a planet
      // that is not on the path and never hides under a road it follows
      if (pts.length > 1) {
        const others = Object.entries(pos).filter(([id, p]) => !info.path.includes(id) && Array.isArray(p)).map(([, p]) => p);
        let d = `M ${pts[0][0]} ${pts[0][1]}`;
        for (let k = 1; k < pts.length; k++) {
          const [x0, y0] = pts[k - 1];
          const [x1, y1] = pts[k];
          const len = Math.hypot(x1 - x0, y1 - y0) || 1;
          const nx = -(y1 - y0) / len;
          const ny = (x1 - x0) / len;
          const bow = Math.min(46, len * 0.3);
          const room = (sgn) => {
            const cx = (x0 + x1) / 2 + nx * bow * sgn;
            const cy = (y0 + y1) / 2 + ny * bow * sgn;
            return Math.min(...others.map(([ox, oy]) => Math.hypot(ox - cx, oy - cy)), Infinity) - (cx < 20 || cx > W - 20 ? 999 : 0);
          };
          const sgn = room(1) >= room(-1) ? 1 : -1;
          // a quadratic curve through the bowed midpoint (control point twice as far out)
          d += ` Q ${(x0 + x1) / 2 + nx * bow * sgn * 2} ${(y0 + y1) / 2 + ny * bow * sgn * 2} ${x1} ${y1}`;
        }
        parent.insertBefore(el("path", { d, class: "light-path" }), parent.firstChild);
      }
      const fresh = view.fx && view.fx.lightNew;
      // the path's planets are a shade brighter: a hint that they are not like the others
      if (!info.burned) info.path.forEach((id) => {
        if (!pos[id]) return;
        const [x, y] = pos[id];
        parent.insertBefore(el("circle", { cx: x, cy: y, r: 30, class: "light-aura" }), parent.firstChild);
      });
      info.path.slice(0, info.burned ? info.path.length : info.step).forEach((id) => {
        if (!pos[id]) return;
        const [x, y] = pos[id];
        // a planet walked glows like the portal; a burned path glows for good
        el("circle", { cx: x, cy: y, r: 25, class: `light-ring${info.burned ? " burned" : ""}${id === fresh ? " fresh" : ""}` }, parent);
      });
      if (!info.portal) return;
      // beside the boss, on the side away from the last fork's trap (the crack
      // sector has no forks: its side is free on the right)
      const lastFork = layout.forks[layout.forks.length - 1];
      const trapAt = lastFork && view.routes[lastFork.id] && pos[lastFork.trap] && pos[lastFork.trap][view.routes[lastFork.id]];
      const side = trapAt && trapAt[0] > W / 2 ? 0.16 : 0.84;
      const [, by] = pos[layout.boss];
      pos[info.id] = [W * side, by];
      const open = info.portal === "open";
      const g = el("g", { class: `extra portal${open ? " ready" : " opened"}`, transform: `translate(${W * side} ${by})` }, parent);
      stops[info.id] = { svg, x: W * side, y: by };
      el("circle", { r: 24, class: "extra-halo" }, g);
      g.classList.add("pictured");
      picture(g, PLACE_ART.lightPortal, 58, "place-img");
      // a still, invisible circle on top takes the tap (the turning picture alone missed taps on a phone)
      el("circle", { r: 34, class: "hit-area" }, g);
      const label = el("text", { class: "extra-label", y: 38 }, g);
      label.textContent = open ? T`Gaismas portāls` : T`Portāls`;
      if (open) {
        // it leads to the sector's light realm, a map of its own
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Gaismas portāls`);
        g.dataset.portal = info.id;
      }
      trailHider(reveal)(g, info.id);
    }

    /** A treasure chest on the map; tappable while it waits to be opened. */
    /**
     * Sector 5 under the police: the arena, a big planet in the middle, and
     * the three chests of the merchant's old maps down the middle column.
     */
    function drawPolice(info, H, parent, reveal, pos = {}, view = null) {
      if (!info) return;
      const svg = parent.ownerSVGElement;
      const hide = trailHider(reveal);
      const RS = rowStep(levels.parseStop(info.arena).sector);
      const y = (row) => H - PAD - row * RS;
      // every planet of the sector, and every place put down here: nothing goes on top of anything
      const planets = Object.values(pos).filter((pt) => Array.isArray(pt));
      // (each with its own size: [x, y, r]; the room left is the gap to the nearest edge)
      const taken = planets.map(([x, y]) => [x, y, 24]);
      // (and every place already drawn in this sector: the outposts, the shop, the mines… the warehouse sat on an outpost)
      for (const st of Object.values(stops)) if (st && st.svg === svg) taken.push([st.x, st.y, 34]);
      const room = ([sx, sy]) => Math.min(Infinity, ...taken.map(([ox, oy, r = 24]) => Math.hypot(ox - sx, oy - sy) - r));
      const inside = ([sx]) => sx > 40 && sx < W - 40;
      /** A dashed side road from a planet to a place (drawn under everything). */
      const spur = (a, b, lit = false) => parent.insertBefore(el("path", { d: `M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}`, class: `map-route dashed${lit ? " lit" : ""}` }), parent.firstChild);
      /** A place in the middle between the two branches: a side road to the nearest planet on each side. */
      const sides = (at, lit) => {
        for (const left of [true, false]) {
          const near = planets.filter(([px, py]) => (left ? px < at[0] - 20 : px > at[0] + 20) && Math.abs(py - at[1]) < RS * 1.3).sort((p, q) => Math.hypot(p[0] - at[0], p[1] - at[1]) - Math.hypot(q[0] - at[0], q[1] - at[1]))[0];
          if (near) spur(near, at, lit);
        }
      };
      // two chests in the middle between the forks' branches, the third out beside the long road after them
      const sec = levels.parseStop(info.arena).sector;
      const road = (k) => pos[`${sec}:r${k}`];
      const aside = (p, dy = 0) => (p ? [p[0] < W / 2 ? W * 0.76 : W * 0.24, p[1] + dy] : [W / 2, y(12.4)]);
      const spots = [[W / 2, y(6)], [W / 2, y(10)], aside(road(7), -RS * 0.2)];
      // (an old chest opens only once the road has brought us up to it: not one far ahead)
      const reached = (spot) => Object.entries(pos).some(([id, p]) => id.startsWith(`${sec}:`) && view?.done?.has(id) && p && p[1] <= spot[1] + RS * 0.6);
      info.chests.forEach((c, k) => {
        if (c.shown === false) return; // its map is still on the merchant's shelf
        const near = c.opened || reached(spots[k]);
        const g = drawChest(c.id, { [c.id]: spots[k] }, c.opened, !c.opened && near, parent);
        g.querySelector(".extra-label").textContent = c.opened ? T`Atvērta` : near ? T`Vecā lāde ${k + 1}` : T`Vecā lāde ${k + 1} · tālāk`;
        if (!near) g.classList.add("far");
        sides(spots[k], !c.opened);
        taken.push([...spots[k], 24]);
        hide(g, c.id);
      });
      // the arena: past both forks, beside the first planet of the long road
      const at = aside(road(4), -RS * 0.35);
      taken.push([...at, 48]);
      // the pirates' jail with Kais in it, beside the sector's first planet; then his trap, then the cave's mouth
      const j = info.jail;
      const first = pos[`${levels.parseStop(info.arena).sector}:r1`];
      // (the sector's name sits just under its first planet: keep clear of it)
      if (first) taken.push([W / 2, first[1] + 74, 70]);
      if (j && first) {
        const offs = [[-1.3, 0.55], [1.3, 0.55], [-1.3, 0.15], [1.3, 0.15], [-1.1, 0.95], [1.1, 0.95]].map(([dx, dy]) => [first[0] + dx * 74, first[1] - dy * STEP]).filter(inside);
        const jp = offs.find((o) => room(o) >= 40) || offs.reduce((a, b) => (room(b) > room(a) ? b : a), offs[0]);
        taken.push([...jp, 26]);
        spur(first, jp, !j.done);
        const jg = el("g", { class: `extra wreck${j.done ? " opened" : " ready"}`, transform: `translate(${jp[0]} ${jp[1]})` }, parent);
        stops[j.id] = { svg, x: jp[0], y: jp[1] };
        el("circle", { r: 22, class: "extra-halo" }, jg);
        el("circle", { r: 17, class: "extra-body" }, jg);
        jg.classList.add("pictured");
        picture(jg, PLACE_ART.pirates, 48, "place-img");
        const jl = el("text", { class: "extra-label", y: 36 }, jg);
        jl.textContent = j.done ? T`Tukšs cietums` : T`Pirātu cietums`;
        if (!j.done) {
          jg.setAttribute("tabindex", "0");
          jg.setAttribute("role", "button");
          jg.setAttribute("aria-label", jl.textContent);
          jg.dataset.stop = j.id;
        }
        hide(jg, j.id);
        const cave = j.cave;
        if (cave) {
          const dir = jp[0] > first[0] ? 1 : -1;
          const cands = [[dir * 0.2, 1.05], [dir * 0.9, 0.7], [dir * 0.9, -0.2], [0, -1]].map(([dx, dy]) => [jp[0] + dx * 74, jp[1] - dy * STEP]).filter(inside);
          const cp = cands.find((o) => room(o) >= 40) || cands.reduce((a, b) => (room(b) > room(a) ? b : a), cands[0]);
          taken.push([...cp, 26]);
          spur(jp, cp, cave.kind === "cave");
          const cg = el("g", { class: `extra cave-mouth ${cave.kind}${cave.cleared ? " opened" : " ready"}`, transform: `translate(${cp[0]} ${cp[1]})` }, parent);
          stops[cave.id] = { svg, x: cp[0], y: cp[1] };
          el("circle", { r: 24, class: "extra-halo" }, cg);
          cg.classList.add("pictured");
          picture(cg, cave.kind === "cave" ? PLACE_ART.anomaly : PLACE_ART.chest, 50, "place-img");
          const cl = el("text", { class: "extra-label", y: 40 }, cg);
          cl.textContent = cave.kind === "cave" ? (cave.cleared ? T`Ala iztīrīta` : T`Kristālu ala`) : T`Kaisa karte: ala?`;
          cg.setAttribute("tabindex", "0");
          cg.setAttribute("role", "button");
          cg.setAttribute("aria-label", cl.textContent);
          cg.dataset.stop = cave.id;
          hide(cg, cave.id);
        }
      }
      // the warehouse's three rooms: a small side road off the planet where the job was taken
      const h = info.heist;
      const from = h && (pos[h.at] || (stops[h.at] && [stops[h.at].x, stops[h.at].y]) || first);
      if (h && from) {
        // a row of three, sideways off the planet (towards the middle, or outwards, a little up or down): the first way that is clear
        // (straight sideways, or slanting up or down, or a short column beside it: the one with the most room around it)
        const ways = [];
        for (const dir of [-1, 1]) {
          for (const dy of [0, 0.45, -0.45, 0.9, -0.9]) ways.push([1, 2, 3].map((k) => [from[0] + dir * 46 * k, from[1] - dy * STEP]));
          for (const slope of [0.4, -0.4]) ways.push([1, 2, 3].map((k) => [from[0] + dir * 40 * k, from[1] - slope * STEP * k]));
          for (const up of [1, -1]) ways.push([1, 2, 3].map((k) => [from[0] + dir * 52, from[1] - up * (k - 1) * 0.55 * STEP]));
        }
        const fits = ways.filter((w) => w.every(inside));
        const space = (w) => Math.min(...w.map(room));
        const way = fits.reduce((a, b) => (space(b) > space(a) ? b : a), fits[0]);
        let prev = from;
        h.rooms.forEach((id, k) => {
          const rp = way[k];
          taken.push([...rp, 20]);
          const doneRoom = k + 1 < h.step || h.done;
          const now = !h.done && id === h.room;
          spur(prev, rp, !doneRoom);
          prev = rp;
          const rg = el("g", { class: `extra chest heist${doneRoom ? " opened" : now ? " ready" : " locked"}`, transform: `translate(${rp[0]} ${rp[1]})` }, parent);
          stops[id] = { svg, x: rp[0], y: rp[1] };
          if (k === 0) stops[h.id] = stops[id];
          el("circle", { r: 19, class: "extra-halo" }, rg);
          el("circle", { r: 15, class: "extra-body" }, rg);
          rg.classList.add("pictured");
          picture(rg, PLACE_ART.station, 40, "place-img");
          if (now || (h.done && k === h.rooms.length - 1)) {
            const hl = el("text", { class: "extra-label", y: 32 }, rg);
            hl.textContent = h.done ? T`Noliktava uzlauzta` : T`Noliktava ${h.step}/${h.of}`;
          }
          if (now) {
            rg.setAttribute("tabindex", "0");
            rg.setAttribute("role", "button");
            rg.setAttribute("aria-label", T`Noliktava ${h.step}/${h.of}`);
            rg.dataset.chest = id;
          }
          hide(rg, h.id);
        });
      }
      // a small police station off a planet near the end of the sector, to its right: where a pirate can pay back what he stole
      const pd = info.precinct;
      const pdFrom = pd && (pos[pd.at] || (stops[pd.at] && [stops[pd.at].x, stops[pd.at].y]));
      if (pd && pdFrom) {
        const cands = [[1, 0], [1, 0.4], [1, -0.4], [-1, 0], [-1, 0.4]].map(([dx, dy]) => [pdFrom[0] + dx * 82, pdFrom[1] - dy * STEP]).filter(inside);
        const pp = cands.find((o) => room(o) >= 40) || cands.reduce((a, b) => (room(b) > room(a) ? b : a), cands[0]);
        taken.push([...pp, 26]);
        spur(pdFrom, pp, pd.calls);
        const pg = el("g", { class: `extra precinct ${pd.calls ? "ready" : "quiet ready"}`, transform: `translate(${pp[0]} ${pp[1]})` }, parent);
        stops[pd.id] = { svg, x: pp[0], y: pp[1] };
        el("circle", { r: 22, class: "extra-halo" }, pg);
        el("circle", { r: 18, class: "extra-body" }, pg);
        pg.classList.add("pictured");
        picture(pg, PLACE_ART.precinct, 46, "place-img");
        const pl = el("text", { class: "extra-label", y: 36 }, pg);
        pl.textContent = T`Policijas iecirknis`;
        pg.setAttribute("tabindex", "0");
        pg.setAttribute("role", "button");
        pg.setAttribute("aria-label", pl.textContent);
        pg.dataset.precinct = pd.id;
      }
      // Rex's secret bypass: from the arena round the edge of the map, past the police, to the boss
      const by = info.bypass;
      const boss = pos[`${levels.parseStop(info.arena).sector}:boss`];
      if (by && boss) {
        // evenly from the arena up to the boss, zig-zagging a little along the right edge
        const pts = by.ids.map((_, k) => {
          const t = (k + 1) / (by.ids.length + 1);
          return [W * (k % 2 ? 0.94 : 0.9), at[1] + (boss[1] - at[1]) * t];
        });
        let prev = at;
        by.ids.forEach((id, k) => {
          const bp = pts[k];
          const done = by.done[k];
          const now = by.next === id;
          spur(prev, bp, !done);
          prev = bp;
          const bg = el("g", { class: `extra bypass-stop${done ? " opened" : now ? " ready" : " locked"}`, transform: `translate(${bp[0]} ${bp[1]})` }, parent);
          stops[id] = { svg, x: bp[0], y: bp[1] };
          el("circle", { r: 20, class: "extra-halo" }, bg);
          el("circle", { r: 16, class: "extra-body" }, bg);
          const n = el("text", { class: "bypass-no", y: 5 }, bg);
          n.textContent = String(k + 1);
          if (k === 0 || now) {
            // (its name to the left: the node sits at the very edge)
            const bl = el("text", { class: "extra-label", x: 14, y: 34, "text-anchor": "end" }, bg);
            bl.textContent = T`Rex apvedceļš`;
          }
          if (now) {
            bg.setAttribute("tabindex", "0");
            bg.setAttribute("role", "button");
            bg.setAttribute("aria-label", T`Rex apvedceļš ${k + 1}/${by.ids.length}`);
            bg.dataset.stop = id;
          }
          hide(bg, id);
        });
        spur(prev, boss, by.done.every(Boolean));
      }
      // the arena: a side road from the long road's first planet; it opens once the road has brought us up to it
      // (closed to us after Rex threw us out: until sector 6 is done)
      const open = info.arenaOpen !== false && !info.arenaBanned;
      // (not reached yet: no arena on the map at all)
      if (info.arenaOpen === false && !info.arenaBanned) return;
      if (road(4)) spur(road(4), at, open);
      else sides(at, open);
      // (a gladiator has nothing left to do there: open, but it no longer calls)
      const g = el("g", { class: `extra arena-planet ${open ? "ready" : "locked"}${info.gladiator ? " quiet" : ""}`, transform: `translate(${at[0]} ${at[1]})` }, parent);
      if (open) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Arēna`);
        g.dataset.arena = info.arena;
      }
      stops[info.arena] = { svg, x: at[0], y: at[1] };
      el("circle", { r: 40, class: "extra-halo" }, g);
      picture(g, PLACE_ART.arena, 84, "planet-img");
      const label = el("text", { class: "extra-label arena-label", y: 54 }, g);
      label.textContent = info.arenaBanned ? T`Arēna slēgta` : T`Arēna`;
      if (info.arenaBanned) {
        // (tapped, Rex says why)
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.dataset.arena = info.arena;
      }
      hide(g, info.arena);
    }

    /** Sector 7: the new black portal the receiver found after the diamonds were stolen. */
    function drawBlackPortal(info, H, parent, reveal) {
      if (!info) return;
      const svg = parent.ownerSVGElement;
      // (once the job is taken, it stands further in: room for its triangle of diamond rooms)
      const at = info.met ? [W * 0.5, H - PAD - 6.9 * STEP] : [W * 0.86, H - PAD - 8.6 * STEP];
      const tri = [[0, -58], [-46, 30], [46, 30]];
      // the triangle's sides light up as its diamonds do
      if (info.met && info.rooms) {
        info.rooms.forEach((r, k) => {
          const nx = info.rooms[(k + 1) % 3];
          const [ax, ay] = tri[k];
          const [bx, by] = tri[(k + 1) % 3];
          el("path", { d: `M ${at[0] + ax} ${at[1] + ay} L ${at[0] + bx} ${at[1] + by}`, class: `portal-edge${r.done && nx.done ? " lit" : ""}` }, parent);
        });
      }
      const g = el("g", { class: `extra black-portal${info.met ? " opened" : " ready"}${info.next === info.core || info.next === info.fight ? " heart-open" : ""}`, transform: `translate(${at[0]} ${at[1]})` }, parent);
      stops[info.id] = { svg, x: at[0], y: at[1] };
      stops[info.core] = { svg, x: at[0], y: at[1] };
      stops[info.fight] = { svg, x: at[0], y: at[1] };
      el("circle", { r: info.met ? 22 : 30, class: "extra-halo" }, g);
      picture(g, PORTAL_ART.portal, info.met ? 50 : 74, "place-img portal-rift");
      const label = el("text", { class: "extra-label", y: info.met ? 62 : 46 }, g);
      label.textContent = info.next === info.fight ? T`Tirgonis` : info.next === info.core ? T`Portāla sirds` : T`Melnais portāls`;
      const tap = (id, name) => {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", name);
        if (id === info.id) g.dataset.blackportal = id;
        else g.dataset.stop = id;
      };
      if (!info.met) tap(info.id, T`Melnais portāls`);
      else if (info.next === info.core || info.next === info.fight) tap(info.next, label.textContent);
      trailHider(reveal)(g, info.id);
      if (!info.met || !info.rooms) return;
      // the diamond rooms round it: dark until held, then lit; the next one to fly to glows
      info.rooms.forEach((r, k) => {
        const [x, y] = [at[0] + tri[k][0], at[1] + tri[k][1]];
        const rg = el("g", { class: `extra diamond-room${r.done ? " opened lit" : ""}${info.next === r.id ? " ready" : ""}`, transform: `translate(${x} ${y})` }, parent);
        stops[r.id] = { svg, x, y };
        el("circle", { r: 22, class: "extra-halo" }, rg);
        picture(rg, r.done ? PORTAL_ART.roomLit : PORTAL_ART.room, 52, "place-img");
        if (info.next === r.id) {
          rg.setAttribute("tabindex", "0");
          rg.setAttribute("role", "button");
          rg.setAttribute("aria-label", T`Dimanta istaba`);
          rg.dataset.stop = r.id;
        }
        trailHider(reveal)(rg, r.id);
      });
    }

    /** The sector's middle stop: the pirate king's great base, or the monster sitting on the pirates' main base. */
    function drawMid(mid, [x, y], done, next, fogged, parent, ctx) {
      if (mid.tentacles) return drawMonster(mid, [x, y], done, next, fogged, parent, ctx);
      const svg = parent.ownerSVGElement;
      const king = mid.kind === "kingBase";
      const g = el("g", { class: `extra mid-stop ${king ? "king-base" : "monster"}${next ? " ready" : ""}${done ? " opened" : ""}`, transform: `translate(${x} ${y})` }, parent);
      stops[mid.id] = { svg, x, y };
      el("circle", { r: 30, class: "extra-halo" }, g);
      el("circle", { r: 24, class: "extra-body" }, g);
      g.classList.add("pictured");
      if (king) {
        // big, the planet in the crescent's hollow (under the crown, between its horns)
        const S = 160;
        el("image", { href: PLACE_ART.kingBase, x: -S / 2, y: -S * 0.6, width: S, height: S, class: "king-base-img" }, g);
      } else picture(g, PLACE_ART.boss, 66, "place-img");
      const label = el("text", { class: "extra-label", y: king ? 80 : 46 }, g);
      label.textContent = king ? T`Pirātu karaļa bāze` : T`Briesmonis`;
      if (next && !fogged) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", label.textContent);
        g.dataset.stop = mid.id;
      }
    }

    /**
     * Sector 8's monster on the map: its body with the closed eye, and four
     * tentacles swaying out to the sides. Once the road reaches it, targets
     * lock on the tentacles: each one a room; beaten, it withers grey. All
     * four gone, the target is on the body itself.
     */
    function drawMonster(mid, [x, y], done, next, fogged, parent, { pos, isDone, isNext, sideOpen }) {
      const svg = parent.ownerSVGElement;
      const g = el("g", { class: `extra mid-stop monster-map${done ? " opened" : ""}`, transform: `translate(${x} ${y})` }, parent);
      stops[mid.id] = { svg, x, y };
      const armsOut = mid.tentacles.filter((id) => !isDone(id)).length;
      // the tentacles first (under the body), each from the body out to its own stop
      mid.tentacles.forEach((id, k) => {
        const [tx, ty] = pos[id];
        // (a later monster's tentacle grows out of its own socket on the body; the first one's from the middle)
        const so = socketOf(mid, k);
        const ox = so ? so.x : 0;
        const oy = so ? so.y : 0;
        const dx = tx - x - ox;
        const dy = ty - y - oy;
        const len = Math.hypot(dx, dy);
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        const dead = isDone(id);
        const open = !fogged && !dead && (isNext(id) || sideOpen(id));
        const arm = el("g", { class: `monster-arm${dead ? " dead" : ""}${open ? " ready" : ""}`, transform: `translate(${ox.toFixed(1)} ${oy.toFixed(1)}) rotate(${ang})` }, g);
        const size = so ? len * 1.35 : len * 1.25;
        const sway = el("g", { class: `arm-sway arm-sway-${k % 2}` }, arm);
        const pic = (href, cls) => el("image", { href, x: -size / 2, y: -len - size * 0.12, width: size, height: size, class: cls }, sway);
        if (dead) pic(TENTACLE_ART.dead, "arm-img");
        else {
          // (one picture swaying: a second pose flipped in over it read as eight legs, flickering)
          pic(TENTACLE_ART.a, "arm-img");
        }
        // (where the ship waits after beating it: on the tentacle, kept inside the map)
        stops[id] = { svg, x: Math.max(30, Math.min(W - 30, tx)), y: ty };
        if (open) {
          // the target on its tip: tap it and fly there to fight
          const t = el("g", { class: "monster-target", transform: `translate(${tx} ${ty})`, tabindex: "0", role: "button", "aria-label": T`Taustekļis` }, parent);
          t.dataset.stop = id;
          const zoom = el("g", { class: "target-in" }, t);
          el("circle", { r: 26, class: "target-hit" }, zoom);
          targetPic(zoom, 18);
        }
      });
      const body = el("g", { class: `monster-body body-${mid.body || 0}` }, g);
      // (beaten: what is left of it, grey and torn, its dead tentacles round it)
      picture(body, done ? TENTACLE_ART.deadBody : monsterArt(mid.body), MONSTER_BODIES[mid.body] ? MONSTER_SIZE : 120, done ? "place-img monster-dead" : "place-img");
      // (a later monster's name over it: its lower tentacles hang under it)
      // all four tentacles gone: the target sits on the body (the eye)
      if (next && !fogged && !armsOut && !done) {
        // (and the monster itself pulses: it is the one to fight now)
        g.classList.add("eye-open");
        const t = el("g", { class: "monster-target eye", transform: `translate(${x} ${y})`, tabindex: "0", role: "button", "aria-label": T`Briesmonis` }, parent);
        t.dataset.stop = mid.id;
        const zoom = el("g", { class: "target-in" }, t);
        el("circle", { r: 44, class: "target-hit" }, zoom);
        targetPic(zoom, 34);
      }
    }

    /**
     * The last sector: five tentacles out of the black hole, reaching down
     * to where the road comes in. One at a time, in turn; beaten, it withers grey.
     */
    function drawFinale(layout, pos, stopLayer, { isDone, isNext, fogged }) {
      const svg = stopLayer.ownerSVGElement;
      const [bx, by] = pos[layout.boss];
      const left = bx - FINALE_W / 2;
      const top = by - FINALE_H / 2;
      stops[layout.boss] = { svg, x: bx, y: by };
      // (beaten: it is gone, tentacles and all; where it was, a small light stays: tapped, his words and his photo)
      if (!fogged && isDone(layout.boss) && brussGone) {
        const m = el("g", { class: "extra finale-memorial", transform: `translate(${bx} ${by})`, tabindex: "0", role: "button", "aria-label": "Brūss" }, stopLayer);
        m.dataset.stop = layout.boss;
        el("circle", { r: 46, class: "memorial-halo" }, m);
        el("circle", { r: 15, class: "memorial-core" }, m);
        el("path", { d: "M0 -30 L5 -5 L30 0 L5 5 L0 30 L-5 5 L-30 0 L-5 -5 Z", class: "memorial-star" }, m);
      }
      if (fogged || isDone(layout.boss)) return;
      const g = el("g", { class: "extra finale" }, stopLayer);
      const target = (id, [tx, ty], r, label, cls = "") => {
        const t = el("g", { class: `monster-target${cls}`, transform: `translate(${tx} ${ty})`, tabindex: "0", role: "button", "aria-label": label }, stopLayer);
        t.dataset.stop = id;
        const zoom = el("g", { class: "target-in" }, t);
        el("circle", { r: r + 8, class: "target-hit" }, zoom);
        targetPic(zoom, r);
      };
      // the tentacles first (behind the body), hanging from its sockets
      layout.finale.forEach((id, k) => {
        const [sx, sy] = FINALE_SOCKETS[k];
        const x0 = left + sx * FINALE_W;
        const y0 = top + sy * FINALE_H - 46; // (its root under the body's lower edge)
        const [tx, ty] = pos[id];
        const len = Math.hypot(tx - x0, ty - y0);
        // (the drawn tentacles hang from their root at the top of the picture: +y turned toward the tip)
        const ang = (Math.atan2(ty - y0, tx - x0) * 180) / Math.PI - 90;
        const dead = isDone(id);
        const open = !dead && isNext(id);
        const arm = el("g", { class: `monster-arm finale-arm${dead ? " dead" : ""}${open ? " ready" : ""}`, transform: `translate(${x0.toFixed(1)} ${y0.toFixed(1)}) rotate(${ang.toFixed(1)})` }, g);
        const sway = el("g", { class: `arm-sway arm-sway-${k % 2}` }, arm);
        // each its own picture, never stretched: as long as the way to its tip, as wide as that makes it
        const [href, aspect, rootX] = dead ? FINALE_DEAD[k % FINALE_DEAD.length] : FINALE_TENT[k % FINALE_TENT.length];
        const h = len * 1.06;
        const w = h * aspect;
        el("image", { href, x: -w * rootX, y: -h * 0.03, width: w, height: h, class: "arm-img" }, sway);
        stops[id] = { svg, x: tx, y: ty };
        if (open) target(id, [tx, ty], 18, T`Taustekļis`);
      });
      // the body: as wide as the map; it breathes and blinks
      const body = el("g", { class: `finale-body${isDone(layout.boss) ? " dead" : ""}` }, g);
      el("image", { href: FINALE_ART.body, x: left, y: top, width: FINALE_W, height: FINALE_H, class: "finale-img" }, body);
      const part = (href, [x1, y1, x2, y2], cls) => el("image", { href, x: left + x1 * FINALE_W, y: top + y1 * FINALE_H, width: (x2 - x1) * FINALE_W, height: (y2 - y1) * FINALE_H, class: cls }, body);
      part(FINALE_ART.mouth, FINALE_MOUTH, "finale-mouth");
      part(FINALE_ART.eyes, FINALE_EYES, "finale-eyes");
      // all five tentacles cut: the target sits on the thing itself
      if (isNext(layout.boss) && layout.finale.every((id) => isDone(id))) target(layout.boss, [bx, by], 40, T`Melnais caurums`, " eye");
    }

    /** The "merchant's" shop at the end of the flickering road: a station that keeps glitching into a black thing. */
    function drawFakeShop(id, [x, y], ready, done, parent) {
      const svg = parent.ownerSVGElement;
      const g = el("g", { class: `extra fake-shop${ready ? " ready" : ""}${done ? " opened" : ""}`, transform: `translate(${x} ${y})` }, parent);
      stops[id] = { svg, x, y };
      el("circle", { r: 22, class: "extra-halo" }, g);
      el("circle", { r: 17, class: "extra-body" }, g);
      g.classList.add("pictured");
      picture(g, PLACE_ART.station, 50, "place-img fake-real");
      picture(g, RIFT_ART[0], 54, "place-img fake-black", 27);
      const label = el("text", { class: "extra-label", y: 36 }, g);
      label.textContent = done ? T`Tukšums` : T`Tirgotāja noliktava`;
      if (ready) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Tirgotāja noliktava`);
        g.dataset.stop = id;
      }
    }

    function drawChest(id, pos, opened, ready, parent) {
      const svg = parent.ownerSVGElement;
      const [x, y] = pos[id];
      const g = el("g", { class: `extra chest${opened ? " opened" : ""}${ready ? " ready" : ""}`, transform: `translate(${x} ${y})` }, parent);
      stops[id] = { svg, x, y };
      el("circle", { r: 22, class: "extra-halo" }, g);
      el("circle", { r: 17, class: "extra-body" }, g);
      g.classList.add("pictured");
      picture(g, PLACE_ART.chest, 46, "place-img");
      const label = el("text", { class: "extra-label", y: 36 }, g);
      label.textContent = opened ? T`Atvērta` : T`Dārgumu lāde`;
      if (ready) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Dārgumu lāde`);
        g.dataset.chest = id;
      }
      return g;
    }

    /**
     * Pirates. A road attack shows as "?" until it is fought; an ambush (on
     * the way to a planet, or after the treasure chest) is invisible until it
     * has happened. After a fight the place keeps a flag: struck when they
     * were beaten, red when they robbed the ship. Robbers sit in a small base
     * one step aside, which can be attacked until it falls.
     */
    function drawPirates(s, layout, pos, view, line, parent, reveal = null) {
      const svg = parent.ownerSVGElement;
      const H = Number(svg.getAttribute("viewBox").split(" ")[3]);
      for (const p of view.pirates(s)) {
        if (p.kind === "hideout") {
          if (p.visible) drawHideout(s, p, line, parent, trailHider(reveal), view);
          continue;
        }
        let at = null;
        if (pos[p.id]) at = pos[p.id]; // on the road itself (sector 6's raid and duels)
        else if (p.anchor && pos[p.anchor]) {
          // halfway along the flight to the planet they guard
          let prev;
          if (p.prev) prev = p.prev;
          else if (p.fork === 1) prev = layout.road[layout.road.length - 1];
          else {
            const f0 = layout.forks.find((f) => f.k === p.fork - 1);
            const second = view.routes[f0.id] === "L" ? "R" : "L";
            prev = f0[second][f0[second].length - 1];
          }
          if (!pos[prev]) continue;
          const [x0, y0] = pos[prev];
          const [x1, y1] = pos[p.anchor];
          at = [(x0 + x1) / 2, (y0 + y1) / 2];
        } else if (p.kind === "chest") {
          const secret = view.extras && view.extras(s).secret;
          if (!secret || !pos[secret.chest]) continue;
          // beside the chest, between it and the start of the road
          at = [W * 0.3, pos[secret.chest][1] + STEP * 0.35];
        }
        if (!at) continue;
        const [x, y] = at;
        stops[p.id] = { svg, x, y };
        if (p.armed && p.kind === "chest") {
          // the raid after the chest: pirates rise out of nowhere and blink
          const g = el("g", { class: `pirate-node raid armed${view.fx && view.fx.raid ? " rising" : ""}`, transform: `translate(${x} ${y})` }, parent);
          const spots = [[-14, 4], [14, -4]];
          spots.forEach(([dx, dy], k) => {
            const ship = el("g", { class: "raid-ship", style: `--k:${k}`, transform: `translate(${dx} ${dy})` }, g);
            el("circle", { r: 15, class: "pirate-body" }, ship);
            el("image", { href: PLACE_ART.pirates, x: -13, y: -13, width: 26, height: 26, class: "pirate-mark" }, ship);
          });
          const label = el("text", { class: "extra-label", y: 40 }, g);
          label.textContent = T`Pirāti!`;
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "button");
          g.setAttribute("aria-label", T`Pirāti uzbrūk`);
          g.dataset.stop = p.id;
          continue;
        }
        // nothing marks the place until we fly up to it: then they attack, and the mark stays
        // (their base may show before that: others fled to it)
        const next = view.next === p.id;
        // a raid or a duel on the road: always on the map (dim until it is our turn); never a base
        if (p.kind === "duel" || p.kind === "raid") {
          if (p.result || next) drawPirateNode(p, x, y, parent);
          else {
            const g = el("g", { class: "planet locked mist pirate-ahead", transform: `translate(${x} ${y})` }, parent);
            el("circle", { r: 15, class: "pirate-body" }, g);
            el("image", { href: PLACE_ART.pirates, x: -13, y: -13, width: 26, height: 26, class: "pirate-mark" }, g);
          }
          continue;
        }
        if (!p.result && !next && !p.fled) continue;
        if (p.result || next) drawPirateNode(p, x, y, parent);
        // a patrol that belongs to another base: no base of its own here
        if ((p.result || p.fled) && !p.home) drawPirateBase(p, x, y, line, parent, svg, H, pos);
      }
    }

    /** Where pirates attacked: their mark, with the fight's outcome. */
    function drawPirateNode(p, x, y, parent) {
      const state = p.result === "won" || p.result === "base" ? "beaten" : p.result === "lost" ? "robbed" : "ready";
      if (state === "ready") {
        // before anything happened it is just a place on the road: they jump us there
        // with a planet beyond them, that planet glows as the next one: this spot only marks the road
        const g = el("g", { class: `planet plain-stop${p.anchor ? "" : " next"}`, transform: `translate(${x} ${y})` }, parent);
        el("circle", { r: 24, class: "planet-halo" }, g);
        el("circle", { r: 14, class: "planet-body plain-body" }, g);
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Lidot tālāk`);
        g.dataset.stop = p.id;
        return;
      }
      const g = el("g", { class: `pirate-node ${state}`, transform: `translate(${x} ${y})` }, parent);
      el("circle", { r: 24, class: "extra-halo" }, g);
      el("circle", { r: 18, class: "pirate-body" }, g);
      // their mark: blinking while they attack, faded once they fled, red when they robbed us
      el("image", { href: PLACE_ART.pirates, x: -14, y: -14, width: 28, height: 28, class: "pirate-mark" }, g);
      const label = el("text", { class: "extra-label", y: 36 }, g);
      label.textContent = state === "beaten" ? T`Aizbēga` : T`Aplaupīja`;
    }

    /** Their base, one step aside from where they attacked (above the road start for a chest raid). */
    function drawPirateBase(p, x, y, line, parent, svg, H, pos = {}) {
      const dir = x < W / 2 ? -1 : 1;
      // out to the side, on the spot nearby farthest from every planet (and its label)
      const planets = Object.values(pos).filter((q) => Array.isArray(q));
      // and everything already drawn on this map (a chest, a shop, the secret road's stars)
      for (const st of Object.values(stops)) if (st && st.svg === svg && (st.x !== x || st.y !== y)) planets.push([st.x, st.y]);
      // the roads too: points along every route drawn so far
      const roadPts = [];
      for (const r of svg.querySelectorAll("path.map-route")) {
        const len = r.getTotalLength ? r.getTotalLength() : 0;
        for (let d = 0; d <= len; d += 14) {
          const pt = r.getPointAtLength(d);
          roadPts.push([pt.x, pt.y]);
        }
      }
      // and the words on the map (sector branch names, place labels)
      for (const t of svg.querySelectorAll("text")) {
        try {
          const bb = t.getBBox();
          if (!bb.width) continue;
          for (let d = 0; d <= bb.width; d += 14) roadPts.push([bb.x + d, bb.y + bb.height / 2]);
        } catch (e) {
          // not laid out yet: skip it
        }
      }
      const room = ([cx, cy]) =>
        Math.min(
          Math.min(...planets.map(([px, py]) => Math.hypot(px - cx, (py - cy) * (py > cy ? 1.6 : 1))), 999),
          Math.min(...roadPts.map(([px, py]) => Math.hypot(px - cx, py - cy) * 1.4), 999),
        );
      const spots = [];
      for (const r of [70, 85, 100]) {
        for (let a = 0; a < 360; a += 30) {
          const t = (a * Math.PI) / 180;
          const cx = x + Math.cos(t) * r;
          const cy = y + Math.sin(t) * r * 0.8;
          // (the chest's pirates sit low in the corner: their base may go nearer the bottom edge)
          if (cx < 30 || cx > W - 30 || cy < 40 || cy > H - (p.kind === "chest" ? 20 : 40)) continue;
          // a little preference for the outer side, as before
          spots.push([cx, cy, room([cx, cy]) + (Math.sign(cx - x) === dir ? 6 : 0)]);
        }
      }
      spots.sort((a, b) => b[2] - a[2]);
      const fallback = p.kind === "chest" ? [W * 0.47, y - STEP * 0.55] : [Math.max(30, Math.min(W - 30, x + dir * 78)), Math.min(H - 40, y + 14)];
      const [bx, by] = spots.length ? spots[0] : fallback;
      line([[x, y], [bx, by]], false, " spur");
      stops[p.base] = { svg, x: bx, y: by };
      const bg = el("g", { class: `pirate-base${p.baseDone ? " taken" : " ready"}`, transform: `translate(${bx} ${by})` }, parent);
      el("circle", { r: 24, class: "extra-halo" }, bg);
      el("path", { d: "M-16 6 L-12 -6 L-3 -12 L9 -10 L16 -1 L13 9 L2 13 L-10 12 Z", class: "base-rock" }, bg);
      // no label: the rock and its flag say it (a word here only crowds the road's labels)
      drawFlag(bg, p.baseDone, -2);
      if (!p.baseDone) {
        bg.setAttribute("tabindex", "0");
        bg.setAttribute("role", "button");
        bg.setAttribute("aria-label", T`Pirātu bāze: uzbrukt`);
        bg.dataset.stop = p.base;
      }
    }

    /**
     * The pirates' lair, shown once the stranger's ship signal leads there:
     * from the bar (the trap of its fork) a dashed red trail zigzags down the
     * middle of the map through the guard posts to their base.
     */
    function drawHideout(s, p, line, parent, hide, view) {
      const svg = parent.ownerSVGElement;
      const from = stops[`${s}:t${p.fork}`];
      if (!from) return;
      const ids = [...p.levels, p.base];
      const at = {};
      ids.forEach((id, j) => {
        const zig = [0, 28, -28][j % 3];
        at[id] = [W * 0.53 + zig, from.y + STEP * (1.3 + j * 0.55)];
      });
      const lit = (id) => p.done.has(id) || p.next === id;
      // the first stretch is long and winding: they hid themselves well, deep down
      const [fx, fy] = [from.x, from.y];
      const wind = [[fx, fy], [W * 0.5, fy + STEP * 0.35], [W * 0.38, fy + STEP * 0.75], [W * 0.6, fy + STEP * 1.05], at[ids[0]]];
      hide(line(wind, lit(ids[0]), " hideout"), ids[0]);
      for (let j = 1; j < ids.length; j++) hide(line([at[ids[j - 1]], at[ids[j]]], lit(ids[j]), " hideout"), ids[j]);
      p.levels.forEach((id) => {
        const [x, y] = at[id];
        const done = p.done.has(id);
        const next = p.next === id;
        const g = el("g", { class: `pirate-node lair ${done ? "beaten" : next ? "ready" : "locked"}`, transform: `translate(${x} ${y})` }, parent);
        hide(g, id);
        stops[id] = { svg, x, y };
        el("circle", { r: 20, class: "extra-halo" }, g);
        el("circle", { r: 15, class: "pirate-body" }, g);
        el("image", { href: PLACE_ART.pirates, x: -12, y: -12, width: 24, height: 24, class: "pirate-mark" }, g);
        if (done || next) {
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "button");
          g.setAttribute("aria-label", T`Pirātu slēptuve`);
          g.dataset.stop = id;
        }
      });
      const [bx, by] = at[p.base];
      stops[p.base] = { svg, x: bx, y: by };
      const ready = p.next === p.base;
      const bg = el("g", { class: `pirate-base lair-base${p.baseDone ? " taken" : ready ? " ready" : " locked"}`, transform: `translate(${bx} ${by})` }, parent);
      hide(bg, p.base);
      el("circle", { r: 24, class: "extra-halo" }, bg);
      el("path", { d: "M-16 6 L-12 -6 L-3 -12 L9 -10 L16 -1 L13 9 L2 13 L-10 12 Z", class: "base-rock" }, bg);
      drawFlag(bg, p.baseDone, -2);
      const bl = el("text", { class: "extra-label", y: 34 }, bg);
      bl.textContent = p.baseDone ? T`Slēptuve krita` : T`Pirātu slēptuve`;
      if (ready) {
        bg.setAttribute("tabindex", "0");
        bg.setAttribute("role", "button");
        bg.setAttribute("aria-label", T`Pirātu slēptuve: uzbrukt`);
        bg.dataset.stop = p.base;
      }
    }

    /**
     * The pirates' black flag on its pole, skull and crossbones on it. When
     * their base falls, the pole is snapped and the flag hangs, grey.
     */
    function drawFlag(g, fallen, dy = 0) {
      const f = el("g", { class: `pirate-flag${fallen ? " fallen" : ""}`, transform: `translate(0 ${dy})${fallen ? " rotate(38 -7 12)" : ""}` }, g);
      el("path", { d: "M-7 12 V-14", class: "flag-pole" }, f);
      el("path", { d: "M-7 -14 C-1 -16 4 -11 13 -14 V2 C4 1 -1 -3 -7 -1 Z", class: "flag-cloth" }, f);
      el("use", { href: "#i-jolly", x: -3, y: -14, width: 13, height: 13, class: "flag-jolly" }, f);
    }

    /**
     * The villain's trap. Until the player has been there it is only a "?":
     * what waits there is a surprise. Once tried it shows its lock, whose ring
     * fills with the points collected. Broken, it becomes the sector's mine
     * (see below) or an outpost, a small trading post.
     */
    function drawTrap(f, [x, y], view, fogged, parent, taken = []) {
      const t = view.traps(f.trap);
      const open = t.open;
      const ready = !fogged && (view.next === f.trap || Boolean(view.sideOpen && view.sideOpen.has(f.trap)));
      // (a place the black anomaly holds shows itself: no question mark)
      const mystery = !open && !t.tried && !t.black;
      const g = el("g", { class: `trap${open ? " open" : ready ? " ready" : " locked"}${mystery ? " mystery" : ""}${open && shopsShut ? " closed" : ""}`, transform: `translate(${x} ${y})` }, parent);
      stops[f.trap] = { svg: parent.ownerSVGElement, x, y };
      el("circle", { r: 24, class: "trap-body" }, g);
      // broken, the putty's shop stands here instead (drawn with the extras)
      if (open && t.reward === "shop") g.style.display = "none";
      const label = el("text", { class: "trap-label", y: 44 }, g);
      if (t.held && !open) {
        // held by pirates: their ships circle the place (an ordinary pirate fight frees it)
        g.classList.add("held", "pictured");
        picture(g, PLACE_ART.pirates, 40, "place-img");
        const ring = el("g", { class: "siege-ring" }, g);
        for (const deg of [200, 270, 340]) {
          const a = (deg * Math.PI) / 180;
          const ship = el("g", { class: "pirate-node siege-ship", transform: `translate(${(Math.cos(a) * 34).toFixed(1)} ${(Math.sin(a) * 34).toFixed(1)})` }, ring);
          el("circle", { r: 11, class: "pirate-body" }, ship);
          el("image", { href: PLACE_ART.pirates, x: -10, y: -10, width: 20, height: 20, class: "pirate-mark" }, ship);
        }
        label.textContent = t.bar ? T`Pirātu ieņemts bārs` : T`Pirātu ieņemts`;
        label.setAttribute("y", 54);
      } else if (mystery) {
        const q = el("text", { class: "trap-q", y: 9 }, g);
        q.textContent = "?";
        label.textContent = T`Nezināms`;
      } else if (open && (t.reward === "outpost" || t.reward === "bar")) {
        g.classList.add("outpost");
        if (t.reward === "bar") {
          // a bar: a cocktail glass with a slice, under a neon glow
          g.classList.add("bar");
          // (freed, and someone waits inside: it calls us in, so we know to go there)
          if (t.calling) g.classList.add("ready");
          el("path", { d: "M-11 -12 H11 L1 0 V9 H6 M-6 9 H1", class: "bar-glass" }, g);
          el("circle", { cx: 8, cy: -12, r: 4, class: "bar-slice" }, g);
          label.textContent = t.bar;
        } else {
          g.classList.add("pictured");
          picture(g, PLACE_ART.station, 54, "place-img");
          label.textContent = T`Priekšpostenis`;
        }
        if (!fogged) {
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "button");
          g.setAttribute("aria-label", label.textContent);
          g.dataset.outpost = f.trap;
        }
      } else {
        const ring = el("circle", { r: 29, class: "trap-progress", pathLength: 100, transform: "rotate(-90)" }, g);
        ring.setAttribute("stroke-dasharray", `${Math.min(100, (t.points / t.goal) * 100)} 100`);
        g.classList.add("pictured");
        // held by the black anomaly: its own mine and outpost pictures
        const black = !open && t.black;
        if (black) g.classList.add("black-held");
        picture(g, black ? (t.reward === "mine" ? PLACE_ART.mineAnomaly : PLACE_ART.outpostAnomaly) : PLACE_ART.trap, black ? 62 : 54, "place-img");
        label.textContent = open ? T`Uzlauzts` : black && t.reward === "shop" ? T`Ķites ieņemts veikals` : black && !t.tried ? T`Melnā anomālija` : T`Slazds ${Math.min(t.points, t.goal)}/${t.goal}`;
      }
      if (ready) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", t.held ? label.textContent : mystery ? T`Nezināma vieta` : T`Nezināmā slazds: ${t.points} no ${t.goal} punktiem`);
        g.dataset.trap = f.trap;
      }
      // a trap broken in a single attempt: the wreck rises above it
      const wreck = !fogged && open && view.wreck ? view.wreck(f.trap) : null;
      if (wreck) {
        // above the trap, unless a planet stands there: then beside it (never on top of anything)
        const others = taken.filter((pt) => Array.isArray(pt) && Math.hypot(pt[0] - x, pt[1] - y) > 4);
        const spots = [[0, -0.95], [-1, -0.55], [1, -0.55], [-1.1, 0], [1.1, 0], [0, 0.95]].map(([dx, dy]) => [x + dx * 74, y + dy * STEP]);
        const free = spots.filter(([sx]) => sx > 34 && sx < W - 34);
        const room = ([sx, sy]) => Math.min(Infinity, ...others.map(([ox, oy]) => Math.hypot(ox - sx, oy - sy)));
        const [wx, wy] = free.find((sp) => room(sp) >= 56) || free.reduce((a, b) => (room(b) > room(a) ? b : a), free[0]);
        const wg = el("g", { class: `extra wreck${wreck.chest ? " chest-room" : ""}${wreck.done ? " opened" : " ready"}`, transform: `translate(${wx} ${wy})` }, parent);
        stops[wreck.id] = { svg: parent.ownerSVGElement, x: wx, y: wy };
        el("circle", { r: 22, class: "extra-halo" }, wg);
        el("circle", { r: 17, class: "extra-body" }, wg);
        wg.classList.add("pictured");
        // (a room freed from pirates holds a money chest, not the light)
        picture(wg, wreck.jail ? PLACE_ART.pirates : wreck.money || wreck.chest ? PLACE_ART.chest : PLACE_ART.wreck, 48, "place-img");
        // (beside a planet its name goes underneath, clear of the planet's number)
        const wl = el("text", { class: "extra-label", y: wy < y - STEP * 0.8 ? -27 : 36 }, wg);
        wl.textContent = wreck.jail ? (wreck.done ? T`Tukšs cietums` : T`Pirātu cietums`) : wreck.ship ? (wreck.done ? T`Tukšs vraks` : T`Senais vraks`) : wreck.money ? (wreck.done ? T`Tukša lāde` : T`Naudas lāde`) : wreck.chest ? (wreck.done ? T`Tukša lāde` : T`Lādes istaba`) : wreck.done ? T`Tukša istaba` : T`Slēptā istaba`;
        if (!wreck.done) {
          wg.setAttribute("tabindex", "0");
          wg.setAttribute("role", "button");
          wg.setAttribute("aria-label", wreck.ship ? T`Senais vraks` : T`Slēptā istaba`);
          wg.dataset.stop = wreck.id;
        }
        // sector 5: once Kais is out of the jail, his map's place beside it (a trap, then the cave's mouth)
        const cave = wreck.cave;
        if (cave) {
          const taken2 = [...others, [wx, wy], [x, y]];
          const room2 = ([sx, sy]) => Math.min(Infinity, ...taken2.map(([ox, oy]) => Math.hypot(ox - sx, oy - sy)));
          const rest = [...spots, ...[[-1.6, -1.2], [1.6, -1.2], [-1.6, 0.6], [1.6, 0.6]].map(([dx, dy]) => [x + dx * 74, y + dy * STEP])].filter(([sx]) => sx > 34 && sx < W - 34);
          const [cx, cy] = rest.find((sp) => room2(sp) >= 60) || rest.reduce((a, b) => (room2(b) > room2(a) ? b : a), rest[0]);
          parent.insertBefore(el("path", { d: `M ${wx} ${wy} L ${cx} ${cy}`, class: `map-route dashed${cave.kind === "cave" ? " lit" : ""}` }), parent.firstChild);
          const cg = el("g", { class: `extra cave-mouth ${cave.kind}${cave.cleared ? " opened" : " ready"}`, transform: `translate(${cx} ${cy})` }, parent);
          stops[cave.id] = { svg: parent.ownerSVGElement, x: cx, y: cy };
          el("circle", { r: 24, class: "extra-halo" }, cg);
          cg.classList.add("pictured");
          picture(cg, cave.kind === "cave" ? PLACE_ART.anomaly : PLACE_ART.chest, 50, "place-img");
          const cl = el("text", { class: "extra-label", y: 40 }, cg);
          cl.textContent = cave.kind === "cave" ? (cave.cleared ? T`Ala iztīrīta` : T`Kristālu ala`) : T`Kaisa karte: ala?`;
          cg.setAttribute("tabindex", "0");
          cg.setAttribute("role", "button");
          cg.setAttribute("aria-label", cl.textContent);
          cg.dataset.stop = cave.id;
          trailHider(view.fx && view.fx.reveal)(cg, cave.id);
        }
      }
      // a broken trap may turn into the sector's mine: three spots around it
      const mine = !fogged && open && f.k === 1 ? view.mines(levels.parseStop(f.trap).sector) : null;
      if (mine && mine.open) {
        // the mine: tapping it opens the mine window with all its shafts
        g.classList.add("mine-hub");
        label.textContent = T`Raktuves`;
        g.querySelector(".place-img")?.remove();
        picture(g, PLACE_ART.mine, 56, "place-img");
        const sector = levels.parseStop(f.trap).sector;
        // the shafts: small points around the hub, joined to it by tunnels
        mine.spots.forEach((sp, k) => {
          // to the sides, clear of the road above and below and of the counter
          const mirror = x > W / 2;
          const a0 = [155, 205, 0][k] ?? 120 * k;
          const a = (mirror ? 180 - a0 : a0) * (Math.PI / 180);
          const sx = Math.cos(a) * 46;
          const sy = Math.sin(a) * 46;
          const st = !sp.open ? "shut" : sp.left <= 0 ? "dry" : sp.readyIn <= 0 ? "ready" : "wait";
          el("line", { x1: Math.cos(a) * 25, y1: Math.sin(a) * 25, x2: sx - Math.cos(a) * 8, y2: sy - Math.sin(a) * 8, class: `mine-tunnel ${st}` }, g);
          el("circle", { cx: sx, cy: sy, r: 8, class: `mine-shaft ${st}` }, g);
          el("circle", { cx: sx, cy: sy, r: 3, class: `mine-shaft-core ${st}` }, g);
        });
        const open = mine.spots.filter((sp) => sp.open);
        const ready = open.filter((sp) => sp.readyIn <= 0 && sp.left > 0).length;
        // a small counter on the hub: how many shafts are ready to dig
        if (ready) {
          el("circle", { cx: 19, cy: -19, r: 9, class: "mine-count" }, g);
          const n = el("text", { class: "mine-count-no", x: 19, y: -15.5 }, g);
          n.textContent = String(ready);
        }
        g.classList.toggle("mine-ready", ready > 0 && !mine.sieged);
        // pirates round the mine: three ships circling it until they are driven off
        if (mine.sieged) {
          g.classList.add("sieged");
          const ring = el("g", { class: `siege-ring${view.fx && view.fx.siege === sector ? " fresh" : ""}` }, g);
          for (const deg of [200, 270, 340]) {
            const a = (deg * Math.PI) / 180;
            const ship = el("g", { class: "pirate-node siege-ship", transform: `translate(${(Math.cos(a) * 34).toFixed(1)} ${(Math.sin(a) * 34).toFixed(1)})` }, ring);
            el("circle", { r: 12, class: "pirate-body" }, ship);
            el("image", { href: PLACE_ART.pirates, x: -11, y: -11, width: 22, height: 22, class: "pirate-mark" }, ship);
          }
          label.textContent = T`Pirāti ielenc!`;
        }
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", mine.sieged ? T`Raktuves ielenkuši pirāti` : T`Raktuves: ${ready} šahtas gatavas`);
        g.dataset.minehub = String(sector);
      }
    }

    /** The pirates' base at the end of the stranger's road. */
    function drawAmbush(quest, [x, y], view, fogged, answer, parent) {
      const done = view.done.has(quest.ambush);
      const ready = !fogged && view.next === quest.ambush;
      const state = done ? " done" : ready ? " ready" : answer === "N" ? " other" : answer ? " locked" : " mist";
      const g = el("g", { class: `ambush${state}`, transform: `translate(${x} ${y})` }, parent);
      stops[quest.ambush] = { svg: parent.ownerSVGElement, x, y };
      el("circle", { r: 25, class: "ambush-body" }, g);
      // a pirate flag: skull and crossed bones
      el("path", { d: "M-12 10 L12 -10 M-12 -10 L12 10", class: "ambush-bones" }, g);
      el("circle", { r: 8, cy: -2, class: "ambush-skull" }, g);
      el("circle", { r: 1.8, cx: -3, cy: -3, class: "ambush-eye" }, g);
      el("circle", { r: 1.8, cx: 3, cy: -3, class: "ambush-eye" }, g);
      const label = el("text", { class: "trap-label", y: 44 }, g);
      label.textContent = done ? T`Aplaupīts` : answer === "Y" ? T`Pirātu bāze` : "?";
      if (ready) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Pirātu bāze`);
        g.dataset.stop = quest.ambush;
      }
    }

    /**
     * The cat's ship (its top-down picture, nose up), parked beside a stop;
     * flyTo() turns it towards where it goes and moves it. The flame is drawn
     * here, under the engine, so it can flicker.
     */
    const SHIP_SIZE = 46;
    function drawShipMarker(svg, x, y) {
      const marker = el("g", { class: `ship-marker ship-${shipKind}`, transform: `translate(${x - PARK} ${y})` }, svg);
      const turn = el("g", { class: "ship-turn" }, marker);
      const bob = el("g", { class: "map-ship" }, turn);
      // (Maximus has no engine fire: a soft light under it, it floats)
      if (shipKind === "maximus") el("ellipse", { cx: 0, cy: SHIP_SIZE * 0.42, rx: SHIP_SIZE * 0.36, ry: 5, class: "ship-hover" }, bob);
      else el("ellipse", { cx: 0, cy: SHIP_SIZE * 0.5, rx: 5, ry: 9, class: "ship-flame" }, bob);
      el("image", { href: shipTop, x: -SHIP_SIZE / 2, y: -SHIP_SIZE / 2, width: SHIP_SIZE, height: SHIP_SIZE, class: "ship-sprite" }, bob);
      // tapping our own ship opens its lobby
      marker.dataset.ship = "1";
      marker.setAttribute("role", "button");
      marker.setAttribute("tabindex", "0");
      marker.setAttribute("aria-label", T`Tavs kuģis`);
      ship = { marker, turn, svg, x: x - PARK, y };
    }
    const PARK = 40; // the ship waits this far left of its stop

    /**
     * Each ship flies its own way:
     *   rattler  the old bus: shakes a little and puffs smoke
     *   comet    quick, with speed streaks behind
     *   breaker  heavy: slow to start, then it really goes
     *   light    does not fly at all: see teleport()
     *   stranger the pirate ship: quick off the mark, a hot thrust behind
     */
    const FLIGHT = {
      rattler: { pace: 1, ease: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), shake: 1.6, trail: "smoke" },
      comet: { pace: 0.65, ease: (t) => 1 - Math.pow(1 - t, 3), shake: 0, trail: "streak" },
      breaker: { pace: 1.15, ease: (t) => t * t * t, shake: 0, trail: "thrust" },
      stranger: { pace: 0.8, ease: (t) => 1 - Math.pow(1 - t, 2), shake: 0.6, trail: "thrust" },
      // Maximus floats like a flying saucer: no engine fire, it glides smoothly and never turns its nose
      maximus: { pace: 0.9, ease: (t) => (1 - Math.cos(Math.PI * t)) / 2, shake: 0, trail: "glow", level: true },
    };

    /**
     * Where a thing is along the map's own scroll (its "down"), from the middle
     * of the view: on a wide screen the scroller is turned a quarter to the
     * right (its down is the screen's left), so the screen's x is read there.
     */
    const turned = () => Boolean(root.matchMedia && root.matchMedia("(min-width: 640px) and (min-aspect-ratio: 5/4)").matches);
    function along(node) {
      const box = node.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      if (turned()) return { d: view.left + view.width / 2 - (box.left + box.width / 2), half: view.width / 2, size: box.width };
      return { d: box.top + box.height / 2 - (view.top + view.height / 2), half: view.height / 2, size: box.height };
    }
    /** The camera follows the ship: when it nears the screen's edge, the map scrolls with it. */
    function keepInView(node) {
      const { d, half } = along(node);
      const edge = half * 0.5; // (a quarter of the view from either edge)
      if (d < -edge) scroller.scrollTop -= Math.min(24, -edge - d);
      else if (d > edge) scroller.scrollTop += Math.min(24, d - edge);
    }

    function fly(from, to, dist, style) {
      busyOn();
      const time = Math.min(1100, 450 + dist * 3) * style.pace;
      ship.marker.classList.add("flying");
      // the nose points along the flight (the picture's nose is up: -90°)
      let heading = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI + 90;
      if (heading > 180) heading -= 360;
      const layer = ship.svg;
      let lastPuff = 0;
      return new Promise((resolve) => {
        const start = vnow();
        const step = () => {
          const now = vnow();
          const t = Math.min(1, (now - start) / time);
          const e = style.ease(t);
          const arc = Math.sin(Math.PI * t) * Math.min(40, dist * 0.25);
          const shake = style.shake ? Math.sin(now / 28) * style.shake * Math.sin(Math.PI * t) : 0;
          const x = from.x + (to.x - from.x) * e + arc + shake;
          const y = from.y + (to.y - from.y) * e + shake * 0.6;
          // turn quickly at the start, straighten back up while landing
          const turn = style.level ? 0 : heading * Math.min(1, t * 5) * (t > 0.8 ? (1 - t) / 0.2 : 1) + shake * 2;
          ship.marker.setAttribute("transform", `translate(${x} ${y})`);
          ship.turn.setAttribute("transform", `rotate(${turn})`);
          keepInView(ship.marker);
          // what the ship leaves behind
          if (t < 0.9 && now - lastPuff > (style.trail === "streak" ? 30 : style.trail === "thrust" ? 45 : 70)) {
            lastPuff = now;
            trailMark(layer, x, y, heading, style.trail, t);
          }
          if (t < 1) requestAnimationFrame(step);
          else setTimeout(() => (busyOff(), resolve()), 120 / speed);
        };
        requestAnimationFrame(step);
      });
    }

    /** One mark of a ship's trail, fading by itself (CSS animation). */
    function trailMark(layer, x, y, heading, kind, t) {
      const rad = ((heading - 90) * Math.PI) / 180;
      // behind the engine: opposite to where the nose points
      const bx = x - Math.cos(rad) * 22;
      const by = y - Math.sin(rad) * 22;
      let node;
      // (the saucer leaves a soft ring of light where it was)
      if (kind === "glow") node = el("circle", { cx: x, cy: y + 10, r: 10, class: "trail-glow" }, layer);
      else if (kind === "smoke") node = el("circle", { cx: bx + (Math.random() - 0.5) * 6, cy: by + (Math.random() - 0.5) * 6, r: 4 + Math.random() * 3, class: "trail-smoke" }, layer);
      else if (kind === "streak") {
        const len = 26;
        node = el("path", { d: `M ${bx} ${by} L ${bx - Math.cos(rad) * len} ${by - Math.sin(rad) * len}`, class: "trail-streak" }, layer);
      } else node = el("circle", { cx: bx, cy: by, r: 3 + t * 6, class: "trail-thrust" }, layer);
      node.addEventListener("animationend", () => node.remove());
      layer.insertBefore(node, ship.marker);
    }

    /**
     * The light ship does not fly: it glows, shrinks into a point of light,
     * a beam shoots to where it goes, and it grows back out of the light there.
     */
    function teleport(from, to) {
      const layer = ship.svg;
      const marker = ship.marker;
      marker.classList.add("charging");
      return new Promise((resolve) => {
        setTimeout(() => {
          marker.classList.remove("charging");
          marker.classList.add("vanish");
          flash(layer, from.x, from.y);
        }, 320);
        setTimeout(() => {
          const beam = el("path", { d: `M ${from.x} ${from.y} L ${to.x} ${to.y}`, class: "light-beam", pathLength: 100 }, layer);
          const core = el("path", { d: `M ${from.x} ${from.y} L ${to.x} ${to.y}`, class: "light-beam core", pathLength: 100 }, layer);
          setTimeout(() => {
            beam.classList.add("fade");
            core.classList.add("fade");
            setTimeout(() => (beam.remove(), core.remove()), 600);
          }, 300);
        }, 470);
        setTimeout(() => {
          marker.setAttribute("transform", `translate(${to.x} ${to.y})`);
          ship.turn.setAttribute("transform", "rotate(0)");
          flash(layer, to.x, to.y);
          marker.classList.remove("vanish");
          marker.classList.add("appear");
        }, 760);
        setTimeout(() => {
          marker.classList.remove("appear");
          resolve();
        }, 1150);
      });
    }

    function flash(layer, x, y) {
      const f = el("circle", { cx: x, cy: y, r: 18, class: "light-flash" }, layer);
      f.addEventListener("animationend", () => f.remove());
    }

    /**
     * What waits on a branch, as a picture: a crumbling ball with its gold
     * ring filling (L, the crumbling road), tumbling rocks (R, the belt).
     */
    function drawBranchPicture(g, icon) {
      el("circle", { r: 30, class: "emblem-glow" }, g);
      el("circle", { r: 26, class: "emblem-disc" }, g);
      if (icon === "mines") {
        // a mine: a red core with spikes
        el("path", { d: "M0 -16 V-10 M0 10 V16 M-16 0 H-10 M10 0 H16 M-11 -11 L-7 -7 M7 7 L11 11 M11 -11 L7 -7 M-7 7 L-11 11", class: "emblem-spike" }, g);
        el("circle", { r: 9, class: "emblem-mine" }, g);
        el("circle", { r: 3, class: "emblem-mine-eye" }, g);
      } else if (icon === "bomb") {
        // a time bomb with a lit fuse and its count
        el("circle", { cy: 3, r: 11, class: "emblem-bomb" }, g);
        el("path", { d: "M5 -6 C9 -12 13 -12 15 -16", class: "emblem-fuse" }, g);
        el("circle", { cx: 15, cy: -16, r: 2.6, class: "emblem-spark" }, g);
        const n = el("text", { y: 7, class: "emblem-count" }, g);
        n.textContent = "5";
      } else if (icon === "armor") {
        // an armoured core: a shield over a gold ring
        el("circle", { r: 13, class: "emblem-ring", pathLength: 100 }, g);
        el("path", { d: "M0 -11 L9 -7 V1 C9 7 4 10 0 12 C-4 10 -9 7 -9 1 V-7 Z", class: "emblem-shield" }, g);
      } else if (icon === "ripen") {
        el("circle", { r: 11, class: "emblem-ball" }, g);
        el("circle", { r: 16, class: "emblem-ring", pathLength: 100 }, g);
        el("path", { d: "M-6 -8 L-1 -2 L-5 3 L1 8 M1 -2 L7 -4", class: "emblem-crack" }, g);
        el("path", { d: "M10 10 l5 2 l-3 4 Z M-14 9 l4 1 l-2 4 Z M13 -3 l4 -1 l-1 4 Z", class: "emblem-chip" }, g);
      } else {
        // asteroids
        el("path", { d: "M-15 2 L-11 -9 L-1 -12 L7 -6 L6 5 L-3 11 L-12 10 Z", class: "emblem-rock" }, g);
        el("circle", { cx: -6, cy: -3, r: 2.6, class: "emblem-crater" }, g);
        el("circle", { cx: 0, cy: 4, r: 1.8, class: "emblem-crater" }, g);
        el("path", { d: "M8 -14 L14 -16 L18 -11 L15 -6 L9 -8 Z", class: "emblem-rock small" }, g);
        el("path", { d: "M9 8 L15 6 L19 11 L15 16 L10 14 Z", class: "emblem-rock small" }, g);
      }
    }

    /**
     * A black anomaly (the receiver picks it up): a long faint trail from the
     * sector's first planet, up along the left edge, to a dark swirl.
     */
    function drawAnomaly(a, pos, H, line, parent, reveal = null) {
      if (!a || !pos[a.from]) return;
      const svg = parent.ownerSVGElement;
      const y = (row) => H - PAD - row * rowStep(levels.parseStop(a.id).sector);
      // (the crack sector: a short trail out of the level that opens it, high up the road)
      const [fx, fy] = pos[a.from];
      // up the left edge, at the first height where nothing else stands
      const taken = Object.values(pos).flatMap((v) => (Array.isArray(v) ? [v] : v && typeof v === "object" ? Object.values(v).filter(Array.isArray) : []));
      const clear = (pt) => taken.every(([ox, oy]) => Math.hypot(ox - pt[0], oy - pt[1]) >= 105);
      const edge = [5.3, 4.2, 6.4, 3.2, 7.4].map((r) => [W * 0.07, y(r)]);
      const room = (pt) => Math.min(Infinity, ...taken.map(([ox, oy]) => Math.hypot(ox - pt[0], oy - pt[1])));
      const at = a.near ? [W * 0.12, fy - STEP * 0.9] : edge.find(clear) || edge.reduce((m, pt) => (room(pt) > room(m) ? pt : m), edge[0]);
      // just picked up by the receiver: hidden until playReveal draws its trail
      const hide = trailHider(reveal);
      const bends = a.near ? [[(fx + W * 0.12) / 2, fy + STEP * 0.15]] : [[W * 0.05, y(1.3)], [W * 0.03, y(3.4)]];
      hide(line([pos[a.from], ...bends, at], a.done, " anomaly-trail"), a.id);
      const g = el("g", { class: `extra anomaly${a.done ? " done" : a.locked ? " locked" : " ready"}`, transform: `translate(${at[0]} ${at[1]})` }, parent);
      hide(g, a.id);
      stops[a.id] = { svg, x: at[0], y: at[1] };
      el("circle", { r: 24, class: "anomaly-halo" }, g);
      picture(g, PLACE_ART.anomaly, 50, "place-img");
      const label = el("text", { class: "extra-label", y: 40 }, g);
      // still out of reach: it opens once the level beside it is won
      label.textContent = a.done ? T`Izpētīta` : a.locked ? T`Pēc ${a.gateN}. līmeņa` : T`Anomālija`;
      if (!a.done && !a.locked) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Melnā anomālija`);
        g.dataset.anomaly = a.id;
      }
    }

    /**
     * Sector 9's skull gate: five pedestals in a ring round the locked gate
     * (the Dutchman waits faintly behind it). A pedestal with a skull to set
     * is a room to fly to; lit once its room is won. All lit: the gate opens
     * to the rusty key.
     */
    const SKULL_ICON = "assets/icons/black-skull.webp";
    const SKULL_GATE_ART = "assets/map/place-skull-gate.webp";
    const SKULL_ALTAR_ART = "assets/map/skull-altar.webp";
    function drawSkullGate(info, at, parent, reveal) {
      if (!info || !at) return;
      const svg = parent.ownerSVGElement;
      // the five altars in a ring round the gate (a little flat: the ring lies in the rows kept for it)
      const R = 60;
      const ring = info.rooms.map((r, k) => {
        const a = (-90 + k * 72) * (Math.PI / 180);
        return [Math.max(26, Math.min(W - 26, at[0] + Math.cos(a) * R)), at[1] + Math.sin(a) * R * 0.78];
      });
      // the ring's edges light up between lit altars
      info.rooms.forEach((r, k) => {
        const nx = info.rooms[(k + 1) % 5];
        const [ax, ay] = ring[k];
        const [bx, by] = ring[(k + 1) % 5];
        el("path", { d: `M ${ax} ${ay} L ${bx} ${by}`, class: `skull-edge${r.done && nx.done ? " lit" : ""}` }, parent);
      });
      const open = info.lit && !info.done;
      const g = el("g", { class: `extra skull-gate${info.done ? " opened" : open ? " ready" : ""}${info.reached ? "" : " asleep"}`, transform: `translate(${at[0]} ${at[1]})` }, parent);
      stops[info.id] = { svg, x: at[0], y: at[1] };
      el("circle", { r: 30, class: "extra-halo" }, g);
      // the gate (the user's picture); opened, the Dutchman stands in it
      picture(g, SKULL_GATE_ART, 66, "place-img skull-gate-img");
      if (info.done) picture(g, info.ship, 40, "place-img skull-ship");
      const label = el("text", { class: "extra-label", y: R * 0.78 + 26 }, g);
      label.textContent = info.done ? T`Vārti atvērti` : open ? (info.key ? T`Galvaskausu vārti` : T`Vajag atslēgu`) : T`Galvaskausu vārti`;
      if (open) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Galvaskausu vārti`);
        if (info.key) g.dataset.stop = info.id;
        else g.dataset.skullgate = info.id;
      }
      trailHider(reveal)(g, info.id);
      info.rooms.forEach((r, k) => {
        const [x, y] = ring[k];
        const ready = r.open && !r.done;
        // (pale until its skull is set on it: then it burns)
        const rg = el("g", { class: `extra skull-pedestal${r.done ? " opened lit" : ready ? " ready" : " empty"}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, parent);
        stops[r.id] = { svg, x, y };
        el("circle", { r: 18, class: "extra-halo" }, rg);
        picture(rg, SKULL_ALTAR_ART, 40, "place-img altar-img");
        if (r.done) picture(rg, SKULL_ICON, 22, "place-img altar-skull").setAttribute("y", -28); // (standing on the top of the altar)
        if (ready) {
          rg.setAttribute("tabindex", "0");
          rg.setAttribute("role", "button");
          rg.setAttribute("aria-label", T`Galvaskausu istaba`);
          rg.dataset.stop = r.id;
        }
        trailHider(reveal)(rg, r.id);
      });
    }

    /**
     * The map pieces put together: a new way opens off the planet where the
     * last piece was found, a dotted golden road to the great secret chest.
     */
    function drawGreatChest(gc, pos, line, parent, reveal) {
      if (!gc) return;
      // (it may hang off a trap, whose place is two: its left and its right)
      const at = Array.isArray(pos[gc.at]) ? pos[gc.at] : pos[gc.at] && (pos[gc.at].L || pos[gc.at].R);
      if (!Array.isArray(at)) return;
      const [fx, fy] = at;
      const taken = Object.values(pos).flatMap((v) => (Array.isArray(v) ? [v] : v && typeof v === "object" ? Object.values(v).filter(Array.isArray) : []));
      const room = (pt) => Math.min(Infinity, ...taken.map(([ox, oy]) => Math.hypot(ox - pt[0], oy - pt[1])));
      // out to the side with the most room, a little up
      const cands = [[W * 0.2, fy - 40], [W * 0.8, fy - 40], [W * 0.2, fy - 110], [W * 0.8, fy - 110], [W * 0.5, fy - 80]];
      const spot = cands.reduce((m, pt) => (room(pt) > room(m) ? pt : m), cands[0]);
      pos[gc.id] = spot;
      const hide = trailHider(reveal);
      hide(line([at, [(fx + spot[0]) / 2, Math.min(fy, spot[1]) - 30], spot], false, " great-trail"), gc.id);
      const g = drawChest(gc.id, pos, false, true, parent);
      g.classList.add("great-chest");
      if (/:gw\d+$/.test(gc.id)) g.classList.add("star-chest");
      g.querySelector(".extra-label").textContent = /:gw\d+$/.test(gc.id) ? T`Zvaigžņu lāde` : T`Lielā slepenā lāde`;
      hide(g, gc.id);
    }

    const VILLAIN_PARK = 62; // he waits this far beside the boss (right, or left on the right-hand road), a little above it
    function drawVillain(svg, x, y, art) {
      const marker = el("g", { class: "villain-marker", transform: `translate(${x} ${y})` }, svg);
      const turn = el("g", { class: "ship-turn", transform: "rotate(180)" }, marker);
      const bob = el("g", { class: "map-ship" }, turn);
      el("ellipse", { cx: 0, cy: SHIP_SIZE * 0.5, rx: 5, ry: 9, class: "ship-flame" }, bob);
      el("image", { href: art, x: -SHIP_SIZE / 2, y: -SHIP_SIZE / 2, width: SHIP_SIZE, height: SHIP_SIZE, class: "ship-sprite" }, bob);
      return { marker, turn };
    }

    /** A smooth line through points (Catmull-Rom), for a flight without zigzags. */
    function spline(points) {
      const p = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
      let d = `M ${points[0][0]} ${points[0][1]}`;
      for (let i = 0; i < points.length - 1; i++) {
        const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
        d += ` C ${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6}, ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6}, ${c[0]} ${c[1]}`;
      }
      return d;
    }

    /**
     * Fly a story ship (his, the king's) along a smooth line through points
     * with the camera behind it: it first turns towards the way, then its
     * nose follows the line. Resolves with the heading it ends on.
     */
    async function flyPath(...args) {
      busyOn();
      try {
        return await flyPathNow(...args);
      } finally {
        busyOff();
      }
    }
    async function flyPathNow(layer, marker, turn, points, { from = 0, trail = "trail-villain", pace = 4, minTime = 4200, back = 20, ease = "inout", follow = true, turnFirst = true } = {}) {
      const path = el("path", { d: spline(points), class: "villain-path" }, layer);
      const length = path.getTotalLength();
      const time = Math.max(minTime, length * pace);
      const first = path.getPointAtLength(Math.min(length, 30));
      let angle = (Math.atan2(first.y - points[0][1], first.x - points[0][0]) * 180) / Math.PI + 90;
      // (turnFirst false: it sets off nose up as it stands, and turns along the way)
      if (turnFirst) await turnTo(turn, from, angle, 450);
      else angle = from;
      let lastMark = 0;
      await new Promise((resolve) => {
        const t0 = vnow();
        const step = () => {
          const now = vnow();
          const t = Math.min(1, (now - t0) / time);
          // inout: soft both ends; in: slow away, then faster and faster (to the light's speed)
          // warp: the first half of the beam at the same even speed it came with (no stopping, no
          // slowing); from half way it shoots into the middle at the speed of the stars
          const warp = (u) => {
            if (u < 0.8) return (0.5 * u) / 0.8;
            const v = (u - 0.8) / 0.2;
            return 0.5 + 0.5 * (0.25 * v + 0.75 * v * v * v);
          };
          // launch: off from standing, up to speed, then on at that even speed (it does not slow at the end)
          const LB = 0.35;
          const LA = 1 / (2 * LB - LB * LB);
          const launch = (u) => (u < LB ? LA * u * u : LA * LB * LB + 2 * LA * LB * (u - LB));
          const d = (ease === "warp" ? warp(t) : ease === "launch" ? launch(t) : ease === "in" ? t * t * t * t : (1 - Math.cos(Math.PI * t)) / 2) * length;
          const at = path.getPointAtLength(d);
          const look = path.getPointAtLength(Math.min(length, d + 24));
          if (Math.hypot(look.x - at.x, look.y - at.y) > 2) {
            const want = (Math.atan2(look.y - at.y, look.x - at.x) * 180) / Math.PI + 90;
            angle += (((want - angle + 540) % 360) - 180) * (turnFirst ? 0.12 : 0.045);
          }
          marker.setAttribute("transform", `translate(${at.x} ${at.y})`);
          turn.setAttribute("transform", `rotate(${angle})`);
          if (now - lastMark > 40 && t < 0.92) {
            lastMark = now;
            const rad = ((angle - 90) * Math.PI) / 180;
            const bx = at.x - Math.cos(rad) * back;
            const by = at.y - Math.sin(rad) * back;
            const mark = el("path", { d: `M ${bx} ${by} L ${bx - Math.cos(rad) * 22} ${by - Math.sin(rad) * 22}`, class: trail }, layer);
            mark.addEventListener("animationend", () => mark.remove());
            layer.insertBefore(mark, marker);
          }
          if (follow) followNode(marker);
          if (t < 1) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
      path.remove();
      return angle;
    }

    /** Keep a moving thing in the middle of the screen (no smoothing: it moves every frame). */
    function followNode(node) {
      scroller.scrollTop += along(node).d;
    }

    /** The pirate king's ship: long, nose up, purple engines. */
    const KING_W = 34;
    const KING_H = 72;
    function drawKing(svg, x, y, art) {
      const marker = el("g", { class: "king-marker", transform: `translate(${x} ${y})` }, svg);
      const turn = el("g", { class: "ship-turn" }, marker);
      const bob = el("g", { class: "map-ship" }, turn);
      el("ellipse", { cx: 0, cy: KING_H * 0.5, rx: 7, ry: 10, class: "ship-flame" }, bob);
      el("image", { href: art, x: -KING_W / 2, y: -KING_H / 2, width: KING_W, height: KING_H, class: "ship-sprite" }, bob);
      return { marker, turn };
    }

    /** Turn a ship's picture to an angle, smoothly. */
    function turnTo(turn, from, to, ms) {
      const diff = ((to - from + 540) % 360) - 180;
      return new Promise((resolve) => {
        const t0 = vnow();
        const step = () => {
          const now = vnow();
          const t = Math.min(1, (now - t0) / ms);
          const e = (1 - Math.cos(Math.PI * t)) / 2;
          turn.setAttribute("transform", `rotate(${from + diff * e})`);
          if (t < 1) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
    }

    function villainFlash(layer, x, y) {
      const f = el("circle", { cx: x, cy: y, r: 22, class: "villain-flash" }, layer);
      f.addEventListener("animationend", () => f.remove());
    }

    function activate(target) {
      // (only places on the map itself: the page's body carries data-portal too – the web portal it runs on)
      const at = (sel) => {
        const n = target.closest?.(sel);
        return n && scroller.contains(n) ? n : null;
      };
      const own = at("[data-ship]");
      if (own && onShip && !own.classList.contains("flying")) return onShip(), true;
      const bp = at("[data-blackportal]");
      if (bp && onBlackPortal) return onBlackPortal(bp.dataset.blackportal), true;
      const precinctEl = at("[data-precinct]");
      if (precinctEl && onPrecinct) return onPrecinct(precinctEl.dataset.precinct), true;
      const arenaEl = at("[data-arena]");
      if (arenaEl && onArena) return onArena(arenaEl.dataset.arena), true;
      const parked = at("[data-parked]");
      if (parked && onParked) return onParked(parked.dataset.parked), true;
      const pick = at("[data-choose]");
      if (pick) return onChoose(pick.dataset.fork, pick.dataset.choose), true;
      const planet = at("[data-stop]");
      if (planet) return onPlay(planet.dataset.stop), true;
      const anomalyEl = at("[data-anomaly]");
      if (anomalyEl) return onAnomaly(anomalyEl.dataset.anomaly), true;
      const outpostEl = at("[data-outpost]");
      if (outpostEl) return onOutpost(outpostEl.dataset.outpost), true;
      const shopEl = at("[data-shop]");
      if (shopEl) return onShop(shopEl.dataset.shop), true;
      const sgEl = at("[data-skullgate]");
      if (sgEl) return onSkullGate?.(sgEl.dataset.skullgate), true;
      const portalEl = at("[data-portal]");
      if (portalEl) return onPortal(portalEl.dataset.portal), true;
      const chestEl = at("[data-chest]");
      if (chestEl) return onChest(chestEl.dataset.chest), true;
      const trap = at(".trap[data-trap]");
      if (trap) return onTrap(trap.dataset.trap), true;
      const hub = at("[data-minehub]");
      if (hub) return onMine(Number(hub.dataset.minehub)), true;
      return false;
    }
    /** Scroll so an element sits in the middle of the map. */
    function centre(node, smooth) {
      scroller.scrollTo({ top: scroller.scrollTop + along(node).d, behavior: smooth ? "smooth" : "auto" });
    }

    // On a wide screen the scroller is turned a quarter, and Safari aims a tap inside a turned scroller as if it
    // stood straight (the tap lands on some other place, or on none). There the place is found by where it is
    // drawn on the screen: the smallest of the places whose box holds the tap, a place that calls first.
    const PLACES = "[data-ship], [data-blackportal], [data-precinct], [data-arena], [data-parked], [data-choose], [data-stop], [data-anomaly], [data-outpost], [data-shop], [data-skullgate], [data-portal], [data-chest], .trap[data-trap], [data-minehub]";
    function placeAt(x, y) {
      let best = null;
      let bestArea = Infinity;
      for (const n of scroller.querySelectorAll(PLACES)) {
        const r = n.getBoundingClientRect();
        if (!r.width || x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
        const calls = n.matches(".next, .ready, .choosable, [data-choose]") || n.closest(".next, .ready, .choosable");
        const area = r.width * r.height * (calls ? 0.25 : 1) * (n.closest("[data-ship]") ? 4 : 1);
        if (area < bestArea) (best = n), (bestArea = area);
      }
      return best;
    }
    screen.addEventListener("click", (event) => {
      if (!turned() || event.target.closest?.("button, a, .map-top, .map-bottom, .map-santa, .fork-choice")) return;
      const place = placeAt(event.clientX, event.clientY);
      if (place) activate(place);
    });
    scroller.addEventListener("click", (event) => {
      if (turned()) return;
      // the ship parked right on a place we must enter (a warehouse room, the next planet): the place wins, not the garage
      if (event.target.closest?.("[data-ship]")) {
        const under = document.elementsFromPoint(event.clientX, event.clientY).find((n) => !n.closest("[data-ship]") && n.closest(".next, .ready, .choosable"));
        if (under && activate(under)) return;
      }
      activate(event.target);
    });
    scroller.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && activate(event.target)) event.preventDefault();
    });

    return {
      release,
      nearby,
      /** The map shown or put away: its loops play only while it can be seen. */
      setAwake(on) {
        if (awake === Boolean(on)) return;
        awake = Boolean(on);
        for (const svg of screen.querySelectorAll(".map-svg")) breathe(svg, svg.inView !== false);
        for (const a of screen.getAnimations({ subtree: true })) {
          if (a.effect?.getTiming().iterations !== Infinity) continue;
          if (!awake && a.playState === "running") (a.sleptByMap = true), a.pause();
          else if (awake && a.sleptByMap) (a.sleptByMap = false), a.play();
        }
      },
      /** Flights three times faster (or back to normal). */
      setSpeed(x) {
        vnow();
        speed = x;
      },
      get speed() {
        return speed;
      },
      render,
      /**
       * Fly the ship to a stop (same sector: along a short arc), then resolve.
       * Between sectors, or with reduced motion, it simply resolves.
       */
      async flyTo(id, { via = null } = {}) {
        const target = stops[id];
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!ship || !target || target.svg !== ship.svg || reduce) return;
        // back from a trap: first to the fork where the branches part, then on
        const turn = via && forkSpots[via];
        if (turn && turn.svg === ship.svg && shipKind !== "light" && shipKind !== "stars") {
          const a = { x: ship.x, y: ship.y };
          const b = { x: turn.x - PARK, y: turn.y };
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          if (d > 4) {
            await fly(a, b, d, FLIGHT[shipKind] || FLIGHT.rattler);
            ship.x = b.x;
            ship.y = b.y;
          }
        }
        const from = { x: ship.x, y: ship.y };
        const to = { x: target.x - PARK, y: target.y };
        const dist = Math.hypot(to.x - from.x, to.y - from.y);
        if (dist < 4) return Promise.resolve();
        if (shipKind === "light" || shipKind === "stars") return teleport(from, to);
        return fly(from, to, dist, FLIGHT[shipKind] || FLIGHT.rattler);
      },
      /**
       * Scroll so the ship (or the open choice) sits in the middle of the
       * screen. Off the main road (the secret road, a pirate fight) the ship
       * and the next planet out there come first.
       */
      /** The camera flies from the ship to a new trail and shows it planet by planet; it stays at the end. */
      async playReveal(ids) {
        const nodes = [...scroller.querySelectorAll("[data-trail]")];
        if (!nodes.length) return;
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
        // (the sectors the trail runs through are drawn for real meanwhile: a sector only estimated
        // in size would make the camera miss the places, off into another sector)
        const kept = new Set(nodes.map((n) => n.closest(".map-sector")).filter(Boolean));
        for (const sec of kept) sec.classList.add("cv-keep");
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const shipEl = scroller.querySelector(".ship-marker");
        if (shipEl) centre(shipEl, false);
        await wait(700);
        // step by step: the road to a place draws itself, then the place pops up
        for (let k = 0; k < ids.length; k++) {
          const group = nodes.filter((n) => n.dataset.trail === String(k));
          const roads = group.filter((n) => n.tagName.toLowerCase() === "path" && n.classList.contains("map-route"));
          const places = group.filter((n) => !roads.includes(n));
          const target = places.find((n) => n.tagName.toLowerCase() === "g") || group[0];
          if (target) centre(target, !reduce);
          await wait(k === 0 ? 500 : 160);
          await Promise.all(roads.map((r) => drawRoad(r, reduce)));
          // the golden portal: the map flashes white, lights fly in from everywhere, and it opens
          const portal = places.find((n) => n.classList && n.classList.contains("portal"));
          if (portal && !reduce) await portalBirth(portal, wait);
          let born = false;
          for (const n of places) {
            n.classList.remove("trail-hidden");
            // a black anomaly is born: it opens out of a point, swirling, with a dark shock ring
            if (n.classList.contains("anomaly")) {
              n.classList.add("anomaly-birth");
              born = true;
            } else n.classList.add("trail-pop");
          }
          await wait(born ? 2000 : 380);
        }
        for (const sec of kept) sec.classList.remove("cv-keep");
      },
      /**
       * Nezināmais shows himself: his ship drops in facing ours, then flies
       * the sector's road to its boss with the camera behind him, turns round
       * beside it to wait for us, and the camera comes back to our ship.
       */
      async playVillain(sector, art) {
        const road = bossRoads[sector];
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!ship || !road || road.svg !== ship.svg) return;
        const layer = ship.svg;
        const [px, py] = road.park;
        // only one of him on the map
        for (const old of scroller.querySelectorAll(".villain-marker")) old.remove();
        if (reduce) {
          drawVillain(layer, px, py, art);
          return;
        }
        scroller.classList.add("watching"); // no taps on the map while he flies
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        // face to face, a little above our ship; when we are already close to the
        // boss, he swoops in from further up instead (a few millimetres of flight look odd)
        let start = [ship.x, ship.y - 112];
        if (Math.hypot(start[0] - px, start[1] - py) < 200) start = [Math.min(W - 40, Math.max(40, px + (px < W / 2 ? 140 : -140))), py - 230];
        const { marker, turn } = drawVillain(layer, start[0], start[1], art);
        marker.classList.add("appear");
        villainFlash(layer, start[0], start[1]);
        centre(marker, true);
        await wait(2000);

        // his way: the road ahead of him (what lies behind him is skipped), then beside the boss
        const ahead = road.pts.filter(([, y]) => y < start[1] - 40);
        marker.classList.remove("appear");
        marker.classList.add("flying");
        const angle = await flyPath(layer, marker, turn, [start, ...ahead, [px, py]], { from: 180, trail: "trail-villain" });
        marker.classList.remove("flying");
        // he turns to face the way we will come, and waits
        await turnTo(turn, angle, 180, 700);
        await wait(900);
        const home = scroller.querySelector(".ship-marker");
        if (home) centre(home, true);
        await wait(1100);
        scroller.classList.remove("watching");
      },
      /**
       * The pirate king comes to see who has been breaking his bases: his
       * ship rises from the bottom of the sector to the fallen base, hangs
       * there, comes to our ship and faces it while `talk()` runs (a scene),
       * then turns and flies off over the top of the sector.
       */
      async playKing(baseId, art, talk) {
        const base = stops[baseId];
        if (!ship || !base || base.svg !== ship.svg) return talk();
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (reduce) return talk();
        const layer = ship.svg;
        const H = Number(layer.getAttribute("viewBox").split(" ")[3]);
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        scroller.classList.add("watching");
        // (no zoom: scaling the whole sector made a phone stutter; the camera only follows him)
        const start = [base.x, H + 60];
        const { marker, turn } = drawKing(layer, start[0], start[1], art);
        marker.classList.add("flying");
        followNode(marker);
        // up to the ruins of his base, and a long look at them
        let angle = await flyPath(layer, marker, turn, [start, [base.x, (base.y + H) / 2], [base.x, base.y + 34]], { trail: "trail-king", pace: 3, minTime: 2600, back: 34 });
        marker.classList.remove("flying");
        await wait(1600);
        // then to us: he stops on his side of our ship, nose towards it (coming from below he
        // stops below us, already facing us: no turning round in front of the ruins or of us)
        marker.classList.add("flying");
        const below = base.y > ship.y;
        const here = [ship.x, below ? ship.y + 110 : ship.y - 110];
        const facing = below ? 0 : 180;
        angle = await flyPath(layer, marker, turn, [[base.x, base.y + 34], [(base.x + here[0]) / 2 + 30, (base.y + here[1]) / 2], here], { from: angle, trail: "trail-king", pace: 3.2, minTime: 2400, back: 34 });
        marker.classList.remove("flying");
        if (Math.abs((((angle - facing) % 360) + 540) % 360 - 180) > 2) await turnTo(turn, angle, facing, 700);
        await wait(500);
        await talk();
        // not a word: only now he turns and leaves, back the way he came, off the sector
        marker.classList.add("flying");
        const out = below ? [here[0] + 10, Number(layer.getAttribute("viewBox").split(" ")[3]) + 120] : [here[0] + 10, -120];
        await turnTo(turn, facing, (facing + 180) % 360, 700);
        await flyPath(layer, marker, turn, [here, [here[0] + 40, (here[1] + out[1]) / 2], out], { from: (facing + 180) % 360, trail: "trail-king", pace: 2.6, minTime: 2600, back: 34 });
        marker.remove();
        await wait(700);
        const home = scroller.querySelector(".ship-marker");
        if (home) centre(home, true);
        await wait(900);
        scroller.classList.remove("watching");
      },
      /**
       * A freed ship (the stranger's) lifts off beside a fallen base and
       * flies away off the side of the map, the camera following it.
       */
      /** A freed ship leaves its base: off the map, or (`toId`) over to a place where it then parks. */
      async playLeave(baseId, art, toId = null) {
        const base = stops[baseId];
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!base || reduce) return;
        const layer = base.svg;
        const W = Number(layer.getAttribute("viewBox").split(" ")[2]);
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        scroller.classList.add("watching");
        const start = [base.x + 40, base.y - 6];
        const marker = el("g", { class: "king-marker", transform: `translate(${start[0]} ${start[1]})` }, layer);
        const turn = el("g", { class: "ship-turn" }, marker);
        const bob = el("g", { class: "map-ship" }, turn);
        el("ellipse", { cx: 0, cy: 22, rx: 6, ry: 8, class: "ship-flame" }, bob);
        el("image", { href: art, x: -20, y: -20, width: 40, height: 41, class: "ship-sprite" }, bob);
        centre(marker, true);
        await wait(900);
        marker.classList.add("flying");
        const to = toId && stops[toId] && stops[toId].svg === layer ? stops[toId] : null;
        if (to) {
          // over to its place, and it stays there
          const end = [to.x + PARK_DX, to.y + PARK_DY];
          await flyPath(layer, marker, turn, [start, [(start[0] + end[0]) / 2 + 40, (start[1] + end[1]) / 2], end], { trail: "trail-king", pace: 2.6, minTime: 2200, back: 22 });
          await wait(500);
          marker.remove();
          return;
        }
        // out over the nearer side of the sector
        const side = base.x < W / 2 ? -120 : W + 120;
        await flyPath(layer, marker, turn, [start, [(start[0] + side) / 2, start[1] - 90], [side, start[1] - 150]], { trail: "trail-king", pace: 2.6, minTime: 2600, back: 22 });
        marker.remove();
        const home = scroller.querySelector(".ship-marker");
        if (home) centre(home, true);
        await wait(900);
        scroller.classList.remove("watching");
      },
      /**
       * Pirates jump the ship: three of their ships rush in from the dark and
       * close round the place where it was caught.
       */
      async playSwoop(id) {
        const at = stops[id];
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!at || reduce) return;
        const layer = at.svg;
        const H = Number(layer.getAttribute("viewBox").split(" ")[3]);
        const crew = [
          { from: [-60, at.y - 140], to: [at.x - 46, at.y - 18] },
          { from: [W + 60, at.y - 90], to: [at.x + 46, at.y - 18] },
          { from: [at.x, Math.min(H + 60, at.y + 260)], to: [at.x, at.y + 44] },
        ].map((c) => {
          const g = el("g", { class: "pirate-node swoop", transform: `translate(${c.from[0]} ${c.from[1]})` }, layer);
          el("circle", { r: 15, class: "pirate-body" }, g);
          el("image", { href: PLACE_ART.pirates, x: -13, y: -13, width: 26, height: 26, class: "pirate-mark" }, g);
          return { ...c, g };
        });
        scroller.classList.add("watching");
        // the camera goes to where they strike (it may be off the road, off screen)
        const spot = scroller.querySelector(`[data-stop="${id}"]`) || scroller.querySelector(".ship-marker");
        if (spot) {
          centre(spot, true);
          await new Promise((r) => setTimeout(r, 450));
        }
        await new Promise((resolve) => {
          const t0 = vnow();
          const step = () => {
          const now = vnow();
            const t = Math.min(1, (now - t0) / 1100);
            const e = 1 - Math.pow(1 - t, 3);
            for (const c of crew) c.g.setAttribute("transform", `translate(${c.from[0] + (c.to[0] - c.from[0]) * e} ${c.from[1] + (c.to[1] - c.from[1]) * e})`);
            if (t < 1) requestAnimationFrame(step);
            else resolve();
          };
          requestAnimationFrame(step);
        });
        villainFlash(layer, at.x, at.y);
        await new Promise((r) => setTimeout(r, 700));
        for (const c of crew) c.g.remove();
        scroller.classList.remove("watching");
      },
      /** Beaten or not, the pirates fly off to their base (or off the map, if it is not known yet). */
      async playFlee(id, baseId) {
        const from = stops[id];
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!from || reduce) return;
        const to = stops[baseId] && stops[baseId].svg === from.svg ? [stops[baseId].x, stops[baseId].y] : [from.x < W / 2 ? -60 : W + 60, from.y + 120];
        const layer = from.svg;
        const ships = [-14, 0, 14].map((dx, k) => {
          const g = el("g", { class: "pirate-node swoop", transform: `translate(${from.x + dx} ${from.y})` }, layer);
          el("circle", { r: 11, class: "pirate-body" }, g);
          el("image", { href: PLACE_ART.pirates, x: -10, y: -10, width: 20, height: 20, class: "pirate-mark" }, g);
          return { g, dx, delay: k * 140 };
        });
        await new Promise((resolve) => {
          const t0 = vnow();
          const step = () => {
          const now = vnow();
            let busy = false;
            for (const s of ships) {
              const t = Math.max(0, Math.min(1, (now - t0 - s.delay) / 1000));
              if (t < 1) busy = true;
              const e = t * t;
              s.g.setAttribute("transform", `translate(${from.x + s.dx + (to[0] - from.x - s.dx) * e} ${from.y + (to[1] - from.y) * e})`);
              s.g.style.opacity = String(1 - t * 0.7);
            }
            if (busy) requestAnimationFrame(step);
            else resolve();
          };
          requestAnimationFrame(step);
        });
        for (const s of ships) s.g.remove();
      },
      /**
       * Kais runs for it: his little orange ship darts from the fork up the
       * way the chase will go and vanishes where he will be caught.
       */
      async playRunner(ids) {
        const pts = ids.map((id) => stops[id]).filter(Boolean);
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!ship || pts.length < 2 || reduce) return;
        const layer = pts[0].svg;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        scroller.classList.add("watching");
        const start = [ship.x + 30, ship.y - 30];
        const marker = el("g", { class: "king-marker runner-marker", transform: `translate(${start[0]} ${start[1]})` }, layer);
        const turn = el("g", { class: "ship-turn" }, marker);
        const bob = el("g", { class: "map-ship" }, turn);
        el("image", { href: PLACE_ART.kaiShip, x: -20, y: -20, width: 40, height: 40, class: "ship-sprite" }, bob);
        centre(marker, true);
        await wait(500);
        marker.classList.add("flying");
        await flyPath(layer, marker, turn, [start, ...pts.map((p) => [p.x, p.y])], { trail: "trail-king", pace: 2.2, minTime: 2200, back: 14 });
        villainFlash(layer, pts[pts.length - 1].x, pts[pts.length - 1].y);
        marker.remove();
        await wait(400);
        scroller.classList.remove("watching");
      },
      /** He drops in above our ship, says his piece (`talk`), and is gone in a red flash. */
      /**
       * A black ship without a flag: in fast, three shots into ours (the map
       * shakes), a beam, the three black diamonds pulled up out of our hold,
       * and gone. No fight to be had: it is over before it starts.
       */
      async playBlackRaid(art, { onShot } = {}) {
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!ship || reduce) return;
        const layer = ship.svg;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const tween = (ms, f) =>
          new Promise((done) => {
            const t0 = vnow();
            const step = () => {
              const t = Math.min(1, (vnow() - t0) / ms);
              f(t);
              if (t < 1) requestAnimationFrame(step);
              else done();
            };
            requestAnimationFrame(step);
          });
        scroller.classList.add("watching");
        centre(ship.marker, true);
        await wait(350);
        // (our ship itself, parked beside its planet: that is what it shoots at)
        const me = [ship.x, ship.y];
        const to = [me[0] + (me[0] > W / 2 ? -54 : 54), me[1] - 92];
        const from = [to[0] < W / 2 ? -80 : W + 80, to[1] - 180];
        const { marker, turn } = drawVillain(layer, from[0], from[1], art);
        marker.classList.add("raider");
        turn.setAttribute("transform", `rotate(${to[0] < me[0] ? 150 : 210})`);
        // in, fast
        await tween(520, (t) => {
          const e = 1 - Math.pow(1 - t, 4);
          marker.setAttribute("transform", `translate(${from[0] + (to[0] - from[0]) * e} ${from[1] + (to[1] - from[1]) * e})`);
        });
        // three shots: red bolts, ours rocks, the map shakes
        for (let k = 0; k < 3; k++) {
          const bolt = el("line", { x1: to[0], y1: to[1] + 10, x2: me[0] + (k - 1) * 8, y2: me[1] - 4, class: "raid-bolt" }, layer);
          const burst = el("circle", { cx: me[0] + (k - 1) * 8, cy: me[1] - 4, r: 4, class: "raid-burst" }, layer);
          ship.marker.classList.remove("raid-hit");
          void ship.marker.getBoundingClientRect();
          ship.marker.classList.add("raid-hit");
          scroller.classList.remove("raid-shake");
          void scroller.offsetWidth;
          scroller.classList.add("raid-shake");
          onShot?.(k);
          await wait(260);
          bolt.remove();
          await wait(120);
          burst.remove();
        }
        ship.marker.classList.add("raid-dead");
        // the beam, and the three diamonds go up into it
        const beam = el("polygon", { points: `${to[0] - 6},${to[1] + 12} ${to[0] + 6},${to[1] + 12} ${me[0] + 20},${me[1]} ${me[0] - 20},${me[1]}`, class: "raid-beam" }, layer);
        const gems = [-12, 0, 12].map((dx) => el("polygon", { points: "0,-7 6,0 0,7 -6,0", class: "raid-gem", transform: `translate(${me[0] + dx} ${me[1]})` }, layer));
        await tween(900, (t) => {
          const e = t * t;
          gems.forEach((g, k) => {
            const dx = [-12, 0, 12][k] * (1 - e);
            g.setAttribute("transform", `translate(${me[0] + dx + (to[0] - me[0]) * e} ${me[1] + (to[1] + 10 - me[1]) * e}) rotate(${t * 360})`);
          });
        });
        gems.forEach((g) => g.remove());
        beam.remove();
        // and gone
        const away = [to[0] < W / 2 ? W + 90 : -90, to[1] - 240];
        turn.setAttribute("transform", `rotate(${away[0] > to[0] ? 45 : -45})`);
        await tween(480, (t) => {
          const e = t * t;
          marker.setAttribute("transform", `translate(${to[0] + (away[0] - to[0]) * e} ${to[1] + (away[1] - to[1]) * e})`);
        });
        marker.remove();
        await wait(300);
        ship.marker.classList.remove("raid-hit", "raid-dead");
        scroller.classList.remove("watching", "raid-shake");
      },
      async playVillainMock(art, talk) {
        const reduce = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!ship || reduce) return talk();
        const layer = ship.svg;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        for (const old of scroller.querySelectorAll(".villain-marker")) old.remove();
        scroller.classList.add("watching");
        const at = [ship.x + 70 > W - 30 ? ship.x - 70 : ship.x + 70, ship.y - 96];
        const { marker } = drawVillain(layer, at[0], at[1], art);
        marker.classList.add("appear");
        villainFlash(layer, at[0], at[1]);
        centre(marker, true);
        await wait(700);
        await talk();
        await this.villainLeave();
        scroller.classList.remove("watching");
      },
      /**
       * The end of the voyage, on the map: the thing is dead, but the black hole
       * behind it is still open and a tentacle crawls out. The fleet waits below.
       * After the talk, the old rattler flies alone into the hole; a white light,
       * silence, and the hole is gone.
       */
      async playFinaleEnd({ boss, fleet = [], rattler, talk, dash, flash, after, goodbye, credit, farewell }) {
        const at = stops[boss];
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        if (!at) {
          await talk();
          await dash?.();
          await flash?.();
          await after?.();
          await farewell?.();
          return;
        }
        const layer = at.svg;
        scroller.classList.add("watching");
        // where the thing was: a plain black crack, still open, tentacles crawling out of it
        const cy = at.y + 60;
        const holeAt = el("g", { transform: `translate(${at.x} ${cy})` }, layer);
        const hole = el("g", { class: "finale-hole" }, holeAt);
        el("image", { href: RIFT_ART[1], x: -170, y: -120, width: 340, height: 240, class: "finale-hole-img" }, hole);
        for (const [x, y, rot, h, d] of [[-60, 0, -35, 150, 0], [30, -10, 20, 190, 0.8], [90, 10, 55, 120, 1.6]]) {
          const arm = el("g", { transform: `translate(${x} ${y}) rotate(${rot})` }, hole);
          const crawl = el("g", { class: "finale-crawl", style: `animation-delay: ${d}s, ${d + 3}s` }, arm);
          el("image", { href: TENTACLE_ART.a, x: -h * 0.35, y: -h, width: h * 0.7, height: h, class: "finale-crawl-img" }, crawl);
        }
        // the fleet, well below (a long way to the crack), noses up, watching
        // (nearer the middle of the screen than the bottom: all of it in view, nothing to jump to)
        const y0 = at.y + 400;
        // the line: the rattler in the middle, old Brūss's red ship right beside it, the friends round them
        const N = fleet.length + 1;
        const mSlot = Math.floor((N - 1) / 2);
        const free = [...Array(N).keys()].filter((i) => i !== mSlot && i !== mSlot + 1);
        const slotOf = (k) => (k === fleet.length - 1 ? mSlot + 1 : free[k]);
        const gap = Math.min(60, (W - 60) / Math.max(1, N - 1));
        const xOf = (slot) => W / 2 + (slot - (N - 1) / 2) * gap;
        // (`at`: where each stands, when they are drawn again: nobody moves a pixel)
        const drawFleet = (ships, svg, at = null, slots = null) => {
          return ships.map((art, k) => {
            const slot = slots ? slots[k] : k;
            const x = at ? at[k][0] : xOf(slot);
            const y = at ? at[k][1] : y0 + (slot % 2) * 14;
            const marker = el("g", { class: "fleet-marker", transform: `translate(${x} ${y})` }, svg);
            const turn = el("g", { class: "ship-turn" }, marker);
            const bob = el("g", { class: "map-ship" }, turn);
            el("image", { href: art, x: -SHIP_SIZE / 2, y: -SHIP_SIZE / 2, width: SHIP_SIZE, height: SHIP_SIZE, class: "ship-sprite" }, bob);
            return { marker, turn, x, y };
          });
        };
        let markers = drawFleet(fleet, layer, null, fleet.map((_, k) => slotOf(k)));
        const r = drawFleet([rattler], layer, null, [mSlot])[0];
        if (ship) ship.marker.style.display = "none";
        centre(holeAt, true);
        await wait(2400);
        await talk();
        // the rattler: out of the line, alone, up towards the crack (its own size; the camera goes with it)
        centre(r.marker, false);
        el("ellipse", { cx: 0, cy: SHIP_SIZE * 0.5, rx: 5, ry: 9, class: "ship-flame" }, r.marker.querySelector(".map-ship"));
        await wait(900);
        const target = [at.x, cy];
        const mid = [at.x + 10, (r.y + cy) / 2];
        // (off, up to speed, and on into the beam without stopping: the beam opens as he flies)
        const T1 = 4200;
        await flyPath(layer, r.marker, r.turn, [[r.x, r.y], [r.x, r.y - 70], mid], { from: 0, pace: 0, minTime: T1, ease: "launch" });
        // half way: a beam of light opens to the heart of the crack; he grows small, and from a slow start
        // goes faster and faster along it, at last at the speed of light (the camera holds still)
        const beam = el("line", { x1: mid[0], y1: mid[1], x2: target[0], y2: target[1], class: "finale-ray" }, layer);
        el("line", { x1: mid[0], y1: mid[1], x2: target[0], y2: target[1], class: "finale-ray-core" }, layer);
        layer.insertBefore(beam, r.marker);
        r.marker.classList.add("shrinking");
        // the same speed he arrived with for the first half of the beam, then the stars' speed
        const L1 = 70 + Math.hypot(mid[0] - r.x, mid[1] - (r.y - 70));
        const v1 = (2 * (1 / (2 * 0.35 - 0.35 * 0.35)) * 0.35 * L1) / T1;
        const L2 = Math.hypot(target[0] - mid[0], target[1] - mid[1]);
        const T2 = Math.max(1200, (0.5 * L2) / (0.8 * v1));
        await flyPath(layer, r.marker, r.turn, [mid, target], { from: (Math.atan2(target[1] - mid[1], target[0] - mid[0]) * 180) / Math.PI + 90, pace: 0, minTime: T2, ease: "warp", follow: false, trail: "trail-leave", turnFirst: false });
        r.marker.remove();
        layer.querySelectorAll(".finale-ray, .finale-ray-core").forEach((x) => x.classList.add("fade"));
        // a small light in the crack, about three seconds… then the blast over everything (game.js)
        const spark = el("g", { class: "finale-spark", transform: `translate(${target[0]} ${target[1]})` }, layer);
        el("circle", { r: 16, class: "finale-spark-glow" }, spark);
        el("circle", { r: 5, class: "finale-spark-core" }, spark);
        await wait(3000);
        await dash?.();
        holeAt.remove();
        spark.remove();
        layer.querySelectorAll(".finale-ray, .finale-ray-core").forEach((x) => x.remove());
        await flash?.();
        // (the map may have been drawn anew meanwhile: the fleet stands there again, without him, each where it stood;
        // and the camera stays where it is: nothing jumps)
        if (!markers.length || !markers[0].marker.isConnected) {
          const spots = markers.map((m) => [m.x, m.y]);
          for (const m of markers) m.marker.remove();
          markers = drawFleet(fleet, stops[boss]?.svg || layer, spots);
        }
        await wait(1600);
        await after?.();
        // one by one: the camera jumps to the ship, its word, and off it goes, unhurried, far off the map;
        // while it flies the next one speaks, and between them a credit over the map. Old Brūss's red ship (the last) stays.
        const ways = [[-260, -700], [W + 260, -640], [-260, 700], [W + 260, 660], [W / 2 - 120, -900], [W / 2 + 140, 900], [-260, 0]];
        const leaving = markers.length - 1;
        const flights = [];
        for (let k = 0; k < leaving; k++) {
          // (the map may have been drawn anew meanwhile: those still here stand there again)
          if (!markers[k].marker.isConnected) {
            const spots = markers.slice(k).map((m) => [m.x, m.y]);
            for (const m of markers.slice(k)) m.marker.remove();
            const still = drawFleet(fleet.slice(k), stops[boss]?.svg || layer, spots);
            markers = [...markers.slice(0, k), ...still];
          }
          const m = markers[k];
          const svgNow = m.marker.ownerSVGElement || layer;
          const [tx, dy] = ways[k % ways.length];
          // (no camera jump: the fleet is in view, the camera holds still)
          m.marker.classList.add("speaking");
          await goodbye?.(k);
          m.marker.classList.remove("speaking");
          el("ellipse", { cx: 0, cy: SHIP_SIZE * 0.5, rx: 4, ry: 8, class: "ship-flame" }, m.marker.querySelector(".map-ship"));
          // first straight on the way it looks (up), then, in the air, it turns off on its own way; slowly
          flights.push(
            flyPathNow(svgNow, m.marker, m.turn, [[m.x, m.y], [m.x, m.y - 70], [m.x + (tx - m.x) * 0.12, m.y - 130], [m.x + (tx - m.x) * 0.45, m.y - 120 + dy * 0.25], [tx, m.y + dy]], { from: 0, pace: 3.6, minTime: 8100, trail: "trail-leave", ease: "in", follow: false, turnFirst: false }).then(() => m.marker.remove()),
          );
          // (the next one speaks only once this one has flown out of sight)
          await flights[flights.length - 1];
          await wait(450);
          await credit?.(k);
        }
        await Promise.all(flights);
        // the red ship stays where it stood, in the middle beside the rattler's empty place: it does not move, nothing jumps
        await wait(2350);
        await farewell?.();
        for (const m of markers) m.marker.remove();
        if (ship) ship.marker.style.display = "";
        scroller.classList.remove("watching");
      },
      /** He leaves the boss to us: turns away and is gone in a red flash. */
      async villainLeave() {
        const marker = scroller.querySelector(".villain-marker");
        if (!marker) return;
        const turn = marker.querySelector(".ship-turn");
        const [x, y] = marker.getAttribute("transform").match(/-?[\d.]+/g).map(Number);
        await turnTo(turn, 180, 0, 500);
        marker.classList.add("vanish");
        villainFlash(marker.ownerSVGElement, x, y);
        await new Promise((r) => setTimeout(r, 650));
        marker.remove();
      },
      /** Bring a stop into view, smoothly. */
      focusStop(id) {
        const node = scroller.querySelector(`[data-stop="${id}"]`);
        if (node) centre(node, true);
      },
      /** A shop (or a bar) calls: the camera goes to it and it blinks for a while. */
      beckon(id) {
        const node = scroller.querySelector(`[data-shop="${id}"], [data-outpost="${id}"]`);
        if (!node) return;
        centre(node, true);
        node.classList.remove("beckon");
        void node.getBoundingClientRect();
        node.classList.add("beckon");
        // golden rays turn behind it and little stars fly out of it: "the map is here!"
        node.querySelector(".beckon-fx")?.remove();
        const NS = "http://www.w3.org/2000/svg";
        const fx = document.createElementNS(NS, "g");
        fx.setAttribute("class", "beckon-fx");
        fx.setAttribute("aria-hidden", "true");
        const rays = document.createElementNS(NS, "g");
        rays.setAttribute("class", "beckon-rays");
        for (let k = 0; k < 12; k++) {
          const ray = document.createElementNS(NS, "polygon");
          ray.setAttribute("points", "-5,-30 5,-30 0,-78");
          ray.setAttribute("transform", `rotate(${k * 30})`);
          rays.appendChild(ray);
        }
        fx.appendChild(rays);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + Math.random() * 0.4;
          const star = document.createElementNS(NS, "path");
          star.setAttribute("d", "M0 -6 L1.6 -1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6 -1.6 Z");
          star.setAttribute("class", "beckon-star");
          star.style.setProperty("--dx", `${Math.cos(a) * 80}px`);
          star.style.setProperty("--dy", `${Math.sin(a) * 80}px`);
          star.style.animationDelay = `${(k % 5) * 0.35}s`;
          fx.appendChild(star);
        }
        node.insertBefore(fx, node.firstChild);
        setTimeout(() => {
          node.classList.remove("beckon");
          fx.remove();
        }, 5200);
      },
      /** The camera to a sector's mine (pirates have just closed round it). */
      focusMine(sector) {
        const hub = scroller.querySelector(`[data-minehub="${sector}"]`);
        if (hub) centre(hub, true);
      },
      /** The pirates that just rose on the map: bring them into view. */
      playRaid() {
        const raid = scroller.querySelector(".pirate-node.raid");
        if (raid) centre(raid, true);
      },
      focusShip() {
        // the camera stays on us: wherever the ship is, the map opens there
        const target =
          scroller.querySelector(".ship-marker") ||
          scroller.querySelector(".fork-emblem, .fork-choice") ||
          scroller.querySelector(".planet.next:not(.secret-planet), .trap.ready, .ambush.ready, .pirate-node.ready, .crack-stop.ready");
        if (!target) return;
        const at = along(target);
        scroller.scrollTop += at.d - at.size / 2;
      },
    };
  }

  root.SlidersStarMap = { createStarMap };
})(typeof globalThis !== "undefined" ? globalThis : this);
