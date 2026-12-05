/*
 * Space Sliders — level definitions.
 *
 * Every level is generated deterministically from its seed, so every player
 * gets the exact same field and the same launcher queues.
 *
 * Timed mode (the main game) is a voyage through sectors of space. A sector
 * is a small route map:
 *
 *   road     a few levels in a row
 *   fork     two branches, Left and Right. The branch the player picks is a
 *            detour that ends in the villain's trap; after breaking out the
 *            player comes back to the fork and takes the other branch, which
 *            carries on (to the next fork, or to the boss). Branches never
 *            join.
 *   boss     the sector's last stop
 *
 *   sector 1: road 5, 1 fork of 4+4         → 15 stops
 *   sector 2: road 5, 2 forks of 3+3        → 20 stops
 *   sector 3+: road 3, 3 forks of 3+3       → 25 stops
 *
 * Stops are addressed by id: "s:r3" (road level 3), "s:f2L1" (fork 2, left
 * branch, level 1), "s:t2" (trap of fork 2), "s:boss" — s is the 0-based
 * sector. The field grows and colours are added sector by sector; inside a
 * sector levels get harder with their depth along the route.
 *
 * Puzzle mode: 15 hand-drawn puzzles (6x6 → 9x9, 2 → 5 colours, metal blocks
 * and asteroids) whose launcher balls are arranged for a proven solution.
 */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./puzzles.js") : root.SlidersPuzzles);
  if (node) module.exports = api;
  else root.SlidersLevels = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (PUZZLES) {
  "use strict";
  const T = (typeof SlidersI18n !== "undefined" ? SlidersI18n : require("../i18n.js")).t; // every text the player sees is tagged with T (see src/i18n.js)

  // 8x8 at most: a bigger field cannot be kept in view in the action (9x9 felt too big)
  const MAX_SIZE = 8;
  /**
   * Colours by sector: 2, 3, then 4 from sector 3 to sector 5; the fifth
   * colour only from sector 6 (it came far too early in sector 4).
   */
  const colorsFor = (sector) => (sector <= 1 ? 2 + sector : sector <= 4 ? 4 : 5);

  // ---------- sector routes ----------

  const SECTOR_PLAN = [
    { road: 5, forks: 1, branch: 4 },
    // after 3 levels a stranger asks for help: an optional side road that ends in an
    // ambush; the main road carries on for 3 more levels to the first fork
    { road: 6, forks: 2, branch: 3, quest: { afterRoad: 3, levels: 4 } },
    { road: 3, forks: 3, branch: 3 },
  ];
  /**
   * Sector 5 (the police's): two forks only, then one long road (`tail`) on
   * past the arena to the police and the boss (and Rex's bypass beside it).
   */
  const SPECIAL_PLANS = {
    4: { road: 3, forks: 2, branch: 3, tail: 6 },
    /**
     * Sector 6, the pirates': after the road their whole armada comes for our
     * diamonds (a fight, all but unwinnable); a fork (its detour: the mine the
     * black anomaly took); then the duels, one captain at a time with three
     * levels between; the king's base; a last fork (its detour: an outpost the
     * anomaly holds, the shop beyond it); the boss.
     */
    5: { road: 3, forks: 2, branch: 3, chains: { 0: ["p0"], 1: ["p1", "r4", "r5", "r6", "p2", "r7", "r8", "r9", "p3"] } },
    /**
     * Sector 7: robbed of everything, the old rattler is all we have. The light
     * girl only said "follow the light". The road goes on as ever; beside it,
     * past its third planet, something glimmers: each glimmer a bright room
     * (three of them), the last one the temple where she waits with the second
     * light ship, Stars. A side way, flown whenever the player likes.
     */
    6: { road: 3, forks: 3, branch: 3, chains: { 0: ["r4", "r5", "r6"] }, light: ["w1", "w2", "w3", "ws"] },
  };
  const planFor = (s) => SPECIAL_PLANS[s] || SECTOR_PLAN[Math.min(s, SECTOR_PLAN.length - 1)];
  /** The side quest only happens in its own sector, not in the repeats past the map. */
  const questFor = (s) => (s < SECTOR_PLAN.length ? SECTOR_PLAN[s].quest || null : null);

  /** What each side of a fork is like. */
  const BRANCHES = {
    L: { name: T`Drūpošais ceļš`, blurb: T`Neiztīrītas atlūzas pārvēršas par kodoliem.`, ripen: [9, 8, 7, 9] },
    R: { name: T`Asteroīdu josla`, blurb: T`Asteroīdi aizsprosto līnijas, līdz blakus sprādziens tos saskalda.`, asteroids: [3, 4, 5, 4] },
  };
  /**
   * From sector 5 on each sector's forks offer two roads of their own, built
   * from hazards the player already knows (mines, creeping mines, time bombs,
   * armour, crumbling, asteroids), one or two at a time. `icon` = the
   * picture on the fork. Sectors 1-4 keep the two roads above.
   */
  const SECTOR_BRANCHES = {
    4: {
      L: { name: T`Mīnu lauks`, blurb: T`Bumba, kas apstājas uz mīnas, uzsprāgst un atņem laiku.`, icon: "mines", mines: 2 },
      R: { name: T`Bumbu josla`, blurb: T`Laika bumbas jāatmīnē laikus, citādi tās nozog laiku.`, icon: "bomb", bomb: { fuse: 7, every: 5 } },
    },
    5: {
      L: { name: T`Rāpojošās mīnas`, blurb: T`Mīnas pēc dažiem šāvieniem pārrāpo uz citu vietu.`, icon: "mines", mines: 2, mineDrift: 4 },
      R: { name: T`Asteroīdu drupas`, blurb: T`Asteroīdi un drūpošas bumbas kopā.`, icon: "asteroids", asteroids: 4, ripen: 9 },
    },
    6: {
      L: { name: T`Drūpošās mīnas`, blurb: T`Drūpošas bumbas un mīnas kopā.`, icon: "ripen", ripen: 9, mines: 1 },
      R: { name: T`Bumbu asteroīdi`, blurb: T`Asteroīdi un laika bumbas kopā.`, icon: "bomb", asteroids: 3, bomb: { fuse: 8, every: 5 } },
    },
    7: {
      L: { name: T`Bruņu lauks`, blurb: T`Vairāk bruņotu kodolu.`, icon: "armor", armoredPlus: 1 },
      R: { name: T`Bumbu lietus`, blurb: T`Laika bumbas nāk biežāk.`, icon: "bomb", bomb: { fuse: 8, every: 4 } },
    },
    8: {
      L: { name: T`Rāpojošais drūpums`, blurb: T`Drūpošas bumbas un rāpojoša mīna.`, icon: "ripen", ripen: 9, mines: 1, mineDrift: 4 },
      R: { name: T`Akmeņu lauks`, blurb: T`Asteroīdi un vairāk bruņotu kodolu.`, icon: "asteroids", asteroids: 4, armoredPlus: 1 },
    },
    9: {
      L: { name: T`Visu ceļš`, blurb: T`Drūpums, asteroīdi un mīna vienlaikus.`, icon: "ripen", ripen: 9, asteroids: 3, mines: 1 },
      R: { name: T`Pēdējā josla`, blurb: T`Laika bumbas un rāpojoša mīna.`, icon: "bomb", bomb: { fuse: 8, every: 5 }, mines: 1, mineDrift: 4 },
    },
  };
  /** The road on one side of the forks of sector s. */
  function branchFor(s, side) {
    const own = SECTOR_BRANCHES[s];
    if (own) return own[side];
    return { ...BRANCHES[side], icon: side === "L" ? "ripen" : "asteroids" };
  }
  const other = (side) => (side === "L" ? "R" : "L");

  /**
   * Sector 4 (index 3) has a road of its own (the black hole far ahead has
   * torn a crack through it), played in this order:
   *   road r1–r7      the shop, the anomaly; r7 (62) sits on the black crack
   *   cb              a planet half in the crack: Nezināmais calls it the
   *                   first test; an empty room with a 2×2 blackness. Beaten,
   *                   the crack there closes and an outpost stands in its place
   *   e1–e4           back at 62 and along the other side
   *   t1              the mine, besieged by pirates (a pirate fight): freed,
   *                   it is the sector's mine
   *   v1, v2, vf      the "merchant" calls: his flickering road and room (Kais)
   *   u1, cm          one level, then the crack's monster in a room full of balls
   *   k1–k3, cx       along the great crack: levels with black anomalies in
   *                   them, then the big monster (2×3, in the middle)
   *   n1, p1, n2, n3  back and on to the boss: pirates catch us on the way and
   *                   take us to their base (the fight), then the boss
   * (Older saves may stand on the time-loop road z1, z2: they are mapped on load.)
   */
  const CRACK_SECTOR = 3;
  /** The scripted road of the crack sector, by part. */
  function crackScript(s) {
    const id = (x) => `${s}:${x}`;
    return {
      crack: id("cb"),
      east: [1, 2, 3, 4].map((j) => id(`e${j}`)),
      siege: id("t1"),
      fake: [id("v1"), id("v2")],
      room: id("vf"),
      lone: id("u1"),
      monster: id("cm"),
      rift: [1, 2, 3].map((j) => id(`k${j}`)),
      big: id("cx"),
      last: [1, 2, 3].map((j) => id(`n${j}`)),
      pirates: id("p1"),
    };
  }
  /** Its stops in play order. */
  function crackOrder(s, layout) {
    const c = layout.script;
    // (the false merchant's road is a detour off to the side: crackDetour)
    return [...layout.road, c.crack, ...c.east, c.siege, c.lone, c.monster, ...c.rift, c.big, c.last[0], c.pirates, c.last[1], c.last[2], layout.boss];
  }
  /**
   * The false merchant's road (sector 4): once the mine is free, Kais (with
   * the merchant's face) calls us off the main road; his two planets and his
   * "warehouse" lead off to the side and end there (no number, a detour).
   */
  function crackDetour(s) {
    const c = crackScript(s);
    return [...c.fake, c.room];
  }
  const CRACK_ROAD = 7;
  /** Sector 5 is ice: frozen cores (see freeze in rules.js). */
  const ICE_SECTOR = 4;
  const ICE = { share: 0.34, layers: 2 };
  /**
   * A stop in the middle of a sector, after fork `after`: sector 6's great
   * pirate base, where the pirate king takes everything (it cannot be won),
   * and sector 8's monster sitting on the pirates' main base.
   */
  /** A monster on the map: its body picture (0 the first one, 1–7 the later ones), and a tentacle for each socket. */
  const monster = (s, j, after, body, arms) => ({ after, id: `${s}:mo${j}`, kind: "monster", body, m: j, tentacles: Array.from({ length: arms }, (_, k) => `${s}:m${j}t${k + 1}`) });
  const MID_STOPS = {
    5: [{ after: 1, id: "5:kb", kind: "kingBase" }],
    // (four tentacles round it on the map: each its own room, in any order; then the eye)
    7: [{ after: 2, id: "7:mo", kind: "monster", body: 0, m: 1, tentacles: ["7:mt1", "7:mt2", "7:mt3", "7:mt4"] }],
    // sector 9: three of them, one after each fork; sector 10 swarms with five
    8: [monster(8, 1, 1, 2, 3), monster(8, 2, 2, 6, 4), monster(8, 3, 3, 5, 5)],
    9: [monster(9, 1, 1, 1, 2), monster(9, 2, 1, 3, 2), monster(9, 3, 2, 7, 3), monster(9, 4, 2, 0, 4), monster(9, 5, 3, 4, 6)],
  };
  const midsOf = (s) => MID_STOPS[s] || [];
  /** Every stop of sector s, grouped. */
  /** The last sector (10): five tentacles of the thing in the black hole, one room each, before the boss. */
  const FINALE_SECTOR = 9;
  const FINALE_ARMS = 5;
  /** The fork whose detour ends at the skull gate (sector 9's third) instead of a trap. */
  const SKULL_FORK = { sector: 8, k: 3 };
  function sectorLayout(s) {
    const plan = planFor(s);
    const script = s === CRACK_SECTOR ? crackScript(s) : null;
    const road = Array.from({ length: script ? CRACK_ROAD : plan.road }, (_, i) => `${s}:r${i + 1}`);
    const forks = Array.from({ length: script ? 0 : plan.forks }, (_, f) => {
      const k = f + 1;
      const side = (sd) => Array.from({ length: plan.branch }, (_, j) => `${s}:f${k}${sd}${j + 1}`);
      // (sector 9's last fork: no trap on its detour; the skull gate's rooms stand there instead, not on the way)
      const skull = s === SKULL_FORK.sector && k === SKULL_FORK.k;
      return { id: `${s}:f${k}`, k, L: side("L"), R: side("R"), trap: `${s}:t${k}`, ...(skull ? { noTrap: true, skull: true } : {}) };
    });
    const q = questFor(s);
    const quest = q && {
      id: `${s}:q`,
      afterRoad: q.afterRoad,
      levels: Array.from({ length: q.levels }, (_, j) => `${s}:q${j + 1}`),
      ambush: `${s}:qa`,
    };
    // (the road after the forks: numbered on from the first road, r4, r5 …)
    const tail = Array.from({ length: script ? 0 : plan.tail || 0 }, (_, k) => `${s}:r${plan.road + k + 1}`);
    // stops strung on the road after the road itself (0) or after fork k (sector 6's raid and duels)
    const chains = {};
    for (const [k, ids] of Object.entries((!script && plan.chains) || {})) chains[k] = ids.map((x) => `${s}:${x}`);
    // (sector 7's glimmers: from the road's last planet, off to the side)
    const light = !script && plan.light ? { from: road[road.length - 1], ids: plan.light.map((x) => `${s}:${x}`) } : null;
    // (`mid`: the first of them, for the sectors with only one)
    // (the last sector: the five tentacles out of the black hole, before the black hole itself)
    const finale = s === FINALE_SECTOR ? Array.from({ length: FINALE_ARMS }, (_, k) => `${s}:ht${k + 1}`) : null;
    return { sector: s, road, forks, tail, chains, quest, script, light, finale, mid: midsOf(s)[0] || null, mids: midsOf(s), boss: `${s}:boss` };
  }

  /** Levels (stops without traps) in sector s. */
  function levelsIn(s) {
    const p = planFor(s);
    if (s === CRACK_SECTOR) return CRACK_ROAD + 4 + 2 + 1 + 3 + 3 + 1;
    const chained = Object.values(p.chains || {}).flat().filter((x) => /^[rw]\d/.test(x)).length;
    return p.road + p.forks * p.branch * 2 + (p.tail || 0) + chained + 1 + midsOf(s).length;
  }

  /**
   * The stops of sector s in the order they are played, given the chosen
   * routes ({ forkId: "L" | "R" }). Stops at the first undecided fork:
   * `pending` is that fork's id.
   */
  /**
   * Rex's secret bypass (the police sector): once he has shown it
   * (`routes["s:by"]` = the stop the ship stood at), the sector's road ends
   * there, its BYPASS_LEVELS levels follow, then the boss, past the police.
   * What lies between stays unplayed, in clouds.
   */
  const BYPASS_LEVELS = 6;
  const bypassIds = (s) => Array.from({ length: BYPASS_LEVELS }, (_, j) => `${s}:by${j + 1}`);
  function playOrder(s, routes) {
    const from = routes && routes[`${s}:by`];
    const plain = plainOrder(s, routes);
    if (!from) return plain;
    const i = plain.stops.indexOf(from);
    if (i < 0) return plain;
    return { stops: [...plain.stops.slice(0, i + 1), ...bypassIds(s), `${s}:boss`], pending: null, side: plain.side };
  }

  /**
   * A fork: its DETOUR side leads to the villain's trap (and back), the other
   * one is the road on to the boss. The player picks either: the detour first
   * (as it always was: `routes[fork] = side`), or the boss road first
   * (`routes[fork + "m"]` set): then the detour stays open beside the road,
   * a chain of its own (`side`), to be flown whenever the player likes.
   */
  const DETOUR = "L";
  /**
   * The routes the level numbers are counted on: every fork as if its detour
   * came first (undecided ones too). So a planet's number never changes with
   * the choice, and the fork's planets show theirs before it.
   */
  function canonRoutes(routes) {
    const out = { ...(routes || {}) };
    for (const k of Object.keys(out)) if (/:f\d+m$/.test(k)) delete out[k];
    for (let s = 0; s < 14; s++) for (const f of sectorLayout(s).forks || []) if (!out[f.id]) out[f.id] = DETOUR;
    return out;
  }
  function plainOrder(s, routes) {
    const layout = sectorLayout(s);
    if (layout.script) return { stops: crackOrder(s, layout), pending: null };
    const quest = layout.quest;
    const split = quest ? quest.afterRoad : layout.road.length;
    const stops = layout.road.slice(0, split);
    if (quest) {
      // the stranger's request: "Y" = help him (his road, then back here), "N" = fly on
      const answer = routes[quest.id];
      if (!answer) return { stops, pending: quest.id };
      if (answer === "Y") stops.push(...quest.levels, quest.ambush);
      stops.push(...layout.road.slice(split));
    }
    const side = []; // detours left open beside the road: one chain per fork
    stops.push(...(layout.chains[0] || []));
    if (layout.light) side.push(layout.light.ids);
    for (const fork of layout.forks) {
      const way = routes[fork.id];
      if (!way) return { stops, pending: fork.id, side };
      const field = (PIRATES[s] || []).find((x) => x.kind === "field" && x.fork === fork.k);
      const detour = [...fork[way], ...(fork.noTrap ? [] : [fork.trap]), ...(field ? [`${s}:${field.id}`] : [])]; // pirates wait after the trap
      if (routes[`${fork.id}m`]) side.push(detour);
      else stops.push(...detour);
      stops.push(...fork[other(way)]);
      stops.push(...(layout.chains[fork.k] || []));
      for (const mid of layout.mids) if (mid.after === fork.k) stops.push(...(mid.tentacles || []), mid.id);
    }
    stops.push(...layout.tail, ...(layout.finale || []), layout.boss);
    return { stops, pending: null, side };
  }

  // ---------- pirates ----------

  /**
   * Pirate attacks, per sector:
   *   field   a "?" on the road right after a fork's trap, before the branch
   *           played second: a stop that has to be flown through
   *   ambush  unmarked: the ship is caught on its way to the first planet of
   *           the branch played second at fork `fork`
   *   chest   unmarked: the first flight after the sector's treasure chest
   *           has been opened (`home`: they belong to another pirate's base)
   *   hideout a well hidden lair off the road: `levels` pirate fights in a
   *           row, then their base (fought with `baseFight`). It shows on
   *           the map only once the stranger's ship signal leads there.
   *           Losing a fight there costs nothing: try again.
   * Win or lose, the road goes on. Losing costs the coins and the
   * pirates fall back to a small base beside the place, which can be
   * attacked again and again until it falls.
   */
  const PIRATES = {
    // sector 1: Kapteinis Bzz heard of the gift chest; how many come depends on
    // how much is dug in it (GREED), and they strike on the flight after it
    0: [{ id: "p1", kind: "chest", fight: "scouts" }],
    1: [
      { id: "p1", kind: "field", fork: 1, fight: "bombers" },
      { id: "p2", kind: "ambush", fork: 2, fight: "captain" },
      // a small patrol waits for whoever leaves the chest; beaten or not, they
      // fly home to the base of the fork-1 pirates (one owner, two bases)
      { id: "p3", kind: "chest", fight: "patrol", home: "p1" },
    ],
    // sector 3 is "free of pirates" (the border guard swears it); Kapteinis
    // Āmurs hides in a lair that only the stranger's ship signal reveals,
    // down from the bar "Violetā Varde" (the trap of fork 3)
    2: [{ id: "p1", kind: "hideout", fork: 3, levels: 5, fight: "lair", baseFight: "hammer", poorBase: true }],
    // sector 4: Kapteinis Lūrs attacks us on the last road; beaten, he flees to his base beside it
    3: [{ id: "p1", kind: "field", prev: "n1", at: "n2", fight: "captain" }],
    // sector 6: the armada comes for our diamonds (all but unwinnable), then
    // the three captains, one duel at a time on the road (a lost duel costs
    // nothing: fly in again; and no bases to burn any more)
    5: [
      { id: "p0", kind: "raid", fight: "armada", captain: "pirate" },
      { id: "p1", kind: "duel", fight: "bombers", captain: "pirate" },
      { id: "p2", kind: "duel", fight: "captain", captain: "lurs" },
      { id: "p3", kind: "duel", fight: "hammer", captain: "amurs" },
    ],
  };

  /** Each attack is a different kind of fight; the pirate ships are the cores. */
  const FIGHTS = {
    // sector 1's raid after the gift chest: the more was dug, the bigger the crew
    // past 350 dug a whole fleet waits: greed is punished, it is (nearly) never beaten
    scouts: {
      name: T`Pirātu izlūki`,
      waves: 1,
      // their base: a little harder than the raid (one wave more, armoured ships)
      baseWaves: 1,
      baseArmored: 1,
      tiers: [
        { name: T`Pirātu izlūki`, waves: 0, pace: 1 },
        { name: T`Pirātu iebrucēji`, waves: 1, pace: 1.08, armored: 1 },
        { name: T`Pirātu flote`, waves: 8, pace: 1.4, armored: 3, debris: { every: 2, count: 2 }, bomb: { fuse: 6, every: 3 } },
      ],
    },
    // sector 2: the bombers' base is short (3 waves); the captain's base holds out long (6)
    // (their time bomb: 9 shots to defuse it, a new one 4 shots after; 6 was too tight)
    bombers: { name: T`Bumbvedēji`, waves: 3, baseWaves: -1, bomb: { fuse: 9, every: 4 } },
    captain: { name: T`Kapteinis Lūrs`, waves: 3, baseWaves: 2, baseDrain: 0.85, armored: 2, debris: { every: 3, count: 1 } },
    // sector 6: the whole pirate armada at once (it is not meant to be beaten)
    armada: { name: T`Pirātu armāda`, waves: 9, pace: 1.45, armored: 3, debris: { every: 2, count: 2 }, bomb: { fuse: 6, every: 3 } },
    // sector 2's chest: a small patrol
    patrol: { name: T`Lūra patruļa`, waves: 2, debris: { every: 3, count: 1 } },
    // the lair's guards: shorter fights, one after another
    lair: { name: T`Slēptuves sardze`, waves: 2, armored: 1, debris: { every: 3, count: 1 }, ease: 0.9 },
    // pirates round a mine: a short fight to drive them off
    siege: { name: T`Raktuvju ielenkums`, waves: 2, debris: { every: 3, count: 1 } },
    // pirates holding a place on the road (where the sector's other traps stood)
    held: { name: T`Pirātu sardze`, waves: 3, armored: 1, debris: { every: 4, count: 1 } },
    // Kais at his chest: he always tries to cheat us; whether it works is up to us
    kaiRaid: { name: T`Kaia slazds`, waves: 11, armored: 1, debris: { every: 3, count: 2 }, pace: 1.15 },
    // the stranger's own ship, taken by force: he fights hard for it
    lavaRaid: { name: T`Uguns Šķēpa kapteinis`, waves: 4, armored: 2, debris: { every: 3, count: 2 }, pace: 1.2 },
    // the hammerhead's crew: heavy armour and junk thrown often
    hammer: { name: T`Āmura flote`, waves: 3, armored: 2, debris: { every: 3, count: 2 }, baseDrain: 0.85 },
  };
  /**
   * Digging in the gift chest is heard: from GREED[k] coins on, crew tier k+1
   * comes for it (tier 0 comes anyway). SHIPS is how many show on the badge.
   */
  const GREED = [150, 350];
  const GREED_SHIPS = [2, 4, 6];
  const greedTier = (coins) => GREED.filter((at) => coins >= at).length;

  /** The slowest a pirate base's bar may drain from sector 3 on (sector 2's captain: 1.64). */
  const BASE_MIN_DRAIN = 1.6;
  /** Pirates press harder than the road: the bar drains this much faster. */
  const PIRATE_DRAIN = 1.15;

  /** Loot for beating them; a base holds more. */
  function pirateLoot(id) {
    const p = parseStop(id);
    const base = p.kind === "pirateBase";
    const cfg = pirateCfg(p.pirate);
    // the lair: little at each post, and the base has hardly anything left
    if (cfg && cfg.kind === "hideout") return base ? { coins: 120, gems: 3, capsule: null } : { coins: 50, gems: 1, capsule: null };
    return {
      // past sector 2 the loot grows only a little (coins came too fast from sector 3)
      coins: (base ? 150 : 60) + Math.min(1, p.sector) * (base ? 100 : 60) + Math.max(0, p.sector - 1) * (base ? 30 : 20),
      gems: (base ? 4 : 2) + p.sector,
      capsule: base ? 25 : null,
    };
  }

  function pirateCfg(pirateId) {
    const p = parseStop(pirateId);
    return (PIRATES[p.sector] || []).find((x) => `${p.sector}:${x.id}` === pirateId) || null;
  }

  /**
   * The attacks of sector s for the routes chosen so far: id, base id and,
   * for fork attacks, the planet they guard (null while the fork is open).
   */
  function piratesFor(s, routes = {}) {
    return (PIRATES[s] || []).map((cfg) => {
      const id = `${s}:${cfg.id}`;
      let anchor = cfg.at ? `${s}:${cfg.at}` : null;
      if (cfg.fork) {
        const first = routes[`${s}:f${cfg.fork}`];
        anchor = first ? `${s}:f${cfg.fork}${other(first)}1` : null;
      }
      const levels = cfg.kind === "hideout" ? Array.from({ length: cfg.levels }, (_, j) => `${s}:h${j + 1}`) : null;
      // pirates with a `home` have no base of their own: they fly to that pirate's base
      return { ...cfg, id, prev: cfg.prev ? `${s}:${cfg.prev}` : null, base: cfg.home ? `${s}:${cfg.home}b` : `${id}b`, anchor: cfg.kind === "hideout" ? null : anchor, levels, name: FIGHTS[cfg.baseFight || cfg.fight].name };
    });
  }

  /**
   * A pirate fight (or the attack on their base): the size and colours of
   * the sector, the fight's own twist, a little harder at the base. Every
   * attempt gets one of the stop's proven-winnable fields.
   */
  function pirateLevel(id, attempt = 0, tier = 0) {
    const p = parseStop(id);
    const cfg = p.kind === "pirateSiege" ? { fight: "siege" } : p.kind === "pirateHeld" ? { fight: "held" } : p.kind === "lavaRaid" || p.kind === "kaiRaid" ? { fight: p.kind } : pirateCfg(p.pirate);
    const base = p.kind === "pirateBase";
    const f = FIGHTS[base && cfg.baseFight ? cfg.baseFight : cfg.fight];
    const t = (!base && f.tiers && f.tiers[tier]) || null;
    const key = t ? `${id}@${tier}` : id;
    const seeds = PIRATE_SEEDS[key] || [candidateSeed(key, attempt)];
    // (a held place: the field of the last planet before it)
    const shape = p.kind === "pirateHeld" ? { ...levelShape(heldShapeOf(p)), id } : p.kind === "pirateSiege" || p.kind === "lavaRaid" || p.kind === "kaiRaid" ? { ...levelShape(`${p.sector}:r1`), id } : levelShape(id);
    const pace = f.pace || shape.drain * PIRATE_DRAIN;
    // from sector 3 on a pirate base holds out at least as long and as hard as the captain's
    // base in sector 2 (6 waves, armour, a fast bar), and a little more every sector after
    const hard = base && p.sector >= 2;
    const baseWaves = f.waves + (base ? 1 + (f.baseWaves || 0) : 0) + (t ? t.waves : 0);
    return {
      ...shape,
      drain: Math.max(hard ? BASE_MIN_DRAIN : 0, (t ? pace * t.pace : pace) * (base && f.baseDrain ? f.baseDrain : 1) * (f.ease || 1)),
      refill: f.refill !== false,
      pirate: cfg.fight,
      pirateName: t ? t.name : f.name,
      tier: t ? tier : 0,
      // (a captain's duel: two waves of the usual fight, the third is the duel itself, fought like the arena)
      waves: cfg.kind === "duel" ? 2 : hard ? Math.max(baseWaves, 6 + Math.floor((p.sector - 2) / 2)) : baseWaves,
      armored: Math.max(hard ? 3 : 0, (t && t.armored) || (f.armored || 0) + (base && f.armored ? 1 : 0) + (base ? f.baseArmored || 0 : 0)),
      bomb: (t && t.bomb) || f.bomb || null,
      debris: (t && t.debris) || f.debris || null,
      ripen: null,
      asteroids: 0,
      seed: seeds[attempt % seeds.length],
    };
  }

  // ---------- extras: shops and secret roads ----------

  /**
   * Optional stops off the main route, per sector. They are never part of
   * playOrder(): the player visits them when they like.
   *   shop    a station on a short spur towards the middle of the map. It
   *           shows as "?" until the ship has been there. It hangs off the
   *           3rd planet of the branch played second, so it always sits next
   *           to the same level number whichever branch was taken first.
   *           Each item can be bought `qty` times.
   *           With `at` instead it hangs off that road planet. A map with
   *           `hike` is the merchant's trick: the first time you try to buy
   *           it he changes his mind and the price stays `hike` for good.
   *   secret  a hidden road that the shop's treasure map reveals: it leaves
   *           the road planet `from`, has `levels` unnumbered levels and ends
   *           in a treasure chest.
   *   chase   the stranger who robbed the player shows up again once the
   *           trap of fork `fork` is broken, and flees. Only for players who
   *           helped him (and were robbed). Chasing him is optional: `levels`
   *           unnumbered levels, then the catch (a room where his ship hops
   *           around the field: hit it `runner.hits` times before the moves
   *           run out). Caught, he hands over the map he bought with the
   *           stolen coins: it shows a second chest (`chest`, `room`).
   *
   * A chest's `artifacts` are [id, level] pairs: an artifact found again at a
   * higher level grows to that level.
   */
  const EXTRAS = {
    0: {
      shop: {
        branchJ: 3,
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 60 },
          { id: "capsule25", kind: "capsule", pct: 25, qty: 1, price: 80 },
          // a gift: the merchant lures us into his map business (the next one costs)
          { id: "map", kind: "map", qty: 1, price: 0 },
        ],
      },
      // sector 1 teaches: its chest room has no limits at all (later chests: moves or a clock)
      secret: { from: "r3", levels: 3, chest: { coins: 100, gems: 2, capsule: 50, artifacts: [["pocket", 1]] }, room: { free: true } },
    },
    1: {
      // level 16, right at the start of sector 2
      shop: {
        at: "r2",
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 60 },
          { id: "capsule50", kind: "capsule", pct: 50, qty: 1, price: 150 },
          { id: "map", kind: "map", qty: 1, price: 1000, hike: 2000 },
          // ships are sold only in the map's shops (not in the garage): the guard
          // of sector 3 lets no old rattler through
          { id: "comet", kind: "ship", ship: "comet", qty: 1, price: 1800 },
        ],
      },
      // the dear map's chest: hardly anything in it, and a rusty key nobody needs (yet)
      secret: { from: "r4", levels: 3, chest: { coins: 40, gems: 1, artifacts: [["key", 1]] }, room: { poor: true } },
    },
    // sector 3: the treasure map is sold in the "Violetā Varde" bar (no shop here);
    // whoever helped Kais in sector 2 (and was robbed) spots him at
    // the first fork; his map leads to a harder chest, but a generous one
    2: {
      secret: { from: "r2", levels: 3, chest: { coins: 450, gems: 7, capsule: 50 }, room: { locks: 3 } },
      chase: {
        fork: 1,
        levels: 3,
        runner: { hits: 3, every: 2, shots: 20 },
        chest: { coins: 350, gems: 8, capsule: 25, artifacts: [["pocket", 2]] },
        room: { locks: 4 },
        // his treasure map: a road of its own from the start of the sector to the chest
        map: { from: "r1", levels: 3 },
      },
    },
    // sector 4: the merchant on the second road, a treasure map and its chest
    3: {
      // beside the road: the time trap's middle road climbs where the shop used to stand
      shop: {
        at: "r2",
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 90 },
          { id: "nova", kind: "special", type: "nova", qty: 1, price: 165 },
          { id: "capsule50", kind: "capsule", pct: 50, qty: 1, price: 225 },
          { id: "map", kind: "map", qty: 1, price: 2500 },
          { id: "breaker", kind: "ship", ship: "breaker", qty: 1, price: 5000, gems: 15 },
        ],
      },
      secret: { from: "r2", levels: 3, chest: { coins: 1800, gems: 8, capsule: 50, artifacts: [["pocket", 3]] }, room: { locks: 3 } },
    },
    // sector 5: the merchant on the second road, a treasure map and its chest
    4: {
      shop: {
        branchJ: 2,
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 100 },
          { id: "nova", kind: "special", type: "nova", qty: 1, price: 180 },
          { id: "laser", kind: "special", type: "laser", qty: 1, price: 240 },
          { id: "capsule50", kind: "capsule", pct: 50, qty: 1, price: 250 },
          { id: "map", kind: "map", qty: 1, price: 2900 },
          // the three old maps (one chest each): sold, not given (the arena pays for them)
          { id: "old1", kind: "oldMap", n: 1, qty: 1, price: 450 },
          { id: "old2", kind: "oldMap", n: 2, qty: 1, price: 650 },
          { id: "old3", kind: "oldMap", n: 3, qty: 1, price: 900 },
        ],
      },
      secret: { from: "r2", levels: 3, chest: { coins: 2100, gems: 9, capsule: [50, 25], artifacts: [["pocket", 4]] }, room: {} },
    },
    // sector 6: the merchant on the second road, a treasure map and its chest
    5: {
      // sector 6: past the outpost the black anomaly holds (the second fork's detour)
      shop: {
        beyond: "t2",
        branchJ: 2,
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 110 },
          { id: "nova", kind: "special", type: "nova", qty: 1, price: 195 },
          { id: "laser", kind: "special", type: "laser", qty: 1, price: 255 },
          { id: "capsule50", kind: "capsule", pct: 50, qty: 1, price: 275 },
          { id: "map", kind: "map", qty: 1, price: 3250 },
        ],
      },
      secret: { from: "r2", levels: 3, chest: { coins: 2400, gems: 10, capsule: 50, artifacts: [] }, room: { locks: 3 } },
    },
    // sector 7: the merchant on the second road, a treasure map and its chest
    6: {
      shop: {
        branchJ: 2,
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 120 },
          { id: "nova", kind: "special", type: "nova", qty: 1, price: 210 },
          { id: "laser", kind: "special", type: "laser", qty: 1, price: 270 },
          { id: "capsule75", kind: "capsule", pct: 75, qty: 1, price: 300 },
          { id: "map", kind: "map", qty: 1, price: 3600 },
        ],
      },
      secret: { from: "r2", levels: 3, chest: { coins: 2700, gems: 11, capsule: [75, 50], artifacts: [] }, room: {} },
    },
    // sector 8: the merchant on the second road, a treasure map and its chest
    7: {
      shop: {
        branchJ: 2,
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 130 },
          { id: "nova", kind: "special", type: "nova", qty: 1, price: 225 },
          { id: "laser", kind: "special", type: "laser", qty: 1, price: 285 },
          { id: "capsule75", kind: "capsule", pct: 75, qty: 1, price: 325 },
          { id: "map", kind: "map", qty: 1, price: 4000 },
        ],
      },
      secret: { from: "r2", levels: 3, chest: { coins: 3000, gems: 12, capsule: 75, artifacts: [["pocket", 5]] }, room: { locks: 3 } },
    },
    // sector 9: the merchant on the second road, a treasure map and its chest
    8: {
      shop: {
        branchJ: 2,
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 140 },
          { id: "nova", kind: "special", type: "nova", qty: 1, price: 240 },
          { id: "laser", kind: "special", type: "laser", qty: 1, price: 300 },
          { id: "capsule75", kind: "capsule", pct: 75, qty: 1, price: 350 },
          { id: "map", kind: "map", qty: 1, price: 4400 },
        ],
      },
      secret: { from: "r2", levels: 3, chest: { coins: 3300, gems: 13, capsule: [75, 75], artifacts: [["pocket", 6]] }, room: {} },
    },
    // sector 10: the merchant on the second road, a treasure map and its chest
    9: {
      shop: {
        branchJ: 2,
        items: [
          { id: "rainbow", kind: "special", type: "rainbow", qty: 3, price: 150 },
          { id: "nova", kind: "special", type: "nova", qty: 1, price: 255 },
          { id: "laser", kind: "special", type: "laser", qty: 1, price: 315 },
          { id: "capsule75", kind: "capsule", pct: 75, qty: 1, price: 375 },
          { id: "map", kind: "map", qty: 1, price: 4800 },
        ],
      },
      secret: { from: "r2", levels: 3, chest: { coins: 6200, gems: 14, capsule: 75, artifacts: [["pocket", 7]] }, room: { locks: 3 } },
    },
  };

  /**
   * Artifacts: rare finds that change a rule for good. They are kept in the
   * garage.
   */
  const ARTIFACTS = {
    pocket: {
      name: T`Seifs`,
      // the share of the coins a robber cannot take, by level. Found in the
      // chests of sectors 1, 3, 4, 5, 8, 9 and 10; none in sectors 6 and 7: in 6
      // the pirate king takes everything, the safe too (Bea gives it back in 8)
      // each level hides only 3% more (the safe used to be far too strong)
      power: [0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.21],
      imgs: [
        "assets/icons/safe-1.webp",
        "assets/icons/safe-2.webp",
        "assets/icons/safe-3.webp",
        "assets/icons/safe-4.webp",
        "assets/icons/safe-5.webp",
        "assets/icons/safe-6.webp",
        "assets/icons/safe-7.webp",
      ],
      blurb: (lv) => T`Kad tevi aplaupa, ${Math.round(ARTIFACTS.pocket.power[lv] * 100)}% monētu paliek seifā.`,
      color: "#c58bff",
      icon: "i-pocket",
    },
    // not found anywhere: it grows by itself, a level (10%) for every sector cleared (its boss beaten)
    sands: {
      name: T`Laika smiltis`,
      // the share of the bar each new wave of cores adds, by level
      power: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
      blurb: (lv) => T`Katrs jauns kodolu vilnis piepilda laika joslu par ${Math.round(ARTIFACTS.sands.power[lv] * 100)}%. Aug par 10% ar katru iziet sektoru.`,
      color: "#ffcf5a",
      icon: "i-sands",
      // the hourglass grows finer with its level: bronze, steel, violet, gold
      imgs: [1, 1, 2, 2, 2, 3, 3, 3, 4, 4].map((n) => `assets/icons/sands-${n}.webp`),
    },
    receiver: {
      name: T`Radio uztvērējs`,
      power: [0, 0],
      blurb: () => T`Svešzemnieka uztvērējs: rāda melno anomāliju signālus. No 4. sektora katrā sektorā kartē parādās anomālija.`,
      color: "#9a7bff",
      icon: "i-receiver",
      img: "assets/icons/receiver.webp",
    },
    // not carried like the others: one for every pirate base that fell (they count towards
    // the pirate hunter's status); here so it rises like an artifact when it is won
    blackSkull: {
      name: T`Melnais galvaskauss`,
      power: [0, 0],
      blurb: () => T`Viens par katru iznīcinātu pirātu bāzi.`,
      color: "#c0283c",
      icon: "i-jolly",
      img: "assets/icons/black-skull.webp",
    },
    blackDiamond: {
      name: T`Melnie dimanti`,
      // the level is how many of the three have been found
      power: [0, 1, 2, 3],
      blurb: (lv) => T`Atrasti ${lv} no 3. Tirgotājs par tiem labi samaksās.`,
      color: "#6a5c8f",
      icon: "i-blackdiamond",
      img: "assets/icons/black-diamond.webp",
    },
    // the prize of every golden room: the light ship grows a level each time
    lightCore: {
      name: T`Gaismas kuģa uzlabojums`,
      // the biggest time capsule a level may carry, by level (25% before any upgrade)
      power: [25, 50, 75, 100, 100, 100],
      blurb: (lv) => T`Gaismas kuģis ved +${lv} Varavīksnes un +${lv} Novas. Laika kapsulas līdz +${ARTIFACTS.lightCore.power[lv]}%.`,
      color: "#fff2b0",
      icon: "i-lightcore",
      img: "assets/icons/lightcore.webp",
    },
    // sector 2's hidden room: Pablo's glass aquarium turns into a floating bubble of water and light
    lightWater: {
      name: T`Gaismas ūdens kodols`,
      power: [0, 1],
      blurb: () => T`Pablo vairs nepeld stikla traukā: viņu nes gaismas un ūdens burbulis.`,
      color: "#7fe8ff",
      icon: "i-lightcore",
      img: "assets/icons/light-water.webp",
    },
    // sector 3's hidden room: Bruss in light armour, with a visor that scans
    lightScanner: {
      name: T`Gaismas skeneris`,
      power: [0, 1],
      blurb: () => T`Brūsam gaismas bruņas un skenera vizieris. Viņš izskatās nopietni. Gandrīz.`,
      color: "#7fe8ff",
      icon: "i-lightcore",
      img: "assets/icons/light-scanner.webp",
    },
    key: {
      name: T`Sarūsējusi atslēga`,
      power: [0, 0],
      blurb: () => T`Veca, sarūsējusi atslēga. Kam tā vispār der?`,
      color: "#c98a52",
      icon: "i-key",
    },
  };
  const artifactMax = (id) => ARTIFACTS[id].power.length - 1;
  /** An artifact's picture at a level: its own one per level when it has them. */
  const artifactImg = (id, lv = 1) => {
    const a = ARTIFACTS[id];
    return (a.imgs && a.imgs[Math.max(0, Math.min(a.imgs.length, lv) - 1)]) || a.img || null;
  };

  /**
   * The treasure chest at the end of a secret road is a room of its own: the
   * chest sits behind three locks in the middle of the field, and treasure
   * rocks around it spill coins when they break (like ore in a mine). The
   * locks come in waves (a new set when one is broken); break them all before
   * the moves run out. The first chest (`room.free`) is a gift: no limit, and
   * its rocks come back. The golden room keeps a clock. It can be tried again
   * and again.
   */
  const FREE_ROOM_SHOTS = 9999; // "no limit": far more than any room needs
  const CHEST_MOVES_PER_WAVE = 18;

  /**
   * Sector 5: the galactic police hold everyone in the sector until the fine
   * is paid; the merchant's three old maps lead to three chests, and the arena
   * in the middle pays for a win against its fighters.
   */
  const POLICE_SECTOR = 4;
  const POLICE_FINE = 10000;
  const OLD_CHESTS = [
    { id: `${POLICE_SECTOR}:o1c`, coins: 900, gems: 8 },
    { id: `${POLICE_SECTOR}:o2c`, coins: 1300, gems: 10 },
    { id: `${POLICE_SECTOR}:o3c`, coins: 1800, gems: 12 },
  ];
  /**
   * The arena: one shared 6×6 field, 70% full, no group ready. Five rounds,
   * a turn each per round, Brūss first. A turn lasts while the shooter blows
   * something up: only a shot that blows up nothing costs one of its `misses`;
   * the shooter's own clock (`seconds` per turn) never refills. After every
   * turn the field is topped up to 70% again (no group ready: whatever was left
   * for the other one stays; above 70%, random balls fall away), and at
   * least `prime` launchers of the new turn can blow something up (the same
   * for both). A field cleared completely: `clearBonus` points
   * and a full field at once. Specials earned in the arena wait beside the
   * shooter's clock (one at a time; another is lost while one waits) and go on
   * into the next round if unused. Nobody brings anything from the hold.
   */
  const ARENA = { size: 6, fill: 0.7, misses: 3, rounds: 3, seconds: 30, clearBonus: 500, prime: 3 };
  const ARENA_FOES = [
    // think: seconds he seems to think over a shot (he is seen thinking)
    { who: "bzz", pose: "sly", lose: "cry", win: "sly", skill: 0, pay: 600, think: 1.9 },
    { who: "lurs", pose: "sly", lose: "shock", win: "coin", skill: 1, pay: 1200, think: 1.7 },
    { who: "amurs", pose: "grin", lose: "shock", win: "laugh", skill: 2, pay: 2000, think: 1.6 },
  ];
  /**
   * The arena's owner, Rex: he comes out once each of the three has been
   * beaten three times. A head stronger than any of them, and his slot fills
   * with his own ball, the T-blast. Beaten, we are gladiators and his ship,
   * Maximus, is ours.
   */
  const ARENA_BOSS = { who: "rex", pose: "welcome", lose: "angry", win: "laugh", skill: 3, pay: 5000, think: 1.5, boss: true };
  /**
   * The gladiators: once Rex is beaten (we are the arena's champion), the
   * ones we met on the way come to his arena one by one, each strong as Rex
   * and each firing his own ball. `eager`: fires it at once (the fire ball's
   * worth is not seen in a trial shot). All of them beaten: we are gladiators.
   */
  const ARENA_GLADIATORS = [
    { who: "king", pose: "crossed", lose: "clasp", win: "point", skill: 3, pay: 6000, think: 1.5, ball: "blast", gladiator: true, fighter: { who: "bea", pose: "calm", win: "point", lose: "calm", cry: "cry" } },
    { who: "agent", pose: "stop", lose: "explain", win: "angry", skill: 3, pay: 5000, think: 1.6, ball: "laser", gladiator: true },
    { who: "parrot", pose: "badge", lose: "talk", win: "fine", skill: 3, pay: 5000, think: 1.6, ball: "nova", gladiator: true },
    { who: "kaija", pose: "scheme", lose: "cry", win: "laugh", skill: 3, pay: 5500, think: 1.5, ball: "white", gladiator: true },
    { who: "stranger", pose: "calm", lose: "scared", win: "angry", skill: 3, pay: 7000, think: 1.4, ball: "fire", eager: true, gladiator: true },
  ];
  /** A won fight pays in full the first time, a quarter after that. */
  const ARENA_REPEAT = 0.25;
  function arenaLevel(sector) {
    const size = ARENA.size;
    return {
      id: `${sector}:ar`,
      mode: "timed",
      arena: true,
      fill: ARENA.fill,
      chapter: sector + 1,
      sector,
      boss: null,
      size,
      colors: 3, // three colours: more blasts, longer streaks
      balls: 0,
      waves: 1,
      armored: 0,
      ripen: null,
      timeMax: 999,
      drain: 0,
      refill: false,
      // the same specials for both: rainbows, Novas (two cores), lasers (5 or 4 in a row)
      nova: true,
      coreNova: true,
      laser: true,
      fire: false,
      seed: 8800 + Math.floor(Math.random() * 100000),
    };
  }

  function chestRoom(id, attempt = 0) {
    const p = parseStop(id);
    const sector = p.sector;
    const size = Math.min(MAX_SIZE, 7 + sector);
    const seeds = CHEST_SEEDS[id] || [candidateSeed(id, attempt)];
    const e = extrasFor(sector);
    const heist = p.of === "heist" ? HEIST_ROOMS[Math.min(HEIST_ROOMS.length, Math.max(1, p.j)) - 1] : null;
    const room = heist || (p.of === "portal" || p.of === "pieces" || p.of === "stars" ? GOLD_ROOM : p.of === "jail" ? JAIL_ROOM : ((p.of === "chase" ? e.chase : e.secret) || {}).room || {});
    const locks = room.locks || 3;
    // a treasure chest (not the golden room): moves, not a clock, and its locks
    // come in waves, 2 in sector 1 and one more every sector (up to 6)
    // (the golden room and the warehouse's alarm: a clock, all the locks at once)
    const gold = p.of === "portal" || p.of === "pieces" || p.of === "stars" || Boolean(heist && heist.alarm);
    // (the jail's bars: two waves of locks; the warehouse: as its room says)
    const lockWaves = heist ? heist.waves : gold ? 1 : p.of === "jail" ? 2 : Math.min(6, 2 + sector);
    return {
      id,
      mode: gold ? "timed" : "puzzle",
      shots: room.free ? FREE_ROOM_SHOTS : gold ? null : (heist ? heist.moves : CHEST_MOVES_PER_WAVE) * lockWaves + 9,
      waveMoves: room.free || gold ? 0 : WAVE_MOVES,
      free: Boolean(room.free),
      lockWaves,
      // the first chest is a gift: its dug rocks come back
      oreRefill: Boolean(room.free),
      chest: true,
      chapter: sector + 1,
      sector,
      boss: null,
      size,
      colors: Math.min(colorsFor(sector), 3 + sector),
      balls: Math.round(size * size * 0.26),
      waves: 1,
      armored: 0,
      timeMax: room.timeMax || 50,
      drain: room.drain || 1,
      refill: false,
      locks,
      // the golden room: its three locks stand in a triangle round the light ship's prize
      lockShape: p.of === "portal" ? "triangle" : null,
      // a poor room: a couple of empty-ish stones, nothing worth the flight
      mining: room.poor
        ? { ore: 2, rich: 0, coin: 2, gemChance: 0, specialChance: 0, kinds: [] }
        : { ore: 6 + sector, rich: room.rich || 0.3, coin: (room.coin || 8) + sector * 3, gemChance: 0.2, specialChance: 0, kinds: [] },
      seed: seeds[attempt % seeds.length],
    };
  }

  /**
   * The light ship's secret (no hints anywhere in the game): in a finished
   * sector, flying the light ship, a faint path links some of its levels in
   * a fixed, scrambled order. Play them again in that order; when the last
   * one is won, a golden portal opens in the sector: a golden treasure room.
   */
  const LIGHT_SHIP = "light";
  const GOLD_ROOM = { timeMax: 50, drain: 1, locks: 3, coin: 30, rich: 0.5 };

  /**
   * The light path of sector s: level ids in the order they must be played.
   * It starts at the boss and runs back down the sector, towards its start,
   * through four other levels picked the same way for every player.
   */
  function lightPath(s) {
    const layout = sectorLayout(s);
    const plan = planFor(s);
    // how far up the map a level sits (both branches of a fork share their rows)
    const row = new Map();
    layout.road.forEach((id, i) => row.set(id, i));
    // the crack sector: its own road, one row per level
    if (layout.script) crackOrder(s, layout).filter((id) => parseStop(id).kind === "path").forEach((id, i) => row.set(id, layout.road.length + i));
    layout.forks.forEach((f, k) => f.L.forEach((id, j) => {
      row.set(id, plan.road + k * (plan.branch + 1) + j);
      row.set(f.R[j], plan.road + k * (plan.branch + 1) + j);
    }));
    const pool = [...row.keys()];
    let h = (Math.imul(s + 1, 0x9e3779b9) ^ 0x5bd1e995) >>> 0;
    const rnd = () => {
      h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
      return h / 4294967296;
    };
    const picks = [];
    while (picks.length < 4) {
      const id = pool[Math.floor(rnd() * pool.length)];
      if (!picks.includes(id) && !picks.some((x) => row.get(x) === row.get(id))) picks.push(id);
    }
    picks.sort((a, b) => row.get(b) - row.get(a));
    return [layout.boss, ...picks];
  }

  /** What the golden room holds. */
  function portalReward(s) {
    return { coins: 300 + s * 150, gems: 6 + s * 3 };
  }

  /** The extras of sector s for the routes chosen so far. */
  function extrasFor(s, routes = {}) {
    const e = EXTRAS[s];
    if (!e) return { shop: null, secret: null, chase: null };
    let shop = null;
    if (e.shop) {
      const first = routes[`${s}:f1`];
      shop = {
        id: `${s}:shop`,
        // on a road planet, or on the branch played second (known once the first fork is decided)
        anchor: e.shop.beyond ? `${s}:${e.shop.beyond}` : e.shop.at ? `${s}:${e.shop.at}` : first ? `${s}:f1${other(first)}${e.shop.branchJ}` : null,
        items: e.shop.items.map((it) => ({ ...it })),
      };
    }
    const chase = e.chase && {
      id: `${s}:c`,
      fork: e.chase.fork,
      trap: `${s}:t${e.chase.fork}`,
      levels: Array.from({ length: e.chase.levels }, (_, j) => `${s}:c${j + 1}`),
      catch: `${s}:cc`,
      chest: `${s}:yc`,
      map: e.chase.map
        ? {
            id: `${s}:y`,
            from: `${s}:${e.chase.map.from}`,
            levels: Array.from({ length: e.chase.map.levels }, (_, j) => `${s}:y${j + 1}`),
            chest: `${s}:yc`,
          }
        : null,
      runner: { ...e.chase.runner },
      reward: { ...e.chase.chest },
      room: { ...(e.chase.room || {}) },
    };
    const secret = e.secret && {
      id: `${s}:x`,
      from: `${s}:${e.secret.from}`,
      levels: Array.from({ length: e.secret.levels }, (_, j) => `${s}:x${j + 1}`),
      chest: `${s}:xc`,
      reward: { ...e.secret.chest },
      room: { ...(e.secret.room || {}) },
    };
    return { shop, secret, chase };
  }

  /** A road to a treasure chest: the merchant's map ("secret") or Kais's map ("chase"). */
  function secretRoad(s, of, routes = {}) {
    const e = extrasFor(s, routes);
    return of === "chase" ? e.chase && e.chase.map : e.secret;
  }

  function parseStop(id) {
    const [sText, rest] = String(id).split(":");
    const sector = Number(sText);
    if (rest === "boss") return { sector, kind: "boss" };
    // sector 4: the false merchant's road and room
    let lm = /^v(\d)$/.exec(rest);
    if (lm) return { sector, kind: "fakeRoad", j: Number(lm[1]) };
    if (rest === "vf") return { sector, kind: "fakeShop" };
    // the crack sector: its three black rooms and the levels of its own road
    if (rest === "cb" || rest === "cm" || rest === "cx") return { sector, kind: "crackBoss", room: rest };
    lm = /^([eukn])(\d)$/.exec(rest);
    if (lm) return { sector, kind: "path", part: lm[1], j: Number(lm[2]) };
    if (rest === "kb") return { sector, kind: "kingBase" };
    // sector 7: the white road and the room of the second light ship
    lm = /^w(\d)$/.exec(rest);
    if (lm) return { sector, kind: "whiteRoad", j: Number(lm[1]) };
    if (rest === "ws") return { sector, kind: "starsRoom" };
    // sector 9: the five skull rooms round the skull gate, and the gate itself (the rusty key's door)
    lm = /^sk(\d)$/.exec(rest);
    if (lm) return { sector, kind: "skullRoom", k: Number(lm[1]) };
    if (rest === "sg") return { sector, kind: "skullGate" };
    lm = /^mo(\d?)$/.exec(rest);
    if (lm) return { sector, kind: "monster", m: Number(lm[1] || 1) };
    // the last sector: the five tentacles of the thing in the black hole, one hero comes to each
    lm = /^ht(\d)$/.exec(rest);
    if (lm) return { sector, kind: "heroTentacle", k: Number(lm[1]) };
    lm = /^mt(\d)$/.exec(rest);
    if (lm) return { sector, kind: "tentacle", k: Number(lm[1]), m: 1 };
    lm = /^m(\d)t(\d)$/.exec(rest);
    if (lm) return { sector, kind: "tentacle", k: Number(lm[2]), m: Number(lm[1]) };
    // sector 7's black portal: three diamond rooms, the anomaly at its heart, the merchant's fight
    lm = /^dg(\d)$/.exec(rest);
    if (lm) return { sector, kind: "diamondRoom", k: Number(lm[1]) };
    if (rest === "dc") return { sector, kind: "anomalyCore" };
    if (rest === "mf") return { sector, kind: "merchantFight" };
    let m = /^r(\d+)$/.exec(rest);
    if (m) return { sector, kind: "road", i: Number(m[1]) };
    m = /^t(\d+)$/.exec(rest);
    if (m) return { sector, kind: "trap", k: Number(m[1]), fork: `${sector}:f${m[1]}` };
    if (rest === "q") return { sector, kind: "questAsk" };
    if (/^m-/.test(rest)) return { sector, kind: "mine", spot: rest.slice(2) };
    if (rest === "qa") return { sector, kind: "ambush" };
    if (rest === "shop") return { sector, kind: "shop" };
    m = /^h(\d+)$/.exec(rest);
    if (m) return { sector, kind: "hideout", j: Number(m[1]), pirate: `${sector}:p1` };
    // pirates besieging the sector's mine
    if (rest === "ps") return { sector, kind: "pirateSiege", pirate: `${sector}:ps` };
    // pirates holding the place where a trap stood (heldTrap)
    m = /^pt(\d+)$/.exec(rest);
    if (m) return { sector, kind: "pirateHeld", pirate: `${sector}:pt${m[1]}`, trap: `${sector}:t${m[1]}`, k: Number(m[1]) };
    // Kais jumps us at his chest: a fight we can win (or be robbed)
    if (rest === "kr") return { sector, kind: "kaiRaid", pirate: `${sector}:kr` };
    // we turn pirate: the raid on the stranger's ship parked at the bar
    if (rest === "lr") return { sector, kind: "lavaRaid", pirate: `${sector}:lr` };
    m = /^p(\d+)(b?)$/.exec(rest);
    if (m) return { sector, kind: m[2] ? "pirateBase" : "pirate", n: Number(m[1]), pirate: `${sector}:p${m[1]}` };
    if (rest === "xc") return { sector, kind: "chest", of: "secret" };
    // sector 5: the merchant's three old maps, each a chest
    lm = /^o(\d)c$/.exec(rest);
    if (lm) return { sector, kind: "chest", of: "old", n: Number(lm[1]) };
    if (rest === "ar") return { sector, kind: "arena" };
    // sector 5: the pirates' jail with Kais in it, the crystal cave and its levels
    if (rest === "jc") return { sector, kind: "chest", of: "jail" };
    // the great secret chest: three map pieces from the secret chests put together
    m = /^gc(\d)$/.exec(rest);
    if (m) return { sector, kind: "chest", of: "pieces", n: Number(m[1]) };
    // sector 5: Rex's secret bypass round the police
    m = /^by(\d)$/.exec(rest);
    if (m) return { sector, kind: "bypass", j: Number(m[1]) };
    // sector 5: Āmurs's job, the warehouse's three rooms of guards
    m = /^wh(\d)$/.exec(rest);
    if (m) return { sector, kind: "chest", of: "heist", j: Number(m[1]) };
    if (rest === "cv") return { sector, kind: "cave" };
    m = /^d(\d)$/.exec(rest);
    if (m) return { sector, kind: "caveLevel", j: Number(m[1]) };
    if (rest === "yc") return { sector, kind: "chest", of: "chase" };
    if (rest === "cc") return { sector, kind: "catch" };
    if (rest === "wk") return { sector, kind: "wreck" };
    // the hidden room behind a trap, as a chest room (nothing of the light left in it)
    m = /^wc(\d+)$/.exec(rest);
    if (m) return { sector, kind: "chest", of: "wreck", k: Number(m[1]) };
    // the star chest: five star map pieces put together
    m = /^gw(\d+)$/.exec(rest);
    if (m) return { sector, kind: "chest", of: "stars", n: Number(m[1]) };
    m = /^wk(\d+)$/.exec(rest);
    if (m) return { sector, kind: "wreck", k: Number(m[1]) };
    if (rest === "gp") return { sector, kind: "chest", of: "portal" };
    if (rest === "an") return { sector, kind: "anomaly" };
    m = /^g(\d+)$/.exec(rest);
    if (m) return { sector, kind: "light", j: Number(m[1]) };
    m = /^c(\d+)$/.exec(rest);
    if (m) return { sector, kind: "chase", j: Number(m[1]) };
    m = /^x(\d+)$/.exec(rest);
    if (m) return { sector, kind: "secret", of: "secret", j: Number(m[1]) };
    m = /^y(\d+)$/.exec(rest);
    if (m) return { sector, kind: "secret", of: "chase", j: Number(m[1]) };
    m = /^q(\d+)$/.exec(rest);
    if (m) return { sector, kind: "quest", j: Number(m[1]) };
    m = /^f(\d+)([LR])(\d+)$/.exec(rest);
    if (m) return { sector, kind: "branch", k: Number(m[1]), side: m[2], j: Number(m[3]), fork: `${sector}:f${m[1]}` };
    return null;
  }

  /** How deep into its sector a level is: 0 … 8 (9 = the boss). */
  function stepOf(id) {
    const p = parseStop(id);
    if (p.kind === "boss") return 9;
    if (p.kind === "ambush") return 6;
    if (p.kind === "trap" || p.kind === "questAsk") return 4;
    if (p.kind === "mine" || p.kind === "shop" || p.kind === "chest" || p.kind === "wreck" || p.kind === "anomaly" || p.kind === "light") return 2;
    if (p.kind === "hideout") return Math.min(8, 4 + Math.ceil(p.j / 2));
    if (p.kind === "pirateSiege" || p.kind === "lavaRaid" || p.kind === "kaiRaid") return 4;
    if (p.kind === "fakeRoad") return Math.min(8, 5 + p.j);
    if (p.kind === "fakeShop" || p.kind === "crackBoss") return 8;
    if (p.kind === "bypass") return Math.min(8, 5 + p.j);
    // the crack sector's own road: deeper the further along it
    if (p.kind === "path") return Math.min(8, { e: 3, u: 6, k: 6, n: 6 }[p.part] + p.j);
    if (["kingBase", "monster", "tentacle", "heroTentacle", "diamondRoom", "anomalyCore", "merchantFight", "skullRoom", "skullGate"].includes(p.kind)) return 8;
    if (p.kind === "whiteRoad" || p.kind === "starsRoom") return 3;
    if (p.kind === "pirate" || p.kind === "pirateBase") {
      const cfg = pirateCfg(p.pirate);
      const at = cfg.fork ? stepOf(`${p.sector}:f${cfg.fork}L1`) : cfg.at ? stepOf(`${p.sector}:${cfg.at}`) : 4;
      return Math.min(8, at + (p.kind === "pirateBase" ? 1 : 0));
    }
    if (p.kind === "chase" || p.kind === "catch") {
      // from the fork it leaves, a little deeper with every level
      const fork = extrasFor(p.sector).chase.fork;
      return Math.min(8, stepOf(`${p.sector}:f${fork}L1`) + (p.kind === "catch" ? 3 : p.j - 1));
    }
    if (p.kind === "secret") {
      // as deep as the road planet it leaves, plus one per level along it
      const from = parseStop(secretRoad(p.sector, p.of).from);
      return Math.min(8, stepOf(`${p.sector}:r${from.i}`) + p.j);
    }
    const plan = planFor(p.sector);
    const span = plan.road + plan.forks * plan.branch; // the main road's length before the boss
    const depth =
      p.kind === "road"
        ? p.i - 1
        : p.kind === "quest"
          ? plan.quest.afterRoad + (p.j - 1)
          : plan.road + (p.k - 1) * plan.branch + (p.j - 1);
    return Math.round((depth * 8) / Math.max(1, span - 1));
  }

  /** Global level number (1, 2, …) of a stop on the route taken so far; null if not on it yet. */
  function levelNumber(id, routes) {
    const p = parseStop(id);
    // traps, the pirates' base and the extras off the route carry no number
    if (!p || ["whiteRoad", "starsRoom", "trap", "ambush", "shop", "secret", "chest", "mine", "pirate", "pirateBase", "pirateHeld", "caveLevel", "cave", "hideout", "chase", "catch", "wreck", "fakeShop", "crackBoss", "kingBase", "monster", "tentacle", "heroTentacle", "diamondRoom", "anomalyCore", "merchantFight", "skullRoom", "skullGate"].includes(p.kind)) return null;
    const isLevel = (x) => !/:(t\d+|qa|p\d+b?|lp\d|vf|kb|mo|cb|cm|cx|ws)$/.test(x);
    // (counted as if every detour came first: the numbers stay put whatever the choice)
    const canon = canonRoutes(routes);
    const at = playOrder(p.sector, canon).stops.filter(isLevel).indexOf(id);
    if (at < 0) return null;
    let n = 0;
    for (let s = 0; s < p.sector; s++) {
      // sectors behind count as played (with the side quest if it was taken)
      const order = playOrder(s, canon);
      n += order.pending ? levelsIn(s) : order.stops.filter(isLevel).length;
    }
    return n + at + 1;
  }

  // ---------- difficulty ----------

  /**
   * The boss closing each sector; each one is harder than the last.
   * every = shots between its actions; max = hole size that loses the level;
   * hp = tower hit points. Past the table the last boss returns, bigger.
   */
  const BOSSES = [
    { kind: "devourer", name: T`Rījējs`, every: 3, max: 10 },
    // the mason works on the clock (a stone every 5 seconds) and builds round
    // himself; four of his stones in a square: another mason gets out there
    { kind: "builder", name: T`Mūrnieks`, every: 3, everySec: 5, hp: 10 },
    { kind: "twin", name: T`Dvīņi`, every: 3, max: 14 },
    { kind: "devourer", name: T`Rījējs II`, every: 4, max: 16 },
    { kind: "builder", name: T`Mūrnieks II`, every: 3, everySec: 5, hp: 12 },
    { kind: "twin", name: T`Dvīņi II`, every: 3, max: 16 },
    { kind: "devourer", name: T`Rījējs III`, every: 4, max: 18 },
    { kind: "builder", name: T`Mūrnieks III`, every: 3, everySec: 5, hp: 14 },
    { kind: "twin", name: T`Dvīņi III`, every: 3, max: 18 },
    // the end of the voyage: the black hole itself, fought together with him
    { kind: "devourer", name: T`Melnais caurums`, every: 3, max: 22 },
  ];

  function bossFor(sector) {
    if (sector < BOSSES.length) return { ...BOSSES[sector] };
    const last = BOSSES[BOSSES.length - 1];
    return { ...last, max: last.max + (sector - BOSSES.length + 1) * 2 };
  }

  /**
   * How fast the bar drains (× real time). Each sector starts gentle and
   * tightens towards its boss; sectors with more colours rise more slowly,
   * because every shot there takes longer to think about.
   */
  const DRAIN = [
    { base: 1.2, step: 0.1 },
    { base: 1.2, step: 0.06 },
    { base: 1.2, step: 0.05 },
    { base: 1.1, step: 0.04 },
  ];
  function drainFor(sector, step) {
    const d = DRAIN[Math.min(sector, DRAIN.length - 1)];
    const deep = 0; // further on, the roads' own hazards make it harder, not the clock
    return Math.min(2.2, d.base + d.step * step + deep);
  }

  /** In a room of moves (a chest), every new wave of locks brings WAVE_MOVES more. */
  const WAVE_MOVES = 5;

  /** Shape of a level stop (everything except the seed). */
  function levelShape(id) {
    const p = parseStop(id);
    // the false merchant's room, the king's base and the monster have shapes of their own
    if (p.kind === "fakeShop") return fakeShopLevel(id);
    if (p.kind === "crackBoss") return crackLevel(id);
    if (p.kind === "caveLevel") return caveLevel(id);
    if (p.kind === "kingBase") return kingBaseLevel(id);
    if (p.kind === "monster") return monsterLevel(id);
    if (p.kind === "tentacle") return tentacleLevel(id);
    if (p.kind === "heroTentacle") return heroTentacleLevel(id);
    if (p.kind === "boss" && p.sector === FINALE_SECTOR) return finaleLevel(id);
    if (p.kind === "skullRoom" || p.kind === "skullGate") return skullLevel(id);
    if (p.kind === "diamondRoom" || p.kind === "anomalyCore" || p.kind === "merchantFight") return portalLevel(id);
    const sector = p.sector;
    const step = stepOf(id);
    const size = Math.min(MAX_SIZE, 6 + sector);
    const colors = colorsFor(sector);
    const boss = p.kind === "boss" ? bossFor(sector) : null;
    const side = p.kind === "branch" ? p.side : null;
    const c = Math.min(sector, 3);
    const own = side ? SECTOR_BRANCHES[sector] && SECTOR_BRANCHES[sector][side] : null;
    const first = id === "0:r1";
    const deep = deepField(sector, step, Boolean(boss), size);
    // every planet of the road is on the clock: moves are counted only in the
    // treasure chests, the mines and the anomalies (they have rooms of their own)
    return {
      id,
      mode: "timed",
      shots: null,
      waveMoves: 0,
      chapter: sector + 1,
      sector,
      step,
      boss,
      size,
      colors,
      branch: side,
      branchName: side ? branchFor(sector, side).name : null,
      // boss levels have no cores: the balls are material to fight with
      balls: boss ? Math.round(size * size * 0.22) : Math.round(size * size * (0.07 + 0.002 * step)),
      // waves of cores: 1 on the very first level, 2 early in a sector, 3 later;
      // sector 3: 1 wave, then 2 (its field is dug in); from sector 4 the difficulty
      // comes from the waves (action), not from a harder field: 2, then 3
      waves: boss || first ? 1 : sector >= 3 ? (step <= 3 ? 2 : 3) : sector === 2 ? (step <= 4 ? 1 : 2) : step <= 3 ? 2 : 3,
      // the crumbling road: left-over balls turn into cores after `ripen` shots
      ripen: own ? own.ripen || null : side === "L" ? BRANCHES.L.ripen[c] : null,
      // the asteroid belt
      asteroids: own ? own.asteroids || 0 : side === "R" ? BRANCHES.R.asteroids[c] : 0,
      // sector 5 on: the hazards of the sector's own roads
      mines: own ? own.mines || 0 : 0,
      mineDrift: own ? own.mineDrift || 0 : 0,
      bomb: own ? own.bomb || null : null,
      // armoured cores (two hits) arrive in sector 4: one per wave (more on the armoured roads)
      armored: boss || sector < 3 ? 0 : 1 + (own ? own.armoredPlus || 0 : 0),
      timeMax: boss ? 60 + 10 * Math.min(sector, 3) : 60,
      // boss fights are longer, so their bar drains at the sector's base pace
      // he is getting away: the chase drains a little faster
      drain: boss ? 1 + 0.05 * Math.min(sector, 4) : drainFor(sector, step) * (p.kind === "chase" ? CHASE_DRAIN : 1),
      // sector 2: a clear gives back a little less time
      gain: sector === 1 && !boss ? 0.9 : 1,
      ...deep,
      // the crack sector's great crack: black anomalies in the field swallow stray balls
      // the crack sector's great crack: two cells of black putty that spread every move, and
      // every new wave of cores brings more of it (one, then two on the deeper levels)
      // (once it is gone it stays gone: the next waves bring only cores);
      // and 66, the last planet under the crack, has one cell of it
      goo: p.kind === "path" && p.part === "k" ? { start: 2, max: Math.round(size * size * CRACK_GOO_MAX) } : p.kind === "path" && p.part === "e" && p.j === 4 ? { start: 1, max: Math.round(size * size * CRACK_GOO_MAX) } : puttyFor(sector, step, boss, size),
      // from sector 7 on (the light ship makes cores too easy): a room is not done while any black putty is left in it
      gooMustDie: sector >= PUTTY_MUST_DIE_FROM,
      // the ice sector: a third of the cores frozen in two layers of ice (blasts beside them chip it)
      ice: sector === ICE_SECTOR && !boss ? ICE : null,
    };
  }

  /**
   * From sector 3 the field itself gets harder (the clock does not):
   *   fillers      ordinary balls around the cores (a share of the field):
   *                the cores are dug in, every shot stops sooner
   *   coreInset    from sector 5 the cores keep off the outer ring
   *   metal        every third level: metal walls that never break
   * (Closed launchers are out for now: a field you cannot reach from every
   * side was too hard. Boss fights keep their own rules.) From sector 4 the
   * fillers grow slowly: the waves make it harder instead.
   */
  const FILL = [0, 0, 0.1, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.14];
  function deepField(sector, step, boss, size) {
    if (boss || sector < 1) return {};
    // sector 2 eases in: a few ordinary balls among the cores, a little more each level
    if (sector === 1) return step > 1 ? { fillers: Math.round(size * size * Math.min(0.1, 0.012 * step)) } : {};
    const out = { fillers: Math.round(size * size * FILL[Math.min(sector, FILL.length - 1)]) };
    if (sector >= 4) out.coreInset = 1;
    if (step % 3 === 1) out.metal = 3 + Math.floor(sector / 3);
    return out;
  }
  const CHASE_DRAIN = 1.1;

  /**
   * After the crack sector the black putty is everywhere: a little on every
   * planet (more the deeper the sector and the level), and beside every boss
   * a corner of it, creeping while we fight (the bosses were too easy).
   */
  /** From this sector on the black putty must be wiped out too, in every room, before it counts as won. */
  const PUTTY_MUST_DIE_FROM = 6;
  function puttyFor(sector, step, boss, size) {
    if (sector <= CRACK_SECTOR) return null;
    const deeper = sector - CRACK_SECTOR - 1; // 0 in the first sector after the crack
    const max = Math.round(size * size * 0.35);
    if (boss) return boss.kind === "goo" ? null : { start: "corner", every: 4, max: Math.round(size * size * 0.4) };
    return { start: Math.min(2, 1 + Math.floor(deeper / 3) + (step >= 6 ? 1 : 0)), every: Math.max(3, 5 - Math.floor(deeper / 2)), max };
  }

  /**
   * The catch at the end of the chase: the stranger's ship is the only core
   * on the field. It hops to another cell (in another colour) every
   * `runner.every` shots; hit it `runner.hits` times before the moves run out.
   */
  function catchLevel(id, attempt = 0) {
    const p = parseStop(id);
    const sector = p.sector;
    const size = Math.min(MAX_SIZE, 7 + sector);
    const r = extrasFor(sector).chase.runner;
    const seeds = CATCH_SEEDS[id] || [candidateSeed(id, attempt)];
    return {
      id,
      mode: "puzzle",
      catch: true,
      chapter: sector + 1,
      sector,
      boss: null,
      size,
      colors: colorsFor(sector),
      balls: Math.round(size * size * 0.3),
      waves: 1,
      armored: 0,
      shots: r.shots,
      runner: { hits: r.hits, every: r.every },
      seed: seeds[attempt % seeds.length],
    };
  }

  /**
   * Seeds picked by tools/pick-timed.js: among candidate fields, the one where
   * the bot (2.5 s per shot) wins with a safety margin closest to that stop's
   * target, so difficulty rises smoothly and every level is proven winnable.
   * Sectors past the table reuse the last tuned sector's seeds.
   */
  const SEEDS = {
    "0:boss": 499958, "0:f1L1": 387957, "0:f1L2": 55100, "0:f1L3": 937448, "0:f1L4": 499862, "0:f1R1": 514623, "0:f1R2": 292242, "0:f1R3": 69861, "0:f1R4": 593824, "0:r1": 837954, "0:r2": 60335, "0:r3": 282716, "0:r4": 505097, "0:r5": 832207, "0:x1": 741740, "0:x2": 74597, "0:x3": 296978,
    "1:r1": 603139, "1:r2": 380758, "1:r3": 263106, "1:r4": 968700, "1:r5": 746319, "1:r6": 838125, "1:boss": 174827, "1:f1L1": 951696, "1:f1L2": 284553, "1:f1L3": 506934, "1:f1R1": 958389, "1:f1R2": 1076041, "1:f1R3": 193693, "1:f2L1": 428786, "1:f2L2": 1095929, "1:f2L3": 768819, "1:f2R1": 182196, "1:f2R2": 855086, "1:f2R3": 737434, "1:q1": 54264, "1:q2": 387121, "1:q3": 609502, "1:q4": 1047088, "1:x1": 623254, "1:x2": 185668, "1:x3": 963287,
    "2:boss": 908205, "2:f1L1": 1363861, "2:f1L2": 2084041, "2:f1L3": 5946091, "2:f1R1": 713550, "2:f1R2": 590151, "2:f1R3": 8955548, "2:f2L1": 9683728, "2:f2L2": 2575079, "2:f2L3": 1483273, "2:f2R1": 2869650, "2:f2R2": 769005, "2:f2R3": 1619760, "2:f3L1": 9319304, "2:f3L2": 5635119, "2:f3L3": 1956681, "2:f3R1": 4519926, "2:f3R2": 4716461, "2:f3R3": 6541370, "2:c1": 996480, "2:c2": 1035249, "2:c3": 2802719, "2:r1": 1380008, "2:r2": 293949, "2:r3": 935246,
    "3:boss": 1357334, "3:f1L1": 1397388, "3:f1L2": 2981246, "3:f1L3": 1946879, "3:f1R1": 655770, "3:f1R2": 1826459, "3:f1R3": 3771794, "3:f2L1": 1484015, "3:f2L2": 1366363, "3:f2L3": 3343291, "3:f2R1": 1708021, "3:f2R2": 851519, "3:f2R3": 1885886, "3:f3L1": 1256589, "3:f3L2": 2427278, "3:f3L3": 1497640, "3:f3R1": 903435, "3:f3R2": 6466995, "3:f3R3": 1976571, "3:r1": 316824, "3:r2": 1717070, "3:r3": 2856166,
    "3:x1": 296709, "3:x2": 1597973, "3:x3": 1899237,
    "4:boss": 1137611, "4:f1L1": 3329977, "4:f1L2": 693082, "4:f1L3": 994346, "4:f1R1": 3281245, "4:f1R2": 1487929, "4:f1R3": 218258, "4:f2L1": 2208901, "4:f2L2": 8406582, "4:f2L3": 1716849, "4:f2R1": 3278128, "4:f2R2": 19524046, "4:f2R3": 18489679, "4:f3L1": 1433204, "4:f3L2": 13254658, "4:f3L3": 1931003, "4:f3R1": 2843413, "4:f3R2": 17800990, "4:f3R3": 11504327, "4:r1": 392089, "4:r2": 2813779, "4:r3": 3036160, "4:x1": 5275577, "4:x2": 733461, "4:x3": 2631506,
    "5:boss": 1668708, "5:f1L1": 2270361, "5:f1L2": 927554, "5:f1L3": 1778309, "5:f1R1": 974646, "5:f1R2": 882840, "5:f1R3": 1628866, "5:f2L1": 3073225, "5:f2L2": 2740368, "5:f2L3": 842323, "5:f2R1": 884266, "5:f2R2": 1185530, "5:f2R3": 439504, "5:f3L1": 1659091, "5:f3L2": 3242949, "5:f3L3": 161292, "5:f3R1": 12542392, "5:f3R2": 1507078, "5:f3R3": 1101085, "5:r1": 589612, "5:r2": 948315, "5:r3": 1982682, "5:x1": 4111623, "5:x2": 1684186, "5:x3": 2299637,
    "6:boss": 783944, "6:f1L1": 9677062, "6:f1L2": 1914193, "6:f1L3": 12478899, "6:f1R1": 9460719, "6:f1R2": 4205599, "6:f1R3": 3831199, "6:f2L1": 943383, "6:f2L2": 2422512, "6:f2L3": 16259663, "6:f2R1": 20727019, "6:f2R2": 1208656, "6:f2R3": 1431037, "6:f3L1": 3659762, "6:f3L2": 1289764, "6:f3L3": 10702451, "6:f3R1": 4053133, "6:f3R2": 3097649, "6:f3R3": 9787382, "6:r1": 284528, "6:r2": 1664675, "6:r3": 2934346, "6:x1": 3218066, "6:x2": 1241138, "6:x3": 6804698,
    "7:boss": 2587526, "7:f1L1": 2623087, "7:f1L2": 227243, "7:f1L3": 1811101, "7:f1R1": 2588194, "7:f1R2": 931200, "7:f1R3": 944123, "7:f2L1": 2660739, "7:f2L2": 1705255, "7:f2L3": 2006519, "7:f2R1": 2036806, "7:f2R2": 1494491, "7:f2R3": 3366690, "7:f3L1": 1541917, "7:f3L2": 3969354, "7:f3L3": 14978822, "7:f3R1": 1845337, "7:f3R2": 3743382, "7:f3R3": 6793446, "7:r1": 967640, "7:r2": 4148279, "7:r3": 1726589, "7:x1": 1796957, "7:x2": 1365118, "7:x3": 3504214,
    "8:boss": 860962, "8:f1L1": 2664664, "8:f1L2": 1493975, "8:f1L3": 538491, "8:f1R1": 10341459, "8:f1R2": 484010, "8:f1R3": 1308919, "8:f2L1": 826097, "8:f2L2": 1054225, "8:f2L3": 2952270, "8:f2R1": 598776, "8:f2R2": 1135344, "8:f2R3": 4080679, "8:f3L1": 1726064, "8:f3L2": 2865160, "8:f3L3": 3585340, "8:f3R1": 2869568, "8:f3R2": 8925180, "8:f3R3": 12158856, "8:r1": 143226, "8:r2": 1203439, "8:r3": 3834587, "8:x1": 5483279, "8:x2": 1836434, "8:x3": 2687189,
    "9:boss": 700919, "9:f1L1": 2479468, "9:f1L2": 2183951, "9:f1L3": 2511061, "9:f1R1": 5852733, "9:f1R2": 733935, "9:f1R3": 2841438, "9:f2L1": 2129958, "9:f2L2": 3577494, "9:f2L3": 8696292, "9:f2R1": 6584573, "9:f2R2": 706826, "9:f2R3": 6035082, "9:f3L1": 20347792, "9:f3L2": 1614224, "9:f3L3": 1627147, "9:f3R1": 2718427, "9:f3R2": 1375620, "9:f3R3": 3378394, "9:r1": 1814560, "9:r2": 2534740, "9:r3": 531966, "9:x1": 3812926, "9:x2": 652386, "9:x3": 4676604,
    "2:x1": 1034243, "2:x2": 151895, "2:x3": 2783043, "2:y1": 1195588, "2:y2": 449562, "2:y3": 227181,
  };
  const TUNED_SECTORS = 10;

  /** Treasure chest rooms: proven-winnable fields, one per attempt (tools/pick-pirates.js). */
  const CHEST_SEEDS = {
    "2:yc": [14796037, 14900766, 15319682], "0:xc": [971266, 1285453, 1494911],
    "1:xc": [277536, 1115368, 1953200], "0:gp": [528341, 947257, 1051986],
    "1:gp": [889702, 3403198, 4764675], "2:gp": [736926, 1155842, 5659189],
    "3:gp": [3218092, 6883607, 11701141], "3:xc": [4203337, 4831711, 7345207],
    "4:xc": [211214, 734859, 1153775], "5:xc": [612448, 1031364, 1869196],
    "6:xc": [56128, 475044, 1208147], "7:xc": [4539979, 5273082, 6529830],
    "8:xc": [998315, 2988166, 3407082], "9:xc": [2256312, 5293453, 9796800],
    "4:gp": [2190670, 5227811, 5541998], "5:gp": [6495522, 11417785, 14140739],
    "6:gp": [7294674, 10960189, 14939891], "7:gp": [1623678, 1833136, 13458055],
    "8:gp": [1650204, 7305570, 8667047], "9:gp": [3459080, 4715828, 5344202],
    "2:xc": [5296601, 8333742, 9066845],
  };
  /** The catch at the end of a chase: proven-catchable fields, one per attempt (tools/pick-pirates.js). */
  const CATCH_SEEDS = {"2:cc": [349723, 454452, 559181]};

  /** Pirate fights: several proven-winnable fields per stop, one per attempt (tools/pick-pirates.js). */
  const PIRATE_SEEDS = {
    "1:p1": [1634525, 1948712, 2472357], "1:p1b": [490080, 908996, 1642099],
    "1:p2": [987481, 1825313, 2034771], "1:p2b": [2612686, 8477510, 10781548],
    "2:h1": [57306, 162035, 266764, 790409, 1209325], "2:h2": [1012790, 1222248, 1431706, 1536435, 2374267],
    "2:h3": [606797, 1549358, 4167583, 6052705, 6681079], "2:h4": [1248094, 2190655, 2295384, 3237945, 3866319],
    "2:h5": [3669784, 3983971, 8801505, 12257562], "2:p1b": [647024, 751753, 961211],
    "1:p3": [3488054, 4221157, 4325886],
  };

  function seedFor(id) {
    if (SEEDS[id] !== undefined) return SEEDS[id];
    const p = parseStop(id);
    if (p.sector >= TUNED_SECTORS) {
      const back = `${TUNED_SECTORS - 1}:${String(id).split(":")[1]}`;
      if (SEEDS[back] !== undefined) return SEEDS[back];
    }
    return candidateSeed(id, 0);
  }

  /** The k-th candidate seed for a stop (the picker tries several). */
  function candidateSeed(id, k) {
    let h = 2166136261;
    for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return (h % 1000000) + k * 104729;
  }

  function levelDef(id) {
    // (the white road and the light girl's room: bright light levels)
    const k = parseStop(id)?.kind;
    if (k === "whiteRoad" || k === "starsRoom") return lightLevel(id);
    return { ...levelShape(id), seed: seedFor(id) };
  }

  // ---------- the villain's trap ----------

  /**
   * The trap at the end of every detour: one minute that does not refill,
   * endless waves of cores, and a twist per sector. Points from every round
   * add up until `goal` breaks the lock; later traps in a sector need a
   * little more.
   */
  const TRAP = {
    // about 2–3 bot rounds; a player who chains streaks needs fewer. Sector 1's
    // can be done in a single go by a strong player: that opens the wreck (WRECKS)
    goal: [2000, 2000, 2000, 1500],
    // the same trap tried again from its outpost, in one go: always the same 2000 as the first time
    challenge: 2000,
    timeMax: 60,
    twist: [
      { mines: 3 }, // sector 1: mines
      { mines: 2, bomb: { fuse: 6, every: 2 } }, // sector 2: + a time bomb
      { mines: 3, mineDrift: 3 }, // sector 3: mines creep
      { mines: 3, mineDrift: 4, bomb: { fuse: 6, every: 3 } }, // sector 4: everything
    ],
  };

  /**
   * From sector 4 on, every trap is its own kind of trouble: its twist picked
   * from these by sector and place (three traps of a sector never alike).
   */
  const TRAP_KINDS = [
    { name: T`Mīnu lauks`, mines: 3, mineDrift: 3 },
    { name: T`Ledus slazds`, ice: { share: 0.3, layers: 2 }, mines: 1 },
    { name: T`Asteroīdu slazds`, asteroids: 4, bomb: { fuse: 7, every: 3 } },
    { name: T`Metāla slazds`, metal: 5, mines: 2 },
    { name: T`Gļotu slazds`, goo: { start: 2, every: 3, share: 0.25 }, mines: 1 },
    { name: T`Šķembu slazds`, debris: { every: 2, count: 2 }, armored: 2 },
    // (voids: black anomalies that only stand in the way; the lock is still what counts)
    { name: T`Melnais slazds`, voids: { count: 3, hp: 2 }, mines: 2 },
    { name: T`Bumbu slazds`, bomb: { fuse: 5, every: 2 }, mines: 2 },
  ];
  /**
   * From the pirates' sector on (6) the places the pirates used to hold are
   * the black anomaly's: its rooms full of black blots and creeping putty
   * (sector 6: its mine and its outpost; later: every place but the real trap).
   */
  const BLACK_HOLD = { name: T`Melnās anomālijas ieņemts`, voids: { count: 3, hp: 2 }, goo: { start: "corner", every: 4, share: 0.3 }, mines: 1 };
  const PIRATE_SECTOR = 5;
  function trapKind(sector, k) {
    if (sector === PIRATE_SECTOR || (sector > PIRATE_SECTOR && k >= 2)) return BLACK_HOLD;
    if (sector < 3) return null;
    // (each sector starts further along the list, and its traps k = 1, 2, 3 are three different ones)
    return TRAP_KINDS[(sector * 3 + (k - 1) * 3 + Math.floor(sector / 3)) % TRAP_KINDS.length];
  }

  function trapLevel(id, attempt = 0) {
    const p = parseStop(id);
    const sector = p.sector;
    const c = Math.min(sector, 3);
    const size = Math.min(MAX_SIZE, 6 + sector);
    const kind = p.kind === "trap" ? trapKind(sector, p.k || 1) : null;
    const twist = kind ? { ...kind, goo: kind.goo ? { start: kind.goo.start, every: kind.goo.every, max: Math.round(size * size * kind.goo.share) } : undefined } : TRAP.twist[c];
    const base = TRAP.goal[c] + Math.max(0, sector - 3) * 200;
    return {
      id,
      mode: "timed",
      trap: true,
      chapter: sector + 1,
      sector,
      boss: null,
      size,
      colors: colorsFor(sector),
      balls: Math.round(size * size * 0.12),
      waves: 999,
      armored: 0,
      ripen: null,
      timeMax: TRAP.timeMax,
      drain: 1, // real seconds
      refill: false,
      ...twist,
      seed: 7700 + sector * 131 + p.k * 53 + attempt * 977,
      // later traps of a sector need a little more (sector 2's outpost: the same 2000)
      goal: Math.round((base * (1 + (sector === 1 ? 0 : 0.15) * (p.k - 1))) / 50) * 50,
    };
  }

  /**
   * The wreck: a secret for whoever breaks a trap in a single attempt. An
   * abandoned ship of an ancient civilisation lies behind the trap: every
   * launcher holds novas, relic stones sit in the middle, each one needs
   * `hp` blasts. No clock, no move limit. Break them all and the ship is yours.
   */
  const WRECKS = {
    "0:t1": { id: "0:wk", relics: { count: 4, hp: 10 }, ship: "light" },
  };
  /**
   * The light upgrades wait in a sector's hidden rooms: whichever of them is
   * opened first holds it (sector 2: Pablo's light water, sector 3: Bruss's
   * light armour).
   */
  const HIDDEN_ARTIFACTS = { 1: "lightWater", 2: "lightScanner" };

  /**
   * Black anomalies: once the stranger's receiver is on board, every sector
   * from the 4th has one, at the end of a long faint trail off its first
   * planet. One dark room each; something is always found there. Three of
   * them hold the black diamonds.
   */
  // every sector has one (the receiver only picks it up while we are in that sector)
  const ANOMALY_FROM = 0;
  // (the rooms grow harder from sector 4, as before)
  const ANOMALY_EASY_UNTIL = 3;
  const ANOMALY_FINDS = {
    3: { diamond: true },
    4: { coins: 1500, gems: 25 },
    5: { diamond: true },
    6: { diamond: true },
  };
  function anomalyFor(s) {
    if (s < ANOMALY_FROM) return null;
    const find = ANOMALY_FINDS[s] || { coins: 800 + 100 * s, gems: 10 + s };
    return { id: `${s}:an`, from: `${s}:r1`, find };
  }

  /**
   * The dark room: the field is dark (only blasts light it up for a while),
   * ordinary balls everywhere, and black anomalies to wear down, each
   * `hp` blasts. Moves are counted, there is no clock. Big groups forge
   * rainbows into the launchers (the ship's hold is emptied at the door), and
   * every rainbow shot gives back its move and one more. It grows slowly:
   * the first rooms have 3 colours and 2 one-blast anomalies.
   */
  function anomalyLevel(id, attempt = 0) {
    const p = parseStop(id);
    const size = MAX_SIZE;
    const deeper = Math.max(0, p.sector - ANOMALY_EASY_UNTIL); // 0 in the first rooms
    return {
      id,
      mode: "puzzle",
      dark: true,
      chapter: p.sector + 1,
      sector: p.sector,
      boss: null,
      size,
      colors: Math.min(5, 3 + Math.floor(deeper / 2)),
      balls: 0,
      fillers: Math.round(size * size * 0.3),
      waves: 1,
      armored: 0,
      shots: 40,
      rainbowMoves: 2,
      // it grows slowly: 2 anomalies of two blasts each in the first two rooms,
      // then three blasts each and one more anomaly every second sector (up to 4)
      anomalies: { count: Math.min(4, 2 + Math.floor(deeper / 2)), hp: deeper < 2 ? 2 : 3 },
      seed: candidateSeed(id, attempt),
    };
  }

  /**
   * The light sector behind a sector's golden portal: a map of its own, the
   * ship teleports there and back. Its locations grow by odd numbers: 1 in
   * sector 1, 3, 5, 7, then 9 (from sector 5), laid out on a ring; the last
   * one, in the middle, is the golden room. They are played in order.
   */
  function lightRealm(s) {
    const count = Math.min(9, 1 + 2 * s);
    const stops = Array.from({ length: count - 1 }, (_, j) => `${s}:g${j + 1}`);
    return { sector: s, count, stops: [...stops, `${s}:gp`] };
  }

  /** A light level: a bright room of the sector's size and colours, kind to the eye. */
  function lightLevel(id, attempt = 0) {
    const p = parseStop(id);
    const size = Math.min(MAX_SIZE, 6 + p.sector);
    return {
      id,
      mode: "timed",
      bright: true,
      chapter: p.sector + 1,
      sector: p.sector,
      boss: null,
      size,
      // gentle in sector 2, then it grows with the sector: a fourth colour from
      // sector 3, a third wave from sector 4, a faster bar every sector
      colors: p.sector >= 2 ? 4 : 3,
      balls: Math.round(size * size * 0.1),
      waves: p.sector >= 3 ? 3 : 2,
      armored: 0,
      timeMax: 60,
      drain: Math.min(1.2, 0.8 + 0.1 * Math.max(0, p.sector - 1)),
      seed: LIGHT_SEEDS[id] ?? candidateSeed(id, attempt),
    };
  }
  /** Bot-proven fields for the light locations (tools: pick in scratchpad). */
  const LIGHT_SEEDS = {
    "1:g1": 807674, "1:g2": 30055, "2:g1": 328013, "2:g2": 1204614, "2:g3": 772775, "2:g4": 963563, "3:g1": 5420546, "3:g2": 2402075,
    "3:g3": 1414998, "3:g4": 689071, "3:g5": 2063471, "3:g6": 3967263, "4:g1": 282847, "4:g2": 269924, "4:g3": 1361730, "4:g4": 813668,
    "4:g5": 4780447, "4:g6": 1264177, "4:g7": 832338, "4:g8": 2506573, "5:g1": 5484081, "5:g2": 1250405, "5:g3": 949141, "5:g4": 1601932,
    "5:g5": 405397, "5:g6": 732507, "5:g7": 2944739, "5:g8": 5773851, "6:g1": 927795, "6:g2": 1118583, "6:g3": 372557, "6:g4": 784297,
    "6:g5": 4494328, "6:g6": 1019601, "6:g7": 273575, "6:g8": 1348140, "7:g1": 985301, "7:g2": 3412738, "7:g3": 5567531, "7:g4": 1606499,
    "7:g5": 3085628, "7:g6": 7293458, "7:g7": 2326679, "7:g8": 4312212, "8:g1": 4846368, "8:g2": 3157781, "8:g3": 1573923, "8:g4": 1561000,
    "8:g5": 2490638, "8:g6": 1383135, "8:g7": 4616811, "8:g8": 519457, "9:g1": 262916, "9:g2": 1113671, "9:g3": 707678, "9:g4": 3862471,
    "9:g5": 942982, "9:g6": 1526840, "9:g7": 1644492, "9:g8": 4241189,
  };
  /** What each light location gives (the golden room keeps its own chest). */
  const lightLoot = (s) => ({ coins: 80 + 40 * s, gems: 2 + Math.floor(s / 2) });

  /** The wreck behind a trap (null if that trap hides none). */
  /**
   * Every trap broken in a single attempt opens a hidden room behind it (the
   * first one of sector 1 is the wreck with the light ship). For now the
   * others hold money.
   */
  function wreckFor(trapId) {
    if (WRECKS[trapId]) return WRECKS[trapId];
    const p = parseStop(trapId);
    if (!p || p.kind !== "trap") return null;
    return {
      id: `${p.sector}:wk${p.k}`,
      relics: { count: 4, hp: Math.min(14, 8 + p.sector) },
      loot: { coins: 200 + p.sector * 120, gems: 3 + p.sector },
      artifact: HIDDEN_ARTIFACTS[p.sector] || null,
    };
  }
  /** The trap a hidden room belongs to. */
  function wreckTrap(id) {
    const own = Object.keys(WRECKS).find((t) => WRECKS[t].id === id);
    if (own) return own;
    const p = parseStop(id);
    return p && p.k ? `${p.sector}:t${p.k}` : null;
  }

  function wreckLevel(id) {
    const p = parseStop(id);
    const w = wreckFor(wreckTrap(id));
    const size = Math.min(MAX_SIZE, 6 + p.sector);
    return {
      id,
      mode: "puzzle",
      wreck: true,
      free: true,
      chapter: p.sector + 1,
      sector: p.sector,
      boss: null,
      size,
      colors: colorsFor(p.sector),
      balls: 0,
      waves: 1,
      armored: 0,
      shots: FREE_ROOM_SHOTS,
      rewards: false,
      feedType: "nova",
      relics: { ...w.relics },
      seed: 4400 + p.sector * 17,
    };
  }

  /**
   * Kais's "rescue": a room that looks winnable and only just is. Twelve
   * waves of cores, each one makes the bar drain faster, and pirates throw
   * junk onto the field every few shots. Lost, the player is robbed; won
   * (all twelve), Kais flees in fright and later leads them to the map
   * himself (see game.js).
   */
  const AMBUSH_WAVES = 12;
  /** The pirate king's great base (sector 6): there is no winning here; it ends with him taking everything. */
  function kingBaseLevel(id) {
    const def = ambushLevel(id);
    return { ...def, ambush: false, kingBase: true, waves: 999, escalate: 0.6, armored: 2, debris: { every: 2, count: 2 }, seed: 9500 + def.sector * 43 };
  }
  /**
   * The monster (sector 8): a 2×1 eye in the middle and six tentacles of
   * black putty round it. Blasts right beside the eye hurt it (light that
   * goes off there, twice); blasts cut the tentacles back. They creep over
   * the field a cell at a time; grown over MONSTER_GOO of it: devoured.
   */
  /** How strong a monster is: 0 the first one (sector 8), then more with each sector and each one after it. */
  const monsterPower = (p) => Math.max(0, p.sector - 7) + ((p.m || 1) - 1) * 0.25;
  function monsterLevel(id) {
    const p = parseStop(id);
    const shape = levelShape(`${p.sector}:r1`);
    const power = monsterPower(p);
    return {
      ...shape,
      id,
      monster: true,
      // (harder than its tentacles: it is the thing itself)
      boss: { kind: "eye", name: T`Briesmonis`, hp: Math.round(22 + 4 * power) },
      // (super aggressive: it grows every move and on the clock too, faster as it gets smaller or its eye
      // is hurt; almost cut away, it grows back whole a few times)
      gooTickSec: Math.max(0.85, 1.9 - 0.35 * power),
      goo: { start: "tentacles", every: 1, takes: 2, regrow: 3 + Math.floor(power), max: Math.round(shape.size * shape.size * 0.62) },
      balls: Math.round(shape.size * shape.size * 0.2),
      mines: 0,
      armored: 0,
      waves: 1,
      timeMax: 90,
      drain: 1.15,
      ripen: null,
      asteroids: 0,
      seed: 9700 + p.sector * 47 + (p.m || 1) * 11,
    };
  }
  /**
   * The monster's tentacles (sector 8): one long arm of putty from a corner
   * across the field, among balls, growing every second move; all of it gone,
   * the tentacle withers on the map. Each one a little faster than the last
   * one beaten.
   */
  function tentacleLevel(id) {
    const p = parseStop(id);
    const shape = levelShape(`${p.sector}:r1`);
    const area = shape.size * shape.size;
    const max = Math.round(area * 0.6);
    const power = monsterPower(p);
    return {
      ...shape,
      id,
      crack: true,
      tentacle: true,
      boss: { kind: "goo", name: T`Taustekļis`, max },
      // (it grows on the clock as well, faster the less of it is left; a few cells left, it grows back whole)
      gooTickSec: Math.max(1.1, 2.6 - 0.45 * power),
      goo: { start: `arm${((p.k - 1) % 4) + 1}`, max, every: 2, takes: 1 + Math.floor(power / 2), regrow: 1 + Math.floor(power) },
      balls: Math.round(area * 0.3),
      fillers: 0,
      metal: 0,
      armored: 0,
      waves: 1,
      timeMax: 80,
      drain: 1.1,
      ripen: null,
      asteroids: 0,
      seed: 9800 + p.sector * 41 + p.k * 7 + (p.m || 1) * 13,
    };
  }
  /**
   * The last sector's five tentacles (out of the black hole): far worse than
   * any before. It grows on the clock, fast, and almost cut away it grows back
   * whole, again and again; the last time it grows back it goes wild, faster
   * than anyone could shoot. Then one of our friends comes in and shoots it
   * to pieces with their own specials (see game.js heroRescue), and we finish it.
   */
  /**
   * The last boss: the thing out of the black hole, hanging in from the top of
   * the field and eating everything. It grows back whenever it is all but cut
   * away; what happens then is a story of its own (game.js finale*).
   */
  function finaleLevel(id) {
    const shape = levelShape(`${FINALE_SECTOR}:r1`);
    const area = shape.size * shape.size;
    const max = Math.round(area * 0.8);
    return {
      ...shape,
      id,
      crack: true,
      tentacle: true,
      finale: true,
      boss: { kind: "goo", name: T`Melnais caurums`, max },
      gooTickSec: 1.1,
      goo: { start: "top", max, every: 1, takes: 2, regrow: 99 },
      balls: Math.round(area * 0.3),
      fillers: 0,
      metal: 0,
      armored: 0,
      waves: 1,
      timeMax: 300,
      drain: 0.25,
      ripen: null,
      asteroids: 0,
      seed: 9990,
    };
  }
  const HERO_REGROW = [3, 3, 4, 4, 5];
  function heroTentacleLevel(id) {
    const p = parseStop(id);
    const shape = levelShape(`${p.sector}:r1`);
    const area = shape.size * shape.size;
    const max = Math.round(area * 0.66);
    return {
      ...shape,
      id,
      crack: true,
      tentacle: true,
      heroTentacle: p.k,
      boss: { kind: "goo", name: T`Taustekļis`, max },
      gooTickSec: 1.5,
      goo: { start: `arm${((p.k - 1) % 4) + 1}`, max, every: 1, takes: 2, regrow: HERO_REGROW[p.k - 1] || 4 },
      balls: Math.round(area * 0.3),
      fillers: 0,
      metal: 0,
      armored: 0,
      waves: 1,
      timeMax: 150,
      drain: 0.6,
      ripen: null,
      asteroids: 0,
      seed: 9900 + p.k * 17,
    };
  }
  /**
   * Sector 7's black portal (the merchant's job):
   *   dg1–3  a black diamond in the middle, putty from the corners (2, 3, 4):
   *          hold out the clock and it lights up; putty beside it: eaten. The
   *          putty grows with the moves and with the clock as well
   *   dc     the anomaly at the portal's heart: one big blob, growing every move
   *   mf     the merchant: 7 black balls, the next once the last one's putty is gone
   */
  const DIAMOND_ROOMS = [
    { seconds: 40, tick: 2.6 },
    { seconds: 50, tick: 2.1 },
    { seconds: 60, tick: 1.7 },
  ];
  const MERCHANT_SHOTS = 7;
  /**
   * Sector 9's skull gate: the five black skulls from the pirate bases set
   * on its pedestals, each lit by a hard room of its own; all five lit, the
   * rusty key opens the gate, and behind it waits the Flying Dutchman's
   * guard (won: the ship is ours).
   *   1  walls: metal everywhere, armoured cores, three waves
   *   2  putty from all four corners, growing on the clock too; it must all die
   *   3  a minefield, and junk raining in after every miss
   *   4  four waves, the clock running hard
   *   5  everything at once, a little of each
   *   gate  the guard: putty, armour, mines and four waves
   */
  const SKULL_ROOMS = [
    { name: T`Mūru istaba`, metal: 10, armored: 4, waves: 3, timeMax: 80, drain: 1.3 },
    { name: T`Ķites istaba`, goo: { start: "corners4", every: 2, takes: 2 }, gooTickSec: 2.4, gooMustDie: true, waves: 2, timeMax: 90, drain: 1.2 },
    { name: T`Mīnu lauks`, mines: 7, debris: { every: 1, count: 2 }, waves: 3, timeMax: 80, drain: 1.3 },
    { name: T`Steidzīgā istaba`, waves: 4, armored: 2, timeMax: 60, drain: 1.6 },
    { name: T`Viss kopā`, metal: 5, armored: 3, mines: 4, goo: { start: 2, every: 3 }, gooMustDie: true, waves: 3, timeMax: 85, drain: 1.35 },
  ];
  const SKULL_GATE = { name: T`Holandieša sargs`, metal: 6, armored: 4, mines: 4, goo: { start: "corners2", every: 2, takes: 1 }, gooTickSec: 2.6, gooMustDie: true, waves: 4, timeMax: 110, drain: 1.3 };
  function skullLevel(id) {
    const p = parseStop(id);
    const shape = levelShape(`${p.sector}:f3R3`);
    const room = p.kind === "skullGate" ? SKULL_GATE : SKULL_ROOMS[(p.k || 1) - 1] || SKULL_ROOMS[0];
    const area = shape.size * shape.size;
    const goo = room.goo ? { ...room.goo, max: Math.round(area * 0.6) } : null;
    return {
      ...shape,
      id,
      skull: true,
      // (the rooms, not the gate: an altar in the middle for the skull)
      altar: p.kind === "skullRoom",
      branch: null,
      branchName: null,
      boss: null,
      goo,
      gooMustDie: Boolean(room.gooMustDie),
      gooTickSec: room.gooTickSec || null,
      metal: room.metal || 0,
      armored: room.armored || 0,
      mines: room.mines || 0,
      debris: room.debris || null,
      waves: room.waves,
      asteroids: 0,
      fillers: 0,
      timeMax: room.timeMax,
      drain: room.drain,
      roomName: room.name,
      seed: 9300 + (p.k || 9) * 31,
    };
  }

  function portalLevel(id) {
    const p = parseStop(id);
    const shape = levelShape(`${p.sector}:r1`);
    const area = shape.size * shape.size;
    const max = Math.round(area * 0.7);
    const base = { ...shape, id, crack: true, fillers: 0, metal: 0, armored: 0, waves: 1, ripen: null, asteroids: 0, mines: 0 };
    if (p.kind === "diamondRoom") {
      const room = DIAMOND_ROOMS[p.k - 1] || DIAMOND_ROOMS[0];
      return {
        ...base,
        guard: true,
        gooTickSec: room.tick,
        boss: { kind: "goo", name: T`Melnais dimants`, max },
        goo: { start: `corners${p.k + 1}`, max, every: 2, takes: 1 },
        balls: Math.round(area * 0.45),
        timeMax: room.seconds,
        drain: 1,
        refill: false,
        seed: 9900 + p.k * 13,
      };
    }
    if (p.kind === "anomalyCore") {
      return {
        ...base,
        boss: { kind: "goo", name: T`Melnā anomālija`, max },
        goo: { start: "middle44", max, every: 1, takes: 2 },
        balls: Math.round(area * 0.3),
        timeMax: 90,
        drain: 1.1,
        seed: 9960,
      };
    }
    return {
      ...base,
      blackShots: MERCHANT_SHOTS,
      boss: { kind: "goo", name: T`Tirgonis`, max },
      // (his putty is the hungriest: it grows every move, two cells at a time, and on the clock too)
      goo: { start: "", max, every: 1, takes: 2 },
      gooTickSec: 2.6,
      balls: Math.round(area * 0.5),
      timeMax: 120,
      drain: 1,
      seed: 9980,
    };
  }
  /**
   * The black crack rooms (sector 4): black putty that spreads by a cell
   * every move (resolveGoo in rules.js), the cell it takes next marked in
   * advance. A blast beside it only bites it back to a small blackness that
   * grows full again unless its blob is cut off from every full cell. All of
   * it gone: won ("melnais tukšums uzvarēts"). Grown over CRACK_GOO_MAX of
   * the field: lost.
   *   cb  the first meeting: a calm 3×4 in a corner of an empty room (it grows every 3 moves)
   *   cm  the same among many balls
   *   cx  the big one: a single 4×4 blob in the middle, among balls, growing every second move
   */
  const CRACK_GOO_MAX = 0.6;
  function crackLevel(id) {
    const p = parseStop(id);
    const shape = levelShape(`${p.sector}:r1`);
    const area = shape.size * shape.size;
    // (the first one: a big blackness in an empty room; the balls come only from the launchers)
    // (the first meeting: a big calm blackness, 3×4, slow to grow; hit, it shrinks back to 2×2)
    const room = { cb: { balls: 0, start: "corner34", every: 3 }, cm: { balls: 0.3, start: "corner" }, cx: { balls: 0.3, start: "middle44" } }[p.room || "cb"];
    const max = Math.round(area * CRACK_GOO_MAX);
    return {
      ...shape,
      id,
      crack: true,
      boss: { kind: "goo", name: p.room === "cx" ? T`Lielā melnā ķite` : T`Melnā ķite`, max },
      goo: { start: room.start, max, every: room.every },
      balls: Math.round(area * room.balls),
      fillers: 0,
      metal: 0,
      armored: 0,
      waves: 1,
      timeMax: p.room === "cx" ? 90 : 80,
      drain: 1.1,
      ripen: null,
      asteroids: 0,
      mines: 0,
      bomb: null,
      voids: null,
      seed: 9500 + p.sector * 43 + ["cb", "cm", "cx"].indexOf(p.room || "cb") * 7,
    };
  }
  /**
   * The crystal cave (sector 5, behind Kais's trap): a dark map of its own
   * with CAVE_LEVELS levels, played in order. In each one a crystal monster
   * (a 1×2 body somewhere on the field: a corner, a wall, anywhere) sits in a
   * circle of crystal that widens every few moves (see the crystal boss in
   * rules.js). An expedition through all of them brings 1–3 mine crystals
   * (the luck of good deeds); some hours later the monsters are back.
   */
  const CAVE_SECTOR = 4;
  const CAVE_LEVELS = 4;
  const JAIL_ROOM = { locks: 4, poor: true };
  /**
   * Āmurs's job (sector 5, offered when we are broke, the old chests are dug
   * out and the police still wait for their fine): a warehouse's guard system
   * in three rooms, one after the other. Two rooms of locks against moves, the
   * last one the alarm: all its locks against the clock. Hard, but it can be
   * done (and tried again). The pay at the end: HEIST_PAY, nothing in between.
   */
  const HEIST_ROOMS = [
    { locks: 4, waves: 2, moves: 17, poor: true },
    { locks: 5, waves: 3, moves: 16, poor: true },
    { locks: 5, waves: 1, alarm: true, timeMax: 45, drain: 1, poor: true },
  ];
  const HEIST_PAY = 10000;
  /** What Rex wants for the Fire Spear we took back from his arena. */
  const REX_DEBT = 15000;
  /** Map pieces: one in every secret chest from the 4th sector on; this many open the great secret chest. */
  const MAP_PIECES = 3;
  const GREAT_CHEST = { coins: 5000, gems: 30, capsule: [100, 75] };
  /**
   * The star map: five pieces, one in every hidden room behind a trap that
   * has nothing of the light left to give (a chest room instead). Five make
   * the star chest, at the end of a new road.
   */
  const STAR_PIECES = 5;
  const STAR_CHEST = { coins: 12000, gems: 60, capsule: [100, 100, 75] };
  // where each level's monster sits ([row, col] of its body's left cell)
  const CAVE_SPOTS = [[0, 0], [4, 7], [8, 3], [2, 4]];
  function caveLevel(id, attempt = 0) {
    const p = parseStop(id);
    const shape = levelShape(`${p.sector}:r1`);
    const size = shape.size;
    const [r, c] = CAVE_SPOTS[(p.j - 1) % CAVE_SPOTS.length];
    return {
      ...shape,
      id,
      cave: true,
      boss: { kind: "crystal", name: T`Kristālu briesmonis`, hp: 2 + p.j, every: p.j >= 3 ? 5 : 6, at: [Math.min(r, size - 1), Math.min(c, size - 2)] },
      balls: Math.round(size * size * 0.2),
      fillers: 0,
      metal: 0,
      armored: 0,
      ice: null,
      waves: 1,
      timeMax: 80,
      drain: 1,
      ripen: null,
      asteroids: 0,
      mines: 0,
      bomb: null,
      voids: null,
      goo: null,
      seed: candidateSeed(id, attempt),
    };
  }
  /** The false merchant's room (sector 4): ten waves, faster and faster, junk thrown in. */
  function fakeShopLevel(id) {
    const def = ambushLevel(id);
    return { ...def, ambush: false, fakeShop: true, waves: 10, escalate: 0.5, armored: 1, seed: 9300 + def.sector * 41 };
  }
  function ambushLevel(id) {
    const p = parseStop(id);
    const sector = p.sector;
    const size = Math.min(MAX_SIZE, 6 + sector);
    return {
      id,
      mode: "timed",
      ambush: true,
      chapter: sector + 1,
      sector,
      boss: null,
      size,
      colors: colorsFor(sector),
      balls: Math.round(size * size * 0.06),
      waves: AMBUSH_WAVES,
      armored: 0,
      ripen: null,
      timeMax: 60,
      drain: drainFor(sector, 2),
      escalate: 0.45, // drain added with every wave
      debris: { every: 3, count: 2 },
      seed: 9100 + sector * 37,
    };
  }

  /**
   * Space mines: from sector 2 on, the sector's first broken trap becomes a
   * mine. Its lobby has a crystal in the middle that powers three small
   * shafts. A run is a minute of breaking ore with explosions; after a run the
   * shaft needs MINE_MINUTES to recharge. Ore pays coins (the main yield); a
   * blue "rich" vein may also hold a gem or a charged special for the hold.
   * One crystal gives the whole mine CRYSTAL_RUNS runs (all three shafts
   * together); then the mine keeper calls and a new crystal has to go in.
   */
  const MINE_MINUTES = 60; // an hour
  const MINE = { ore: 9, rich: 0.4, coin: 14, gemChance: 0.3, specialChance: 0.35, base: 25, seconds: 60 };
  const MINE_SPOTS = ["I", "II", "III"].map((n, index) => ({ id: `m${index + 1}`, name: T`Šahta ${n}`, index }));
  const CRYSTAL_RUNS = 10;
  const MINES_FROM = 1; // sector index (sector 2)

  /**
   * One mining run. `kinds` are the specials the ship can carry: a vein
   * never charges a kind the hold has no room for at all.
   */
  function mineLevel(sector, spotId, run = 0, kinds = ["rainbow"]) {
    const spot = MINE_SPOTS.find((x) => x.id === spotId);
    const size = Math.min(MAX_SIZE, 6 + sector);
    return {
      id: `${sector}:m-${spotId}`,
      mode: "timed",
      mine: spotId,
      chapter: sector + 1,
      sector,
      boss: null,
      size,
      colors: 3, // a mine is a reward: always three colours, so groups form fast
      balls: Math.round(size * size * 0.28), // plenty of loose balls: groups form fast
      waves: 1,
      armored: 0,
      timeMax: MINE.seconds,
      drain: 1,
      refill: false,
      // past the crack the black putty has taken the mines too: a corner of it, creeping
      goo: sector > CRACK_SECTOR ? { start: "corner", every: 3, max: Math.round(size * size * 0.3) } : null,
      mining: {
        // from sector 3 on the coins came far too fast: the mine stops growing with the sector
        ore: MINE.ore + Math.min(1, sector),
        rich: MINE.rich,
        coin: MINE.coin + Math.min(1, sector) * 6,
        gemChance: MINE.gemChance,
        specialChance: MINE.specialChance,
        kinds: [...kinds],
      },
      seed: 5300 + sector * 71 + run * 389 + spot.index * 13,
    };
  }

  /**
   * What a broken trap turns into: the first trap of every sector from
   * MINES_FROM on becomes the sector's mine, every other one an outpost, a
   * small trading post whose shelf restocks every OUTPOST.restockMinutes.
   * An item with `from` is only stocked from that sector index on.
   */
  const OUTPOST = {
    restockMinutes: 30,
    items: [
      { id: "rainbow", kind: "special", type: "rainbow", qty: 1, price: 70 },
      { id: "capsule25", kind: "capsule", pct: 25, qty: 1, price: 90 },
      { id: "nova", kind: "special", type: "nova", qty: 1, price: 160, from: 1 },
    ],
  };

  /**
   * Bars: a broken trap that becomes a bar instead of an outpost. It sells
   * what an outpost sells, plus the sector's treasure map; the bartender will
   * have jobs now and then.
   */
  const BARS = {
    "2:t3": { name: T`Violetā Varde` },
  };

  /**
   * Each sector has one real trap (its first, which also gives the mine and,
   * broken in one go, the light room). From the second sector on, the places
   * where its other traps stood are held by pirates instead: an ordinary
   * pirate fight frees them (an outpost then, or the bar), and every second
   * place freed in the voyage opens a room with a money chest. Returns the
   * fight's stop id for such a trap id, or null.
   */
  function heldTrap(trapId) {
    const p = parseStop(trapId);
    // (from the pirates' sector on, the black anomaly holds them instead: see BLACK_HOLD)
    if (!p || p.kind !== "trap" || p.k < 2 || p.sector < 1 || p.sector === CRACK_SECTOR || p.sector >= PIRATE_SECTOR) return null;
    return `${p.sector}:pt${p.k}`;
  }
  /** Is this trap one the black anomaly holds (from the pirates' sector on)? */
  function blackHeld(trapId) {
    const p = parseStop(trapId);
    return Boolean(p && p.kind === "trap" && trapKind(p.sector, p.k || 1) === BLACK_HOLD);
  }
  function heldShapeOf(p) {
    const f = sectorLayout(p.sector).forks[p.k - 1];
    return f ? f.L[f.L.length - 1] : `${p.sector}:r1`;
  }

  function trapReward(trapId) {
    if (BARS[trapId]) return "bar";
    const p = parseStop(trapId);
    // (the putty holds the shop itself: broken, the shop stands there, no outpost)
    if (EXTRAS[p.sector] && EXTRAS[p.sector].shop && EXTRAS[p.sector].shop.beyond === `t${p.k}`) return "shop";
    return p.sector >= MINES_FROM && p.k === 1 ? "mine" : "outpost";
  }

  function outpostItems(sector) {
    return OUTPOST.items.filter((it) => (it.from || 0) <= sector).map((it) => ({ ...it }));
  }

  /** Every level id of the first `count` sectors (for tools and tests). */
  function allLevelIds(count = TUNED_SECTORS) {
    const ids = [];
    for (let s = 0; s < count; s++) {
      const layout = sectorLayout(s);
      ids.push(...layout.road);
      if (layout.quest) ids.push(...layout.quest.levels);
      for (const f of layout.forks) ids.push(...f.L, ...f.R);
      const { secret, chase } = extrasFor(s);
      if (secret) ids.push(...secret.levels);
      if (chase) ids.push(...chase.levels, ...(chase.map ? chase.map.levels : []));
      ids.push(layout.boss);
    }
    return ids;
  }

  // ---------- puzzle levels ----------
  //
  // Hand-drawn maps with launcher queues built from a proven solution; see
  // tools/puzzle-maps.js and tools/design-puzzles.js (generates puzzles.js).

  /** Spare shots over a puzzle's perfect solution: two in the first five blocks, one after. */
  const puzzleSpare = (id) => (id <= 75 ? 2 : 1);
  function createPuzzleLevels() {
    return PUZZLES.map((p) => ({
      id: p.id,
      name: p.name,
      mode: "puzzle",
      seed: p.id,
      size: p.map.length,
      colors: p.colors,
      map: p.map,
      queues: p.queues,
      // (the field must be cleared of every ball; a couple of spare shots over the proven solution: the stars count the perfect one)
      shots: p.par + puzzleSpare(p.id),
      par: p.par,
      solution: p.solution,
      clearAll: true,
      rewards: false,
    }));
  }

  return {
    SECTOR_PLAN,
    BRANCHES,
    SECTOR_BRANCHES,
    BARS,
    lightRealm,
    lightLevel,
    lightLoot,
    anomalyFor,
    anomalyLevel,
    branchFor,
    TRAP,
    TUNED_SECTORS,
    planFor,
    sectorLayout,
    levelsIn,
    playOrder,
    DETOUR,
    SKULL_FORK,
    canonRoutes,
    extrasFor,
    EXTRAS,
    PIRATES,
    FIGHTS,
    piratesFor,
    pirateLevel,
    pirateLoot,
    PIRATE_SEEDS,
    chestRoom,
    POLICE_SECTOR,
    POLICE_FINE,
    OLD_CHESTS,
    HEIST_ROOMS,
    ARENA_BOSS,
    BYPASS_LEVELS,
    bypassIds,
    HEIST_PAY,
    REX_DEBT,
    MAP_PIECES,
    GREAT_CHEST,
    STAR_PIECES,
    STAR_CHEST,
    ARENA,
    ARENA_FOES,
    ARENA_GLADIATORS,
    ARENA_REPEAT,
    arenaLevel,
    CHEST_SEEDS,
    CATCH_SEEDS,
    catchLevel,
    WRECKS,
    HIDDEN_ARTIFACTS,
    wreckFor,
    wreckTrap,
    LIGHT_SHIP,
    lightPath,
    portalReward,
    wreckLevel,
    ARTIFACTS,
    artifactMax,
    artifactImg,
    FINALE_SECTOR,
    parseStop,
    stepOf,
    levelNumber,
    levelShape,
    levelDef,
    candidateSeed,
    trapLevel,
    ambushLevel,
    fakeShopLevel,
    crackLevel,
    kingBaseLevel,
    monsterLevel,
    portalLevel,
    MERCHANT_SHOTS,
    pirateCfg,
    CRACK_SECTOR,
    crackScript,
    crackDetour,
    heldTrap,
    blackHeld,
    caveLevel,
    CAVE_SECTOR,
    CAVE_LEVELS,
    mineLevel,
    MINE_SPOTS,
    CRYSTAL_RUNS,
    MINE,
    MINE_MINUTES,
    GREED,
    GREED_SHIPS,
    greedTier,
    WAVE_MOVES,
    MINES_FROM,
    OUTPOST,
    trapReward,
    outpostItems,
    bossFor,
    allLevelIds,
    secretRoad,
    createPuzzleLevels,
    puzzleCount: PUZZLES.length,
    SEEDS,
  };
});
