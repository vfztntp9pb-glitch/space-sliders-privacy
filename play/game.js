/*
 * Space Sliders — game controller.
 *
 * Wires the rules, the levels and the board view together: the two modes
 * (timed ladder = the main game, puzzle levels = a side section), the time
 * bar loop, aiming and firing, HUD, messages, the menu and result cards.
 */
(function () {
  "use strict";

  const I18N = window.SlidersI18n;
  const T = I18N.t; // every text the player sees is tagged with T (see src/i18n.js; English in src/data/lang-en.js)
  const R = window.SlidersRules;
  const L = window.SlidersLevels;
  const { BoardView, wait } = window.SlidersBoardView;
  const PUZZLES = L.createPuzzleLevels();
  const SECTORS = window.SlidersSectors;
  let finaleEnding = false; // the very end playing on the map (see finaleEnd)

  /** Particle colours per star colour (matches styles.css). */
  const FX_COLOR = {
    ember: "#ff3b62",
    azure: "#2fb4ff",
    sol: "#ffc81a",
    nebula: "#b04dff",
    aurora: "#14f0ae",
    rainbow: "#ffffff",
    // (light: the cells a light ball painted, and the ball itself)
    lit: "#fff6c8",
    white: "#fff6c8",
  };
  const CELEBRATE = ["#ff2ed6", "#28e6ff", "#ffd23f", "#8a4dff", "#48ffb0"];
  /** "… finished!" callouts, per colour (plural, the cores). */
  const CORE_NAME = { ember: T`SARKANIE`, azure: T`ZILIE`, sol: T`DZELTENIE`, nebula: T`VIOLETIE`, aurora: T`ZAĻIE` };
  const SPECIAL_NAME = { nova: T`Nova`, rainbow: T`Varavīksne` };
  const LOW_TIME = 10;
  /** Few moves left: the counter starts to blink. */
  const LOW_SHOTS = 5;
  /**
   * The cat's ships. `bank` = how many rainbows the hold carries between
   * levels. Only the first ship exists so far; the shop comes with the map.
   */
  const SHIPS = [
    // what a ship carries is also what it can make: Novas (two cores in one shot)
    // only on a ship with room for them, lasers (5+ or 4 in a line) likewise
    { id: "rattler", name: T`Grabulis`, blurb: T`Kaķa vecais kuģis. Grab, bet lido.`, hold: { rainbow: 3, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 } },
    { id: "comet", name: T`Komēta`, blurb: T`Ātra un ietilpīga. Ved Novas.`, hold: { rainbow: 4, nova: 2, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 } },
    { id: "breaker", name: T`Lauzējs`, blurb: T`Vienīgais veikalā ar lāzeriem: lāzers izšauj cauri visai līnijai. Plats arsenāls: 5 varavīksnes un 2 lāzeri.`, hold: { rainbow: 5, nova: 0, laser: 2, fire: 0, tblast: 0, white: 0, black: 0 } },
    // never sold: found in the wreck behind the first trap (see WRECKS in levels.js)
    { id: "light", name: T`Gaismas kuģis`, blurb: T`Senas civilizācijas pamests kuģis. Kluss, viegls un mirdzošs.`, hold: { rainbow: 4, nova: 2, laser: 1, fire: 0, tblast: 0, white: 0, black: 0 } },
    // never sold: taken from the stranger at the bar (sector 3) - from then on we are pirates
    // its own weapon: the fire ball (big groups forge it): a third of the field turns red, then it flies
    { id: "stranger", name: T`Uguns Šķēps`, blurb: T`Akmens un uguns kuģis. Atņemts svešzemniekam. Pirātu kuģis. Ved uguns bumbas.`, hold: { rainbow: 4, nova: 0, laser: 0, fire: 2, tblast: 0, white: 0, black: 0 } }, // no Nova: rainbows and fire balls only
    // never sold: the arena owner's prize to a gladiator (Rex beaten): rainbows and his own T-blasts
    // never sold: the light girl's gift at the end of the white road (sector 7); the second light ship
    { id: "stars", name: T`Andors`, blurb: T`Otrais gaismas kuģis. Dāvana no gaismas meitenes baltā ceļa galā. Ved gaismas bumbas.`, hold: { rainbow: 4, nova: 0, laser: 0, fire: 0, tblast: 0, white: 2, black: 0 } },
    { id: "maximus", name: T`Maximus`, blurb: T`Arēnas saimnieka kuģis, gladiatora balva. Ved varavīksnes un Rex T-sprādzienus.`, hold: { rainbow: 5, nova: 0, laser: 0, fire: 0, tblast: 2, white: 0, black: 0 } },
    // the pirate king's galleon (Bea gives it to us, sector 9): rainbows and the big blast balls
    { id: "king", name: T`Karaļa galeons`, blurb: T`Pirātu karaļa kuģis, Bea dāvana. Ved varavīksnes un sprādzienbumbas: tās izšaujas cauri kā lāzers un uzspridzina trīs lauciņus platu joslu.`, hold: { rainbow: 5, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0, blast: 3 } },
    // the merchant's black ship (sector 7): black balls in place of rainbows and Novas
    // never sold: behind the skull gate (sector 9), opened with the rusty key; its big groups forge chain balls
    { id: "legend", name: T`Holandietis`, blurb: T`Leģendārais kuģis aiz galvaskausu vārtiem. Ved varavīksnes un atsperes bumbas: sprādziens, kura atspere aizlec līdz pieciem tuvākajiem kodoliem, un tie sprāgst cits pēc cita.`, hold: { rainbow: 5, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0, chain: 3 } },
    // never sold: old Brūss's own red ship, his gift after the end (to finish what is left): a full hold
    { id: "oldred", name: T`Vecā Brūsa kuģis`, blurb: T`Sarkanais kuģis no citas dimensijas. Vecā Brūsa dāvana pēc beigām: lai pabeigtu to, kas palika nepabeigts.`, hold: { rainbow: 15, nova: 15, laser: 10, fire: 10, tblast: 0, white: 0, black: 0 } },
    // Kais's own: gold, velvet and cheap champagne; bought from him for 30k (for collectors: it carries little)
    { id: "kai", name: T`Zelta Kauliņš`, blurb: T`Kaisa kuģis. Zelts lobās, šampanietis silts, kauliņi viltoti. Kolekcionāriem.`, hold: { rainbow: 3, nova: 1, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 } },
    // sold only for real money (the shop): the first light ship's balls, already at its third upgrade; never grows
    { id: "puka", name: T`Pūka sirds`, blurb: T`Pūkains tikai vārdā. Gaismas kuģa bumbas un trešais uzlabojums jau no pirmās dienas.`, hold: { rainbow: 7, nova: 5, laser: 1, fire: 0, tblast: 0, white: 0, black: 0 } },
    { id: "black", name: T`Melnais Rījējs`, blurb: T`Tirgoņa nozagtais. Trofeja. Tā melnās bumbas pārvērš visu apkārt melnā ķitē, kas aug kā traka: noder tikai melnajās anomālijās.`, hold: { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 3 } },
  ];
  const STOCK_TYPES = ["rainbow", "nova", "laser", "fire", "tblast", "white", "black", "blast", "chain"];
  /**
   * Ship pictures: the cinematic three-quarter view (garage, lobby, arrivals)
   * and the top-down one the map flies. Written out in full so the one-file
   * build can inline them.
   */
  const SHIP_ART = {
    rattler: { art: "assets/ships/rattler.webp", top: "assets/ships/rattler-top.webp" },
    comet: { art: "assets/ships/comet.webp", top: "assets/ships/comet-top.webp" },
    breaker: { art: "assets/ships/breaker.webp", top: "assets/ships/breaker-top.webp" },
    light: { art: "assets/ships/light.webp", top: "assets/ships/light-top.webp" },
    stranger: { art: "assets/ships/stranger.webp", top: "assets/ships/stranger-top.webp" },
    maximus: { art: "assets/ships/maximus.webp", top: "assets/ships/maximus-top.webp" },
    // (the pirate king's galleon: Bea gives it to us in sector 9)
    king: { art: "assets/ships/king.webp", top: "assets/ships/king-top.webp" },
    black: { art: "assets/ships/black.webp", top: "assets/ships/black-top.webp" },
    legend: { art: "assets/ships/legend.webp", top: "assets/ships/legend-top.webp" },
    stars: { art: "assets/ships/stars.webp", top: "assets/ships/stars-top.webp" },
    // old Brūss's own red ship (the one the stranger in the mask flew all along)
    oldred: { art: "assets/ships/oldred.webp", top: "assets/ships/unknown-top.webp" },
    kai: { art: "assets/ships/kai.webp", top: "assets/ships/kai-top.webp" },
    // (the side view is still to come: till then the garage shows it from above)
    puka: { art: "assets/ships/puka-top.webp", top: "assets/ships/puka-top.webp" },
  };
  /** Both light ships share the light's gifts: its upgrades, the light path, the portals, the jump. */
  const isLightShip = (id) => id === L.LIGHT_SHIP || id === "stars";
  const LIGHT_AWAKENS = "assets/ships/light-awakens.webp";
  /** The stranger's ship: stone and lava (side view for the story, from above for the map). */
  const STRANGER_SHIP = "assets/ships/stranger.webp";
  const STRANGER_SHIP_TOP = "assets/ships/stranger-top.webp";
  /** Inside each ship: the lobby. The window is see-through, so the living space shows in it. */
  /**
   * What drifts past the lobby window, per sector (the user's pictures):
   * a ruby rock, a solar arc, a violet wisp, an aurora ribbon, an ice comet,
   * a crystal cluster, a pirate wreck, a rainbow comet, the monster's eye,
   * the white road's star.
   */
  const VIEW_OBJ = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"];
  const LOBBY_ROOMS = {
    rattler: "assets/lobby/room-rattler.webp",
    comet: "assets/lobby/room-comet.webp",
    breaker: "assets/lobby/room-breaker.webp",
    light: "assets/lobby/room-light.webp",
    stars: "assets/lobby/room-stars.webp",
    stranger: "assets/lobby/room-lava.webp",
    maximus: "assets/lobby/room-maximus.webp",
    black: "assets/lobby/room-black.webp",
    // the pirate king's ship
    king: "assets/lobby/room-pirate.webp",
    legend: "assets/lobby/room-legend.webp",
    oldred: "assets/lobby/room-oldred.webp",
    kai: "assets/lobby/room-kai.webp",
    puka: "assets/lobby/room-puka.webp",
  };
  /**
   * The lobby's shelves, in the picture's percentages: [left, right, board]
   * for each board (two things stand on each). Left and right, top and bottom.
   */
  const LOBBY_SHELVES = {
    rattler: [[3, 19, 42.8], [81, 97, 42.8], [3, 19, 48.8], [81, 97, 48.8]],
    comet: [[6, 21, 40.4], [78, 94, 40.4], [6, 21, 46.6], [78, 94, 46.6]],
    breaker: [[7, 22, 39.8], [77, 93, 39.8], [7, 22, 45], [77, 93, 45]],
    light: [[3, 19, 41], [81, 97, 41], [3, 19, 47.7], [81, 97, 47.7]],
    stars: [[3, 19, 41], [81, 97, 41], [3, 19, 47.7], [81, 97, 47.7]],
    stranger: [[8, 24, 44.4], [76, 93, 44.4], [8, 24, 47.7], [76, 93, 47.7]],
    oldred: [[6, 21, 41.3], [79, 94, 41.3], [6, 21, 45.3], [79, 94, 45.3]],
    maximus: [[3, 22, 36.4], [78, 97, 36.4], [3, 22, 42.6], [78, 97, 42.6]],
    pirate: [[5, 24, 41.4], [76, 95, 41.4], [5, 24, 45], [76, 95, 45]],
    kai: [[5, 21, 39.7], [79, 96, 39.7], [5, 21, 44.3], [79, 96, 44.3]],
    puka: [[5, 22, 41.2], [78, 95, 41.2], [5, 22, 46.2], [78, 95, 46.2]],
  };
  /**
   * The floor, in the picture's percentages: places a heap of gold can stand
   * (centre, foot). The heaps are thrown about them at random (the same
   * throw until the purse changes a step), never in a row.
   */
  const FLOOR_SPOTS = [
    [8, 69], [21, 72.5], [34, 70], [47, 73.5], [57, 68.5], [70, 72.5], [84, 74], [14, 75], [40, 66.5], [27, 67], [92, 69], [63, 75],
  ];
  const HEAP_W = { pile: 12, bag: 13, chest: 15, hoard: 17 };
  /** The safe stands on the floor by Pablo's table (centre, foot, width). */
  const SAFE_SPOT = { rattler: [86, 72, 19], comet: [86, 71, 19], breaker: [86, 69, 19], light: [87, 70, 19], stars: [87, 70, 19], stranger: [86, 69, 19], oldred: [86, 69, 19], maximus: [86, 68, 19], pirate: [86, 68, 19], kai: [84, 71, 18], puka: [84, 69, 18] };
  const LOOT = {
    pile: "assets/icons/loot-pile.webp",
    bag: "assets/icons/loot-bag.webp",
    chest: "assets/icons/loot-chest.webp",
    hoard: "assets/icons/loot-hoard.webp",
  };
  /** The heaps the coins make on the floor: more coins, more (and bigger) heaps. */
  function goldHeaps(coins) {
    const steps = [
      [50, "pile"],
      [400, "bag"],
      [1200, "chest"],
      [3000, "hoard"],
      [6000, "pile"],
      [10000, "bag"],
    ];
    return steps.filter(([at]) => coins >= at).map(([, kind]) => kind);
  }
  /** The artifacts the ship has, at the level in use, the most useful first; then what was bought. */
  const SHELF_ORDER = ["sands", "lightCore", "receiver", "blackDiamond", "key"];
  function renderRoomThings(room) {
    const box = els.roomThings;
    box.innerHTML = "";
    const things = [];
    for (const id of SHELF_ORDER) {
      const lv = artLevel(id);
      if (!lv) continue;
      const a = L.ARTIFACTS[id];
      things.push({ img: L.artifactImg(id, lv), icon: a.icon, glow: a.color });
    }
    // bought things: the biggest time capsule held, a mine crystal
    const caps = CAPSULE_SIZES.filter((pct) => (progress.capsules[pct] || 0) > 0);
    // (not when it is the same hourglass the Laika smiltis already stand as)
    const capImg = caps.length ? CAPSULE_IMG[caps[caps.length - 1]] : null;
    if (capImg && !things.some((t) => t.img === capImg)) things.push({ img: capImg, glow: "#ffcf5a" });
    if (progress.crystals > 0) things.push({ icon: "i-crystal", glow: "#ff7ae0" });
    const shelves = LOBBY_SHELVES[room] || LOBBY_SHELVES.rattler;
    const place = (el, x, foot, w) => {
      el.style.left = `${x - w / 2}%`;
      el.style.width = `${w}%`;
      el.style.bottom = `${100 - foot}%`;
      box.appendChild(el);
    };
    things.slice(0, shelves.length * 2).forEach((t, k) => {
      const [l, r, y] = shelves[Math.floor(k / 2) % shelves.length];
      const x = l + ((r - l) * (k % 2 ? 3 : 1)) / 4;
      let el;
      if (t.img) {
        el = document.createElement("img");
        el.src = t.img;
        el.alt = "";
      } else {
        el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        el.setAttribute("viewBox", "0 0 24 24");
        el.innerHTML = `<use href="#${t.icon || "i-crystal"}"/>`;
      }
      el.classList.add("room-thing", "shelf");
      el.style.setProperty("--glow", t.glow);
      place(el, x, y + 0.3, 7);
    });
    // the safe: big, on the floor by Pablo
    const safe = artLevel("pocket");
    const [sx, sfoot, sw] = SAFE_SPOT[room] || SAFE_SPOT.rattler;
    if (safe) {
      const el = document.createElement("img");
      el.src = L.artifactImg("pocket", safe);
      el.alt = "";
      el.className = "room-thing safe";
      place(el, sx, sfoot, sw);
    }
    // gold thrown about the floor (a fixed throw for this many heaps, away from the safe)
    const heaps = goldHeaps(progress.coins);
    let h = (heaps.length * 2654435761 + (room.length << 8)) >>> 0;
    const rnd = () => ((h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 4294967296);
    const spots = FLOOR_SPOTS.filter(([x, f]) => !safe || Math.hypot(x - sx, (f - sfoot) * 3) > 14)
      .map((p) => [rnd(), p])
      .sort((a, b) => a[0] - b[0])
      .map(([, p]) => p);
    // the far ones first, so the near ones stand in front
    heaps
      .map((kind, k) => [kind, spots[k % spots.length]])
      .sort((a, b) => a[1][1] - b[1][1])
      .forEach(([kind, [x, foot]]) => {
        const el = document.createElement("img");
        el.src = LOOT[kind];
        el.alt = "";
        el.className = "room-thing gold";
        place(el, x, foot, HEAP_W[kind]);
      });
  }

  /** The pirate king's ship from above (nose up), for the map. */
  const KING_SHIP = "assets/ships/king-top.webp";
  /** Nezināmais's ship, seen from above (nose up), for the map. */
  const VILLAIN_SHIP = "assets/ships/unknown-top.webp";
  const shipArt = (id, view = "art") => (SHIP_ART[id] || SHIP_ART.rattler)[view];
  /** How long a mine shaft recharges (about one sitting of play). */
  /** A shaft's wait after a run: an hour. */
  const mineWaitMs = () => L.MINE_MINUTES * 60000;
  const STOCK_NAME = { rainbow: T`Varavīksne`, nova: T`Nova`, laser: T`Lāzers`, fire: T`Uguns bumba`, tblast: T`T-sprādziens`, white: T`Gaismas bumba`, black: T`Melnā bumba`, blast: T`Sprādzienbumba`, chain: T`Atsperes bumba` };
  const STOCK_PLURAL = { rainbow: T`Varavīksnes`, nova: T`Novas`, laser: T`Lāzeri`, fire: T`Uguns bumbas`, tblast: T`T-sprādzieni`, white: T`Gaismas bumbas`, black: T`Melnās bumbas`, blast: T`Sprādzienbumbas`, chain: T`Atsperes bumbas` };
  /** Coins and gems for solving a puzzle the first time. */
  const PUZZLE_LOOT = { coins: 15, gems: 1 };
  /** The time capsules are hourglasses: a bigger one for a bigger capsule. */
  const CAPSULE_IMG = {
    25: "assets/icons/sands-1.webp",
    50: "assets/icons/sands-2.webp",
    75: "assets/icons/sands-3.webp",
    100: "assets/icons/sands-4.webp",
  };
  /** The pirates' mark (their rooms) and the black skull a fallen base leaves behind. */
  const PIRATE_ICON = "assets/map/place-pirates.webp";
  const BLACK_SKULL = "assets/icons/black-skull.webp";
  const MULTI_CORE_WORD = { 2: T`DUBULTS!`, 3: T`TRĪSKĀRŠS!` };
  /** Points for blowing up three or four colours in one shot. */
  const MULTI_BONUS = { 3: 500, 4: 1500 };
  /**
   * Jokes shouted after a big blast, below SUPER / MEGA…: 1 = medium moments,
   * 2 = big ones, 3 = extreme ones. CHANCE: how often each level gets one.
   */
  const JOKES = {
    1: [T`LOL!!!`, T`WOW!!!`, T`KAS TAS BIJA?!`],
    2: [T`TU ESI MEŽONIS!!!`, T`TU ESI MONSTRS!!!`, T`VĀĀĀKS!!!`, T`TU NOPIETNI???`, T`ALFA!!!`, T`PABLO NOKRITA NO KRĒSLA!`],
    3: [T`TU SALAUZI SPĒLI!!!`, T`ZVANIET NASA!!!`, T`TAS NAV LEGĀLI!!!`, T`TELEFONS SVĪST!!!`, T`KĀ TU TO DARI?!?!`],
  };
  const JOKE_CHANCE = { 1: 0.35, 2: 0.7, 3: 1 };
  const PHONE_SWEATS = T`TELEFONS SVĪST!!!`;
  /** Karma, learned from the stranger: the bar fills to 120%, and above 100% everything counts double. */
  const KARMA_OVERFLOW = 1.2;
  const STORAGE_KEY = "space-sliders.progress.v2";
  const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches;

  const $ = (id) => document.getElementById(id);
  const els = {
    board: $("board"),
    levelLabel: $("levelLabel"),
    timebar: $("timebar"),
    timeFill: $("timeFill"),
    timeText: $("timeText"),
    shotsStat: $("shotsStat"),
    greedBadge: $("greedBadge"),
    greedCount: $("greedCount"),
    shots: $("shots"),
    energyFill: $("energyFill"),
    cores: $("cores"),
    coreDots: $("coreDots"),
    waveBadge: $("waveBadge"),
    waveNo: $("waveNo"),
    wavePips: $("wavePips"),
    score: $("score"),
    message: $("message"),
    roomIntro: $("roomIntro"),
    roomIntroKind: $("roomIntroKind"),
    roomIntroPic: $("roomIntroPic"),
    roomIntroWord: $("roomIntroWord"),
    roomIntroTitle: $("roomIntroTitle"),
    roomIntroGoal: $("roomIntroGoal"),
    roomIntroGo: $("roomIntroGo"),
    roomIntroCount: $("roomIntroCount"),
    roomIntroTip: $("roomIntroTip"),
    continueSheet: $("continueSheet"),
    continueIcon: $("continueIcon"),
    continueTitle: $("continueTitle"),
    continueYes: $("continueYes"),
    continueNo: $("continueNo"),
    menuBtn: $("menuBtn"),
    restartBtn: $("restartBtn"),
    menuSheet: $("menuSheet"),
    mapScreen: $("mapScreen"),
    realmScreen: $("realmScreen"),
    realmMap: $("realmMap"),
    realmCount: $("realmCount"),
    realmHint: $("realmHint"),
    realmBack: $("realmBack"),
    teleport: $("teleport"),
    mapMenuBtn: $("mapMenuBtn"),
    mapCoin: $("mapCoin"),
    mapGem: $("mapGem"),
    mapRecord: $("mapRecord"),
    assistPicker: $("assistPicker"),
    bossName: $("bossName"),
    coresLabel: $("coresLabel"),
    langPicker: $("langPicker"),
    scoreLabel: $("scoreLabel"),
    bossValue: $("bossValue"),
    bossFill: $("bossFill"),
    assistNote: $("assistNote"),
    levelGrid: $("levelGrid"),
    resultSheet: $("resultSheet"),
    resultKicker: $("resultKicker"),
    resultTitle: $("resultTitle"),
    resultLines: $("resultLines"),
    resultMeter: $("resultMeter"),
    resultMeterFill: $("resultMeterFill"),
    resultMeterNew: $("resultMeterNew"),
    resultMeterText: $("resultMeterText"),
    tally: $("tally"),
    tallyKicker: $("tallyKicker"),
    tallyTitle: $("tallyTitle"),
    tallyLines: $("tallyLines"),
    tallyGo: $("tallyGo"),
    resultPrimary: $("resultPrimary"),
    resultSecondary: $("resultSecondary"),
    resetBtn: $("resetBtn"),
    shopSheet: $("shopSheet"),
    shotsLabel: $("shotsLabel"),
    shipList: $("shipList"),
    shopCoins: $("shopCoins"),
    stationSheet: $("stationSheet"),
    stationList: $("stationList"),
    stationCoins: $("stationCoins"),
    stationKicker: $("stationKicker"),
    stationTitle: $("stationTitle"),
    stationNote: $("stationNote"),
    capsuleSlot: $("capsuleSlot"),
    capsulePct: $("capsulePct"),
    capsuleImg: $("capsuleImg"),
    timeReserve: $("timeReserve"),
    veil: $("levelVeil"),
    mineSheet: $("mineSheet"),
    mineCrystal: $("mineCrystal"),
    mineKeeper: $("mineKeeper"),
    mineCharge: $("mineCharge"),
    mineRefill: $("mineRefill"),
    mineTitle: $("mineTitle"),
    mineList: $("mineList"),
    lobbyScreen: $("lobbyScreen"),
    lobbyCoin: $("lobbyCoin"),
    lobbyGem: $("lobbyGem"),
    lobbyRoom: $("lobbyRoom"),
    lobbyRoomImg: $("lobbyRoomImg"),
    roomThings: $("roomThings"),
    garageShip: $("garageShip"),
    storyArt: $("storyArt"),
    lobbySector: $("lobbySector"),
    lobbyNext: $("lobbyNext"),
    lobbyPlayBtn: $("lobbyPlayBtn"),
    garageTile: $("garageTile"),
    gemShopTile: $("gemShopTile"),
    puzzleTile: $("puzzleTile"),
    settingsBtn: $("settingsBtn"),
    puzzleSheet: $("puzzleSheet"),
    gemShopSheet: $("gemShopSheet"),
    gemShopList: $("gemShopList"),
    gemShopGems: $("gemShopGems"),
    gemShopCoins: $("gemShopCoins"),
    shipStrip: $("shipStrip"),
    shopGems: $("shopGems"),
    mapShopBtn: $("mapShopBtn"),
    shipBay: $("shipBay"),
    garagePanel: $("garagePanel"),
    garageArsenal: $("garageArsenal"),
    mapSummary: $("mapSummary"),
    storySheet: $("storySheet"),
    arenaSheet: $("arenaSheet"),
    arenaNote: $("arenaNote"),
    arenaList: $("arenaList"),
    arenaHud: $("arenaHud"),
    comic: $("comic"),
    comicLeft: $("comicLeft"),
    comicRight: $("comicRight"),
    comicPanel: $("comicPanel"),
    comicName: $("comicName"),
    comicText: $("comicText"),
    comicChoices: $("comicChoices"),
    comicSkip: $("comicSkip"),
    storyKicker: $("storyKicker"),
    storyTitle: $("storyTitle"),
    storyText: $("storyText"),
    storyYes: $("storyYes"),
    storyNo: $("storyNo"),
    stationSay: $("stationSay"),
    merchantFace: $("merchantFace"),
    stationRetry: $("stationRetry"),
    multBadge: $("multBadge"),
    sfxToggle: $("sfxToggle"),
    musicToggle: $("musicToggle"),
    feelToggle: $("feelToggle"),
    menuTitle: $("menuTitle"),
    coinChip: $("coinChip"),
    gemChip: $("gemChip"),
    coinCount: $("coinCount"),
    gemCount: $("gemCount"),
    holdTray: $("holdTray"),
  };

  let mode = "timed";
  let levelNo = 1; // puzzle: level id; timed: the level's number on the voyage
  let stopId = "0:r1"; // timed: the route stop being played (level or trap)
  let levelStartScore = 0; // timed: score carried into this level
  let state = null;
  // shots still animating: a new one may be fired while others fly (each is resolved at once)
  let inFlight = 0;
  const MAX_IN_FLIGHT = 2;
  let nextShotAt = 0; // the next ball may follow once the last one is halfway
  let shotGen = 0; // a new level: animations of the old one finish quietly
  let keyAim = null;
  let timerStart = 0; // timed: the bar starts draining at this time (after the intro)
  let progress = loadProgress();

  const space = window.SlidersSpace.createSpaceBackground();
  const sound = window.SlidersSound.createAudio();
  /**
   * What the fingers feel (src/audio/feel.js): every sound with a pattern of
   * the same name is felt too; the shot, the explosions and the fire are
   * played on their own below. Switched on and off in the settings.
   */
  const feel = window.SlidersFeel.createFeel();
  {
    const playSound = sound.play.bind(sound);
    sound.play = (name, ...args) => {
      playSound(name, ...args);
      feel.play(name, ...args);
    };
  }
  sound.setSfx(progress.sfx);
  sound.setMusic(progress.music);
  feel.setOn(progress.feel !== false);
  let lastTick = null;
  /** The trap stop being played (null outside a trap). */
  let trapId = null;
  /** The pirates' base being played (null elsewhere). */
  let ambushId = null;
  /** The pirate fight being played: "s:pN", or its base "s:pNb" (null elsewhere). */
  let pirateId = null;
  /** The treasure chest room being played: "s:xc" (null elsewhere). */
  let chestId = null;
  /** The wreck being played: "s:wk" (null elsewhere). */
  let wreckId = null;
  let wreckChest = false; // the hidden room held nothing of the light: a chest room of mine gold instead
  let anomalyId = null; // a black anomaly room (the black diamonds)
  // when the map and the lobby were last closed (the iris cut between screens)
  let mapClosedAt = -1e9;
  let lobbyClosedAt = -1e9;
  let lightId = null; // a location of a light realm
  let realmSector = null; // the light realm the ship is in (null: on the star map)
  /** The trap attempt started with nothing banked (a single-attempt break opens the wreck). */
  let trapFresh = false;
  /** Map effects for the next render: pirates rising, a treasure trail being drawn. */
  let mapFx = { raid: false, reveal: null, king: null };
  /** The catch at the end of a chase being played: "s:cc" (null elsewhere). */
  let catchId = null;
  /** Where the chest room's locks were (for the artifact's entrance). */
  let chestLocks = [];
  /** The mining run being played: { sector, spot } (null elsewhere). */
  let mineRun = null;
  /** First play of level 1: a finger shows the first shots, the clock waits. */
  const tutorial = { active: false, shots: 0 };
  const TUTORIAL_SHOTS = 2; // last whole second ticked in the low-time warning
  const view = new BoardView(els.board, {
    onAim: handleAim,
    onFire: handleFire,
    onMissTap: () => setMessage(aimHint(), "info"),
    onClear: celebrateClear,
    onLand: (plan, clears) => sound.play("land", clears),
    // a pop sound for the first balls of a chain (and every core); then every third
    onPop: (c, k) => (k < 10 || c.ball.core || k % 3 === 0) && sound.play("pop", k, Math.max(1, state.combo), c.ball.core),
  });
  /**
   * While we help Kais (his road taken, his ambush not yet beaten), nothing
   * else on the map: Pablo pops up instead. True when the tap was held.
   */
  function missionHolds(id) {
    const sector = L.parseStop(nextStop() || "")?.sector;
    const quest = sector !== undefined ? L.sectorLayout(sector).quest : null;
    if (!quest || progress.routes[quest.id] !== "Y" || progress.done[quest.ambush]) return false;
    if (id === nextStop() || quest.levels.includes(id) || id === quest.ambush) return false;
    playScene("missionFirst");
    return true;
  }

  const starMap = window.SlidersStarMap.createStarMap(els.mapScreen, {
    sectors: SECTORS,
    levels: L,
    branches: L.branchFor,
    levelInfo: (id) => ({ boss: L.levelShape(id).boss?.name || null, number: L.levelNumber(id, progress.routes) }),
    onPlay: (id) => {
      // the planet beyond pirates lying in wait: the flight goes on to them first
      const next = nextStop();
      const ahead = isPirate(next) && L.piratesFor(L.parseStop(next).sector, progress.routes).find((x) => x.id === next && x.anchor === id);
      if (ahead) id = next;
      return missionHolds(id) || flyThenStart(id);
    },
    onChoose: (forkId, side) => {
      // the detour side first, as always; the other side is the boss road: the detour then stays open beside it
      progress.routes[forkId] = L.DETOUR;
      if (side !== L.DETOUR) progress.routes[`${forkId}m`] = 1;
      saveProgress();
      sound.play("forge");
      // redraw the new road where it is: the map must not jump
      const scroll = els.mapScreen.querySelector(".map-scroll");
      const top = scroll.scrollTop;
      starMap.render(mapView());
      scroll.scrollTop = top;
      flyThenStart(nextStop());
    },
    onTrap: (id) => missionHolds(id) || flyThenStart(id),
    onQuest: (id) => openQuest(id),
    onShop: (id) => {
      if (shopsClosed()) return void closedSign();
      if (flying || missionHolds(id)) return;
      flying = true;
      sound.play("fly");
      starMap.flyTo(id).then(() => {
        landAt(id);
        flying = false;
        const first = !progress.visited[id];
        progress.visited[id] = true;
        saveProgress();
        if (first) openMap();
        openStation(id, first);
      });
    },
    onOutpost: (id) => {
      if (shopsClosed() && !L.BARS[id]) return void closedSign();
      if (flying || missionHolds(id)) return;
      flying = true;
      sound.play("fly");
      starMap.flyTo(id).then(() => {
        landAt(id);
        flying = false;
        if (L.BARS[id]) barArrive(id);
        else openStation(id);
      });
    },
    onAnomaly: (id) => {
      const gate = anomalyGate(L.parseStop(id).sector);
      if (flying || progress.done[id] || (gate && !progress.done[gate]) || missionHolds(id)) return;
      flying = true;
      sound.play("fly");
      starMap.flyTo(id).then(() => {
        landAt(id);
        flying = false;
        closeMap();
        startAnomaly(id);
      });
    },
    onChest: (id) => {
      if (flying || missionHolds(id)) return;
      flying = true;
      sound.play("fly");
      starMap.flyTo(id).then(() => {
        landAt(id);
        flying = false;
        openChest(id);
      });
    },
    // (pirates are not let into the shafts: the keeper remembers the last ones)
    onMine: (sector) => missionHolds(`${sector}:mine`) || (progress.sieges[sector] ? fightSiege(sector) : progress.pirateStatus ? void playScene("keeperNoPirates") : openMineSheet(sector)),
    onShip: () => openShop(),
    onParked: (id) => (id === "stranger" ? !missionHolds(STRANGER_BAR) && askLavaRaid() : id === "lavaArena" ? askArenaRaid() : null),
    onBlackPortal: () => meetAtPortal(),
    // the skull gate lit, but no rusty key aboard (sold to the merchant long ago): the bartender knows where it went
    onSkullGate: () => {
      const price = 3000;
      story({
        kicker: T`Galvaskausu vārti`,
        title: T`Vajag sarūsējušo atslēgu`,
        text: progress.sold?.key ? T`Atslēgu nopirka Tirgonis. Bārmenis to atrada viņa mantās. Atdos par ${price}.` : T`Bez sarūsējušās atslēgas vārti neatveras.`,
        yes: progress.sold?.key && progress.coins >= price ? T`Pirkt (−${price})` : T`Labi`,
        no: progress.sold?.key && progress.coins >= price ? T`Vēlāk` : null,
        onYes: () => {
          if (!progress.sold?.key || progress.coins < price) return;
          progress.coins -= price;
          progress.artifacts.key = 1;
          delete progress.sold.key;
          saveProgress();
          updateWallet();
          sound.play("buy");
          openMap();
        },
        onNo: () => {},
      });
    },
    onPrecinct: (id) => {
      if (flying || missionHolds(id)) return;
      flying = true;
      sound.play("fly");
      starMap.flyTo(id).then(() => {
        landAt(id);
        flying = false;
        precinctVisit(id);
      });
    },
    onArena: (id) => {
      if (flying || missionHolds(id)) return;
      if (arenaBanned()) return void playScene("rexBanned");
      flying = true;
      sound.play("fly");
      starMap.flyTo(id).then(() => {
        landAt(id);
        flying = false;
        arenaEntrance();
      });
    },
    onPortal: (id) => {
      if (missionHolds(id)) return;
      if (flying) return;
      flying = true;
      sound.play("fly");
      starMap.flyTo(id).then(() => {
        landAt(id);
        flying = false;
        enterRealm(L.parseStop(id).sector);
      });
    },
  });

  // ---------- space mines ----------

  const mineKey = (sector, spot) => `${sector}:${spot}`;

  function formatWait(ms) {
    const min = Math.ceil(ms / 60000);
    return min >= 60 ? T`${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min` : `${min} min`;
  }

  /**
   * A sector's mine (open once its first trap is broken, from sector 2 on):
   * its three shafts with their clocks, and the crystal's charge: ten runs
   * in all, whichever shafts they are dug in.
   */
  function mineInfo(sector) {
    const open = sector >= L.MINES_FROM && Boolean(progress.done[`${sector}:t1`]);
    const now = Date.now();
    const used = L.MINE_SPOTS.reduce((n, spot) => n + (progress.mineUsed[mineKey(sector, spot.id)] || 0), 0);
    const charge = Math.max(0, L.CRYSTAL_RUNS - used);
    const spots = L.MINE_SPOTS.map((spot) => {
      const readyIn = Math.max(0, (progress.mineSpots[mineKey(sector, spot.id)] || 0) - now);
      return { id: spot.id, name: spot.name, open: true, left: charge, readyIn, wait: formatWait(readyIn) };
    });
    return { open, spots, charge, full: L.CRYSTAL_RUNS, sieged: Boolean(progress.sieges[sector]) };
  }

  /** Are there pirates left in the sector (any of its bases still standing)? */
  function piratesActive(sector) {
    return L.piratesFor(sector, progress.routes).some((x) => !progress.done[x.base]);
  }

  /**
   * After a level: while a sector still has pirate bases, its mine may be
   * besieged (three ships close round it), likelier when its shafts are ready
   * and waiting. True when it happened (the story waits for it).
   */
  /** Levels to play after a siege is driven off before the pirates may come again. */
  const SIEGE_REST = 4;
  function maybeSiege() {
    if (storyFlight) return false;
    const sector = L.parseStop(nextStop() || "")?.sector;
    if (sector === undefined) return false;
    const info = mineInfo(sector);
    if (!info.open || info.sieged || !piratesActive(sector)) return false;
    // not before every shaft has been worked at least once
    if (!L.MINE_SPOTS.every((spot) => (progress.mineRuns[mineKey(sector, spot.id)] || 0) > 0)) return false;
    // and not right after they were driven off
    const freedAt = (progress.siegeFreed || {})[sector];
    if (freedAt !== undefined && Object.keys(progress.done).length - freedAt < SIEGE_REST) return false;
    const ready = info.charge > 0 && info.spots.some((sp) => sp.readyIn <= 0);
    if (Math.random() >= (ready ? 0.35 : 0.15)) return false;
    progress.sieges[sector] = true;
    progress.siegeAt = { ...(progress.siegeAt || {}), [sector]: Object.keys(progress.done).length };
    saveProgress();
    afterTally()
      .then(() => {
        // the map is drawn again with the ships flying in round the mine, and the camera goes there
        const scroll = els.mapScreen.querySelector(".map-scroll");
        const top = scroll ? scroll.scrollTop : 0;
        starMap.render(mapView({ siege: sector }));
        if (scroll) scroll.scrollTop = top;
        starMap.focusMine(sector);
        sound.play("bossWall");
        return wait(900);
      })
      .then(() => playScene((progress.siegeCount || {})[sector] > 1 ? "mineSiegedAgain" : "mineSieged"));
    progress.siegeCount = { ...(progress.siegeCount || {}), [sector]: ((progress.siegeCount || {})[sector] || 0) + 1 };
    saveProgress();
    return true;
  }

  /**
   * The freed lava ship stands by the bar. Tap it: take it by force? Yes, and
   * there is a hard fight with its captain; won, we are pirates (the garage
   * says so, and the border guard will not have us back).
   */
  const LAVA_RAID = "2:lr";
  function askLavaRaid() {
    if (flying || progress.ships.includes("stranger")) return;
    story({
      kicker: T`Svešzemnieka kuģis`,
      title: T`Uguns Šķēps`,
      text: progress.pirateStatus ? T`Kuģis stāv pie bāra, kapteinis iekšā. Uzbrukt un paņemt to sev?` : T`Kuģis stāv pie bāra, kapteinis iekšā. Uzbrukt un paņemt to sev? Tad mēs būsim pirāti.`,
      art: STRANGER_SHIP,
      wide: true,
      yes: T`Uzbrukt`,
      no: T`Nē`,
      onYes: () => {
        flying = true;
        sound.play("fly");
        starMap.flyTo(STRANGER_BAR).then(async () => {
          landAt(STRANGER_BAR);
          flying = false;
          await playScene("lavaRaidStart", { once: true });
          closeMap();
          startPirate(LAVA_RAID);
        });
      },
    });
  }

  // ---------- the receiver: a new sector's black anomaly ----------

  /** The sector whose black anomaly the receiver should pick up now (its first planet won), or null. */
  function radioDue() {
    if (artLevel("receiver") <= 0) return null;
    // the sector the ship is in: back in an old one (replaying a level there), or the road ahead
    const next = nextStop();
    const here = [offRoad, next].filter(Boolean).map((id) => L.parseStop(id)?.sector);
    for (const s of here) {
      if (s === null || s === undefined) continue;
      const a = L.anomalyFor(s);
      // it crackles once the anomaly can be reached: the level that opens its way is won
      const gate = anomalyGate(s) || a?.from;
      if (!a || (progress.radio || {})[s] || progress.done[a.id] || !progress.done[gate]) continue;
      return s;
    }
    return null;
  }

  /** The receiver pops up over the map, shakes and crackles with strange sounds, then fades. */
  async function radioCall() {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const box = document.createElement("div");
    box.className = "radio-call";
    const img = L.artifactImg("receiver", 1);
    box.innerHTML = `<i class="radio-waves" aria-hidden="true"></i>${img ? `<img alt="" src="${img}" />` : ""}<b></b>`;
    box.querySelector("b").textContent = T`Kšš… kšš…`;
    document.body.appendChild(box);
    sound.play("radio");
    await wait(reduce ? 900 : 2700);
    box.classList.add("out");
    await wait(400);
    box.remove();
  }

  // ---------- sectors 6–10: the king, the last diamond, the monster, the end ----------

  /** Sector 6: the king takes it all: coins, gems, the hold, every ship but the old rattler (Bea gives it back in sector 8). */
  function kingTakesAll(lines) {
    progress.kingTook = { coins: progress.coins, gems: progress.gems, stock: { ...progress.stock }, ships: [...progress.ships], ship: progress.ship };
    lines.push([T`Monētas`, `−${progress.coins}`, "bad"], [T`Dimanti`, `−${progress.gems}`, "bad"]);
    const lostShips = progress.ships.filter((x) => x !== FIRST_SHIP).length;
    if (lostShips) lines.push([T`Kuģi`, `−${lostShips}`, "bad"]);
    lines.push([T`Palika`, T`vecais Grabulis`]);
    progress.coins = 0;
    progress.gems = 0;
    progress.stock = { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 };
    progress.ships = [FIRST_SHIP];
    progress.ship = FIRST_SHIP;
    saveProgress();
    updateWallet();
    updateBank();
  }
  /**
   * The king's base, lost (it cannot be won): as its time runs out the room
   * grows darker and darker; at the end every light goes out. Five seconds of
   * full night. Then, on the black, the old rattler, and Pablo's voice: the
   * crew comes to like at the very start of the game. The dark lifts, the
   * rattler stands on the map, and on we go.
   */
  async function kingNight() {
    const id = stopId;
    progress.done[id] = true;
    kingTakesAll([]);
    const night = kingDusk(true);
    night.classList.add("night");
    sound.play("lose");
    await wait(5000);
    const ship = document.createElement("img");
    ship.className = "night-ship";
    ship.alt = "";
    // (seen from above, as if we were looking down on it in the dark)
    ship.src = (SHIP_ART[FIRST_SHIP] || {}).top || (SHIP_ART[FIRST_SHIP] || {}).art || "";
    night.appendChild(ship);
    await wait(2200);
    await playScene("kingWake", { once: true });
    // and in the dark, for a moment, the light girl: three words, and gone
    await playScene(progress.seen["scene:goddessTrap1"] ? "goddessCallAgain" : "goddessCall", { once: true });
    openMap();
    night.classList.add("lift");
    await wait(1800);
    night.remove();
  }
  /** The king's base: the room darkens as its time runs out (an overlay; opacity only, cheap). */
  function kingDusk(make = false) {
    let el = document.querySelector(".king-dusk");
    if (!el && make) {
      el = document.createElement("div");
      el.className = "king-dusk";
      document.body.appendChild(el);
    }
    return el;
  }
  /** Sector 8: Bea hands back all the king took (on top of what we have earned since). */
  /** What Bea gave back, shown after her scene: the ships' pictures, the diamonds, the coins. */
  let beaBack = null;
  function showBeaBack() {
    const t = beaBack;
    beaBack = null;
    if (!t) return Promise.resolve();
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "bea-back";
      const ships = t.ships.map((id) => `<figure><img alt="" src="${SHIP_ART[id]?.art || ""}" /><figcaption></figcaption></figure>`).join("");
      box.innerHTML = `<div class="bea-back-card"><b></b><div class="bea-ships">${ships}</div><p class="bea-loot"><span><svg aria-hidden="true"><use href="#i-coin"/></svg>+${t.coins}</span>${t.gems ? `<span><svg aria-hidden="true"><use href="#i-gem"/></svg>+${t.gems}</span>` : ""}</p><button class="btn primary" type="button"></button></div>`;
      box.querySelector("b").textContent = T`Bea atdod visu`;
      box.querySelectorAll("figcaption").forEach((c, k) => (c.textContent = shipName(t.ships[k])));
      box.querySelector("button").textContent = T`Lieliski`;
      document.body.appendChild(box);
      sound.play("coin");
      box.querySelector("button").addEventListener("click", () => {
        box.remove();
        done();
      });
    });
  }
  function beaGivesBack() {
    const t = progress.kingTook;
    if (!t) return [];
    progress.coins += t.coins;
    progress.gems += t.gems;
    for (const k of STOCK_TYPES) progress.stock[k] = Math.max(progress.stock[k] || 0, t.stock[k] || 0);
    for (const sh of t.ships) if (!progress.ships.includes(sh)) progress.ships.push(sh);
    // (ours again, not new: no "fly with it?" for each one)
    progress.shipsSeen = [...new Set([...(progress.shipsSeen || []), ...t.ships])];
    progress.ship = t.ship;
    progress.kingTook = null;
    beaBack = t;
    updateWallet();
    updateBank();
    return [[T`Bea atdod`, `+${t.coins}`, "coin"], [T`Dimanti`, `+${t.gems}`, "gem"], [T`Kuģi`, T`atkal garāžā`, "perfect"]];
  }
  /** Sector 7: the third black diamond is ours… until a black ship takes them all on the way. */
  async function diamondsStolen() {
    storyFlight = true;
    await afterTally();
    await playScene("diamond3", { once: true });
    // a black ship without a flag: no fight to be had, three shots and it is over
    sound.play("pirates");
    await playScene("diamondRaid", { once: true });
    await starMap.playBlackRaid(SHIP_ART.black.top, {
      onShot: () => {
        sound.play("bossHit");
      },
    });
    sound.play("bossWall");
    progress.diamonds = { ...progress.diamonds, found: 0, stage: "stolen" };
    progress.artifacts.blackDiamond = 0;
    saveProgress();
    await playScene("diamondsGone", { once: true });
    await playScene("newSignal", { once: true });
    storyFlight = false;
    mapFx.reveal = [BLACK_PORTAL];
    openMap();
  }
  /** Where the ship stands now on the map (for the black ship's swoop). */
  const stops0 = () => offRoad || shipStop(nextStop());
  /** The new black portal (sector 7) the receiver leads to: the merchant waits there. */
  /**
   * The merchant has fled (sector 7): his shops and outposts stand shut, grey,
   * for the rest of that sector; from sector 8 the bartender keeps them.
   */
  const shopsClosed = () => Boolean(progress.merchantGone) && !progress.done["6:boss"];
  function closedSign() {
    sound.play("refuse");
    openMap({ title: T`Tehnisku iemeslu dēļ — slēgts`, lines: [] });
  }
  /** The merchant in his own room: every second move a word from behind his putty (angrier once light hit him). */
  const MERCHANT_BARKS = [T`Mans kuģis! Mana tumsa!`, T`Kaķi neprot lidot. Kaķi krīt.`, T`Vēl viena melnā. Par atlaidi.`, T`Zivs būs vakariņās.`, T`Tumsa vienmēr uzvar. Tā ir lētāka.`, T`Jūs man esat parādā. Visu.`];
  const MERCHANT_ANGRY = [T`Gaisma?! Kā jūs uzdrīkstaties!`, T`Tas bija mans labākais melnums!`, T`Nu viss. Tagad nopietni.`];
  let merchantMoves = 0;
  let barkState = null;
  function merchantBark() {
    if (!state || state.status !== "playing" || L.parseStop(stopId || "")?.kind !== "merchantFight") return;
    if (barkState !== state) (barkState = state), (merchantMoves = 0);
    merchantMoves += 1;
    if (merchantMoves % 2) return;
    const angry = Boolean(state.blackShots?.light);
    const list = angry ? MERCHANT_ANGRY : MERCHANT_BARKS;
    const line = list[Math.floor(Math.random() * list.length)];
    document.querySelector(".foe-bark")?.remove();
    const box = document.createElement("div");
    box.className = `foe-bark${angry ? " angry" : ""}`;
    box.innerHTML = `<img alt="" src="assets/cast/${angry ? "merchant-shock" : "merchant-fight"}.webp" /><b></b>`;
    box.querySelector("b").textContent = line;
    document.body.appendChild(box);
    setTimeout(() => box.classList.add("out"), 2400);
    setTimeout(() => box.remove(), 2800);
  }

  /**
   * Sector 9's skull gate: once the ship is in the sector, five pedestals
   * round a locked gate. Each black skull from a fallen pirate base lights
   * one of them through a hard room of its own; all five lit, the rusty key
   * opens the gate, and behind it waits the Flying Dutchman (its guard first).
   */
  const SKULL_SECTOR = 8;
  const SKULL_ROOMS = [1, 2, 3, 4, 5].map((k) => `${SKULL_SECTOR}:sk${k}`);
  const SKULL_GATE = `${SKULL_SECTOR}:sg`;
  function skullGateInfo() {
    const here = Object.keys(progress.done).some((id) => L.parseStop(id)?.sector === SKULL_SECTOR) || L.parseStop(nextStop() || "")?.sector >= SKULL_SECTOR;
    if (!here) return null;
    // (it stands at the end of a fork's detour: reached once a branch of that fork has been flown)
    const fork = L.sectorLayout(SKULL_SECTOR).forks.find((f) => f.skull);
    const reached = !fork || progress.done[fork.L[fork.L.length - 1]] || progress.done[fork.R[fork.R.length - 1]];
    const skulls = progress.skulls || 0;
    const rooms = SKULL_ROOMS.map((id, k) => ({ id, done: Boolean(progress.done[id]), open: Boolean(reached) && k < skulls }));
    const lit = rooms.every((r) => r.done);
    return { id: SKULL_GATE, rooms, lit, reached: Boolean(reached), key: artLevel("key") > 0, done: Boolean(progress.done[SKULL_GATE]), ship: SHIP_ART.legend.top };
  }
  const BLACK_PORTAL = "6:bp";
  const PORTAL_ROOMS = ["6:dg1", "6:dg2", "6:dg3"];
  const PORTAL_CORE = "6:dc";
  const MERCHANT_FIGHT = "6:mf";
  /** What waits at the black portal now (for the map): the rooms in turn, then its heart, then the merchant. */
  function portalInfo() {
    const stage = progress.diamonds?.stage;
    if (!["stolen", "portal", "done"].includes(stage)) return null;
    const rooms = PORTAL_ROOMS.map((id) => ({ id, done: Boolean(progress.done[id]) }));
    const next = stage === "portal" ? rooms.find((r) => !r.done)?.id || (!progress.done[PORTAL_CORE] ? PORTAL_CORE : !progress.done[MERCHANT_FIGHT] ? MERCHANT_FIGHT : null) : null;
    return { id: BLACK_PORTAL, met: stage !== "stolen", stage, rooms, next, core: PORTAL_CORE, fight: MERCHANT_FIGHT, coreDone: Boolean(progress.done[PORTAL_CORE]), fightDone: Boolean(progress.done[MERCHANT_FIGHT]) };
  }
  function meetAtPortal() {
    if (flying || progress.diamonds?.stage !== "stolen") return;
    flying = true;
    sound.play("fly");
    starMap.flyTo(BLACK_PORTAL).then(async () => {
      landAt(BLACK_PORTAL);
      flying = false;
      await playScene("portalMeet", { once: true });
      progress.diamonds = { ...progress.diamonds, stage: "portal" };
      saveProgress();
      // the three diamond rooms come out round the portal
      mapFx.reveal = PORTAL_ROOMS.slice();
      openMap({ title: T`Tirgoņa darbs`, lines: [[T`Trīs dimantu istabas`, T`noturiet ķiti no dimanta`, "perfect"], [T`Samaksa`, T`"divkārša"`]] });
    });
  }

  // ---------- sector 5: the galactic police, the old maps, the arena ----------

  /** The police of sector 5 together: inspector Vanillo and agent Bullis. */
  const POLICE_ART = "assets/cast/police-duo.webp";
  const POLICE_RAID_ART = "assets/cast/police-raid.webp";
  /** Entering sector 5: inspector Vanillo stops us; the bull from the border is his agent; there is a complaint. */
  // (on the first flight into the sector, after the chapter card: not straight after the boss before it)
  const policeDue = (id) => !progress.police && L.parseStop(id || "")?.sector === L.POLICE_SECTOR;
  function maybePolice() {
    if (storyFlight || progress.police) return false;
    storyFlight = true;
    progress.police = "stopped";
    saveProgress();
    afterTally()
      // guns out, back to back, something blows up behind them: the police have arrived
      .then(() => new Promise((go) => {
        sound.play("bossWall");
        story({ kicker: T`Galaktiskā policija`, title: T`Rokas augšā!`, text: T`Ķepas arī.`, art: POLICE_RAID_ART, wide: true, yes: T`Labi, labi…`, onYes: go });
      }))
      .then(() => playScene("policeStop", { once: true }))
      .then(() => playScene(progress.pirateStatus ? "policeTheft" : "policeWhy", { once: true }))
      .then(() => playScene("policeMaps", { once: true }))
      .then(() => {
        storyFlight = false;
        // the arena shows; the old maps are in the merchant's shop now
        progress.oldMapsGiven = false;
        saveProgress();
        openMap();
      });
    return true;
  }
  /** The arena: reached by the road (past both forks, once the long road after them begins); hidden until then. */
  function arenaReached() {
    const sector = L.POLICE_SECTOR;
    if (!progress.police) return false;
    const t0 = L.sectorLayout(sector).tail[0];
    if (!t0) return false;
    // (only once the road's level beside it is won: no flying to it past unplayed levels)
    return Boolean(progress.done[t0] || progress.gladiator);
  }
  /** At the sector's end: pay the fine (if the coins are there), or stay. Resolves true once paid. */
  /** Where the police wait: the last numbered level before the sector-5 boss (an old save that
   *  already passed it is stopped at the boss itself), so the boss fight has only the villain. */
  function policeGate(id) {
    if (progress.police !== "stopped" || bypassTaken()) return false;
    const boss = `${L.POLICE_SECTOR}:boss`;
    const stops = L.playOrder(L.POLICE_SECTOR, progress.routes).stops;
    let gate = null;
    for (let i = stops.indexOf(boss) - 1; i >= 0; i--) if (L.levelNumber(stops[i], progress.routes)) { gate = stops[i]; break; }
    if (!gate || progress.done[gate]) return id === boss;
    return id === gate;
  }

  function askPolice() {
    const fine = L.POLICE_FINE;
    return new Promise((done) => {
      if (progress.coins < fine) {
        playScene("policeShort").then(() => {
          setMessage(T`Policijai vajag ${fine}, tev ir ${progress.coins}. Lādes un arēna palīdzēs.`, "bad");
          done(false);
          // (and if those are spent: Rex has a way)
          if (!L.OLD_CHESTS.every((c) => progress.done[c.id]) && progress.coins >= Math.min(...L.ARENA_FOES.map(arenaPay))) return;
          setTimeout(() => policeRescue(), 600);
        });
        return;
      }
      story({
        kicker: T`Galaktiskā policija`,
        title: T`Sods: ${fine}`,
        text: T`Inspektors Vanillo un aģents Bullis gaida pie izejas. Samaksāt sodu un lidot tālāk?`,
        art: POLICE_ART,
        wide: true,
        yes: T`Samaksāt`,
        no: T`Vēlāk`,
        onYes: async () => {
          await stealFx(fine, 0);
          progress.coins -= fine;
          progress.police = "paid";
          saveProgress();
          updateWallet();
          els.mapCoin.textContent = String(progress.coins);
          // (with Āmurs's money in hand the police are suspicious)
          if (progress.sharkJob === "done") await playScene("policeSuspect", { once: true });
          await playScene("policePaid", { once: true });
          done(true);
        },
        onNo: () => done(false),
      });
    });
  }

  /** The arena's fighters: who, how strong, what a fight is for (the same stake every time). */
  // small ships are not let in: only the heavy breaker or the light ship
  const ARENA_SHIPS = ["breaker", L.LIGHT_SHIP, "stars", "maximus"];
  const ARENA_SHIP_NOTE = () => T`Arēnā ielaiž tikai lielus kuģus: Lauzēju vai Gaismas kuģi. Nomaini kuģi garāžā.`;
  /** A fighter by his place in the lobby ("rex" is the arena's owner). */
  /** The training: the bar's robot plays without money and explains everything as it happens. */
  const ARENA_TRAINER = { who: "bartender", pose: "polish", lose: "shake", win: "cheers", skill: 0, pay: 0, think: 2.2, training: true };
  const foeAt = (k) => (k === "train" ? ARENA_TRAINER : k === "rex" ? L.ARENA_BOSS : typeof k === "string" && k.startsWith("g:") ? L.ARENA_GLADIATORS.find((g) => g.who === k.slice(2)) : L.ARENA_FOES[k]);
  /**
   * The gladiators who have come to the arena so far (only once we are its
   * champion): each joins after his own part of the story.
   */
  const GLADIATOR_JOINS = {
    king: () => Boolean(progress.done["7:mo"]), // freed from under the monster
    agent: () => Boolean(progress.done[`${L.POLICE_SECTOR}:boss`]), // the police sector behind us
    parrot: () => Boolean(progress.done[`${L.POLICE_SECTOR}:boss`]),
    kaija: () => Boolean(progress.done[JAIL]), // out of the pirates' jail
    stranger: () => Boolean(progress.seen["scene:shipBack"]), // his ship given back
  };
  // (the pirate king only once unmasked: in the arena it is always Bea, never the mask)
  const gladiatorsHere = () => (progress.gladiator ? L.ARENA_GLADIATORS.filter((g) => GLADIATOR_JOINS[g.who]?.() || (g.who !== "king" && (progress.pathGladiators || []).includes(g.who))) : []);
  /** Who is seen for a fighter: the one really in the ship (Bea for the king's galleon). */
  const foeSeen = (foe) => foe.fighter || foe;
  const gladiatorBeaten = (g) => ((progress.arenaWins || {})[g.who] || 0) >= 1;
  /** Rex comes out once all three have been beaten ARENA_TICKS times each. */
  const rexOpen = () => L.ARENA_FOES.every((f) => ((progress.arenaWins || {})[f.who] || 0) >= ARENA_TICKS);
  /** The arena's lobby: the three fighters, the stake each one plays for, and our record. */
  /** Rex's T-blast, sold at the arena to gladiators. */
  const TBLAST_PRICE = 300;
  /** Each fighter must be beaten this many times (the ticks by his name). */
  const ARENA_TICKS = 3;
  /** The tick the last loss took back ({who, j}), shown fading once in the lobby. */
  let tickLost = null;
  /** At most this many steps sharper for a fighter played again and again. */
  const ARENA_BOOST_MAX = 5;
  /**
   * Into the arena, slowly: the screen goes dark, the crowd roars, the
   * arena fades in. The first visit of a day, Rex himself greets us; then
   * the fighters line up.
   */
  function arenaEntrance() {
    const veil = document.createElement("div");
    veil.className = "arena-veil";
    document.body.appendChild(veil);
    sound.play("bossWall");
    const today = new Date().toDateString();
    const greet = progress.arenaGreetDay !== today;
    setTimeout(async () => {
      // back in his arena after we stole the Fire Spear: he can't believe his eyes (once)
      const dream = progress.rexDebt && !progress.seen["scene:rexDream"];
      // in a ship the arena won't let in: Rex has his say (and, with no heavy ship bought yet, where to find one)
      if (!dream && !true /* (any ship flies into the arena now) */) {
        veil.classList.add("lift");
        await playScene(progress.ships.some((x) => ARENA_SHIPS.includes(x)) ? "rexJunkShip" : "rexJunkShipShop");
      } else if (progress.gladiator && !dream) {
        veil.classList.add("lift");
        ovation();
        await playScene("arenaGladWelcome");
      } else if (greet || dream) {
        progress.arenaGreetDay = today;
        saveProgress();
        veil.classList.add("lift");
        await playScene(dream ? "rexDream" : progress.seen["scene:arenaWelcome"] ? "arenaWelcomeBack" : "arenaWelcome");
      }
      openArenaSheet();
      els.arenaSheet.classList.add("entering");
      veil.classList.add("out");
      setTimeout(() => {
        veil.remove();
        els.arenaSheet.classList.remove("entering");
        // the very first time in: the bartender asks straight out (nobody finds the corner on his own)
        if (!progress.arenaTrained && !progress.arenaTrainSkip && !progress.arenaTrainAsked && !els.arenaSheet.hidden) {
          progress.arenaTrainAsked = true;
          saveProgress();
          playScene("trainAsk").then(() =>
            story({
              kicker: T`Arēna`,
              title: T`Treniņš ar bārmeni`,
              text: T`Bez likmes. Viņš paskaidros, kā te viss notiek.`,
              art: STORY.CAST.bartender.poses.polish,
              yes: T`Trenēties`,
              no: T`Uzreiz cīnīties`,
              onYes: () => chooseFoe("train"),
              onNo: () => {
                progress.arenaTrainSkip = true;
                saveProgress();
                openArenaSheet();
              },
            }),
          );
        }
      }, 1600);
    }, 900);
  }
  $("arenaTrainTop").addEventListener("click", () => chooseFoe("train"));
  function openArenaSheet() {
    // (the arena's owner: its day's takings)
    if (progress.arenaOwner && progress.arenaPaidDay !== adChestToday()) {
      progress.arenaPaidDay = adChestToday();
      progress.coins += ARENA_OWNER_DAILY;
      saveProgress();
      updateWallet();
      setMessage(T`Arēnas ienākumi: +${ARENA_OWNER_DAILY} monētas.`, "good");
    } else setTimeout(rexDeal, 600);
    const list = els.arenaList;
    list.innerHTML = "";
    // our coins, big at the top: what we can stake
    $("arenaPurse").textContent = String(progress.coins);
    const shipOk = true /* (any ship flies into the arena now) */;
    els.arenaNote.textContent = shipOk ? "" : ARENA_SHIP_NOTE();
    const rows = rexOpen() ? [...L.ARENA_FOES.map((f, k) => [f, k]), [L.ARENA_BOSS, "rex"], ...gladiatorsHere().map((g) => [g, `g:${g.who}`])] : L.ARENA_FOES.map((f, k) => [f, k]);
    // broke, the police waiting, Rex's bypass open: the way out right here, big
    els.arenaSheet.querySelector(".arena-bypass")?.remove();
    const byNext = progress.bypassShown && !bypassTaken() && progress.police === "stopped" ? L.bypassIds(L.POLICE_SECTOR).find((x) => !progress.done[x]) : null;
    if (byNext && progress.coins < Math.min(...L.ARENA_FOES.map(arenaPay))) {
      const by = document.createElement("button");
      by.type = "button";
      by.className = "arena-bonus arena-bypass";
      by.innerHTML = `<img alt="" src="${STORY.CAST.rex.poses.sly}" /><span></span><b>→</b>`;
      by.querySelector("span").textContent = T`Naudas nav? Rex apvedceļš: garām policijai`;
      by.addEventListener("click", () => {
        els.arenaSheet.hidden = true;
        flyThenStart(byNext);
      });
      list.before(by);
    }
    // the training: the round robot face, top right; glowing until tried once
    // (and a finger on it, beside the word, until it is tried or a real fighter is picked instead)
    const trainNew = !progress.arenaTrained && !progress.arenaTrainSkip;
    $("arenaTrainTop").classList.toggle("fresh", trainNew);
    els.arenaSheet.querySelector(".train-finger")?.remove();
    if (trainNew) {
      const f = document.createElement("div");
      f.className = "train-finger";
      f.innerHTML = `<span class="coach-hand">${HAND_SVG}</span><b></b>`;
      f.querySelector("b").textContent = T`Treniņš`;
      $("arenaTrainTop").after(f);
    }
    rows.forEach(([foe, k]) => {
      const who = STORY.CAST[foeSeen(foe).who];
      const wins = (progress.arenaWins || {})[foe.who] || 0;
      const pay = arenaPay(foe);
      const row = document.createElement("button");
      row.type = "button";
      row.className = `arena-foe${foe.boss ? " boss" : ""}${foe.gladiator ? ` gladiator${gladiatorBeaten(foe) ? " beaten" : " fresh"}` : ""}`;
      row.innerHTML = `<img alt="" src="${who.poses[foeSeen(foe).pose]}" /><span><b></b><em></em></span><strong></strong>`;
      row.style.setProperty("--k", String(typeof k === "number" ? k : 3));
      row.querySelector("b").textContent = T(who.name);
      const lv = arenaLevelOf(foe);
      const again = progress.arenaStreak && progress.arenaStreak.who === foe.who ? Math.min(ARENA_BOOST_MAX, progress.arenaStreak.n) : 0;
      row.querySelector("em").textContent = (foe.boss ? T`Arēnas saimnieks` : foe.gladiator ? (gladiatorBeaten(foe) ? T`Gladiators ✓` : T`Jauns gladiators!`) : "★".repeat(foe.skill + 1)) + (again ? T` ↑${again}` : "") + T` · likme ${pay}` + (wins > ARENA_TICKS ? T` · uzvarēts ${wins}×` : "");
      row.querySelector("strong").textContent = `+${arenaPrize(foe)}`;
      // three ticks per fighter: each one beaten three times (the arena's owner waits after all nine)
      const ticks = document.createElement("i");
      // (Rex and the gladiators too: three wins each make the gladiator's title)
      ticks.className = "arena-ticks";
      for (let j = 0; j < ARENA_TICKS; j++) {
        const t = document.createElement("u");
        if (j < wins) t.className = "on";
        // (the tick a loss just took: it fades out before our eyes)
        else if (tickLost && tickLost.who === foe.who && tickLost.j === j) t.className = "gone";
        ticks.appendChild(t);
      }
      row.querySelector("span").appendChild(ticks);
      // the stake is as much as the prize: not enough coins, no fight
      if (progress.coins < pay || !shipOk) {
        row.classList.add("poor");
        // (greyed out: why, on the row itself)
        row.querySelector("em").textContent += !shipOk ? T` · vajag arēnas kuģi` : T` · trūkst ${pay - progress.coins}`;
      }
      row.addEventListener("click", () => chooseFoe(k));
      list.appendChild(row);
    });
    tickLost = null;
    // the debt for the Fire Spear: once we hold REX_DEBT, we may pay it (or not)
    els.arenaSheet.querySelector(".arena-debt")?.remove();
    if (progress.rexDebt && progress.coins >= L.REX_DEBT) {
      const pay = document.createElement("button");
      pay.type = "button";
      pay.className = "arena-bonus arena-debt";
      pay.innerHTML = `<img alt="" src="${STORY.CAST.rex.poses.sly}" /><span></span><b></b>`;
      pay.querySelector("span").textContent = T`Atdot Rex parādu par Uguns Šķēpu`;
      pay.querySelector("b").textContent = `-${L.REX_DEBT}`;
      pay.addEventListener("click", () => {
        if (!progress.rexDebt || progress.coins < L.REX_DEBT) return;
        progress.coins -= L.REX_DEBT;
        progress.rexDebt = false;
        saveProgress();
        updateWallet();
        sound.play("coin");
        pay.classList.add("taken");
        $("arenaPurse").textContent = String(progress.coins);
        setTimeout(() => pay.remove(), 900);
        els.arenaSheet.hidden = true;
        playScene("rexPaid", { once: true }).then(() => openArenaSheet());
      });
      list.before(pay);
    }
    // a fighter with all three ticks leaves a bonus behind, as big as his stake: one each, taken with a tap
    els.arenaSheet.querySelector(".arena-bonuses")?.remove();
    const owed = L.ARENA_FOES.filter((f) => (progress.arenaBonus || {})[f.who] === "ready");
    if (owed.length) {
      const box = document.createElement("div");
      box.className = "arena-bonuses";
      for (const f of owed) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "arena-bonus";
        const amount = arenaPay(f);
        btn.innerHTML = `<img alt="" src="${STORY.CAST[f.who].poses[f.win || f.pose]}" /><span></span><b></b>`;
        btn.querySelector("span").textContent = T`Bonuss par 3 ķekšiem: ${T(STORY.CAST[f.who].name)}`;
        btn.querySelector("b").textContent = `+${amount}`;
        btn.addEventListener("click", () => {
          if ((progress.arenaBonus || {})[f.who] !== "ready") return;
          progress.arenaBonus = { ...progress.arenaBonus, [f.who]: "taken" };
          progress.coins += amount;
          saveProgress();
          sound.play("win");
          btn.classList.add("taken");
          $("arenaPurse").textContent = String(progress.coins);
          updateHud();
          setTimeout(() => btn.remove(), 900);
        });
        box.appendChild(btn);
      }
      list.before(box);
    }
    // not yet: the owner's place waits, a shadow, with what it takes
    // (not yet: no name, no face, only a question mark)
    if (!rexOpen()) {
      const row = document.createElement("div");
      row.className = "arena-foe mystery locked";
      row.style.setProperty("--k", "3");
      row.innerHTML = `<i class="mystery-q">?</i><span><b>???</b><em></em></span>`;
      row.querySelector("em").textContent = T`3 ķekši katram. Zaudējums vienu atņem.`;
      list.appendChild(row);
    } else if (!progress.seen["scene:rexChallenge"]) playScene("rexChallenge", { once: true });
    // one record for the arena: the most points in a fight (the game is the same, only the fighters differ)
    let rec = els.arenaSheet.querySelector(".arena-record");
    if (!rec) {
      rec = document.createElement("p");
      rec.className = "arena-record";
      list.after(rec);
    }
    rec.textContent = progress.arenaRecord ? T`Rekords: ${progress.arenaRecord} punkti` : T`Rekorda vēl nav`;
    // a gladiator may buy Rex's own ball here (it goes aboard whichever of our ships carries it: Maximus)
    els.arenaSheet.querySelector(".arena-shop")?.remove();
    if (progress.gladiator) {
      const shop = document.createElement("button");
      shop.type = "button";
      shop.className = "arena-shop";
      const home = specialHome("tblast");
      shop.innerHTML = `<svg aria-hidden="true"><use href="#i-tblast"/></svg><span><b></b><em></em></span><strong></strong>`;
      shop.querySelector("b").textContent = T`Rex T-sprādziens`;
      shop.querySelector("em").textContent = home.ship ? (home.room ? T`Uz arsenālu: ${shipName(home.ship)}` : T`Krātuve pilna`) : T`Vajag kuģi, kas to ved`;
      shop.querySelector("strong").textContent = String(TBLAST_PRICE);
      if (!home.room || progress.coins < TBLAST_PRICE) shop.classList.add("poor");
      shop.addEventListener("click", () => {
        const h = specialHome("tblast");
        if (!h.ship || !h.room || progress.coins < TBLAST_PRICE) return void sound.play("refuse");
        progress.coins -= TBLAST_PRICE;
        stowSpecial("tblast", 1, h.ship);
        saveProgress();
        updateWallet();
        sound.play("buy");
        openArenaSheet();
      });
      rec.after(shop);
    }
    els.arenaSheet.hidden = false;
    sound.duck(true);
  }

  /**
   * An arena match (see ARENA in levels.js): Brūss and the fighter take turns
   * on one field, five rounds. A turn goes on while the shooter blows something
   * up; three shots that blow up nothing (or the turn's own half minute) end it.
   * Nothing comes from the hold; a big group (4+) puts a rainbow in the
   * shooter's slot, another one while it waits makes it a nova, then a laser.
   */
  let arena = null;
  let quietMapOnce = false; // the next map opening skips its calls and reminders
  /** The stake (and the prize) of a fight: the same every time. */
  function arenaPay(foe) {
    return foe.pay;
  }
  /** The prize: the stake's worth, for everyone (Rex too, again and again). */
  function arenaPrize(foe) {
    // (gladiators: every one of them beaten, a quarter more)
    return hasStatus("gladiators") ? Math.round(foe.pay * 1.25) : foe.pay;
  }
  /** (fighters no longer grow stronger as they are beaten: each stays as he is) */
  const arenaLevelOf = () => 0;
  const NO_STOCK = { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 };
  /** A fighter chosen: the stake on the table, then face to face, like the old fighting games. */
  function chooseFoe(k) {
    // a real fighter picked instead of the training: the finger is gone for good
    if (k !== "train" && !progress.arenaTrainSkip) {
      progress.arenaTrainSkip = true;
      saveProgress();
    }
    if (k === "train") {
      els.arenaSheet.hidden = true;
      return void versusScreen(ARENA_TRAINER, "train").then(() => startArena("train"));
    }
    const foe = foeAt(k);
    const stake = arenaPay(foe);
    if (!true /* (any ship flies into the arena now) */) {
      sound.play("refuse");
      els.arenaNote.textContent = ARENA_SHIP_NOTE();
      return;
    }
    if (progress.coins < stake) {
      sound.play("refuse");
      els.arenaNote.textContent = T`Likmei vajag ${stake} monētas.`;
      return;
    }
    els.arenaSheet.hidden = true;
    // coins found again after saying no to Āmurs: once they are lost again, he calls once more
    if (progress.sharkJob === "refused") progress.sharkRearm = true;
    versusScreen(foe, stake).then(() => startArena(k));
  }
  function versusScreen(foe, stake) {
    return new Promise((done) => {
      const box = document.createElement("div");
      // (Rex is big: he fills more of the screen)
      box.className = `arena-vs${foe.boss ? " boss" : ""}`;
      box.innerHTML = `<div class="vs-side me"><img alt="" /><b></b><em></em></div><strong class="vs-mark">VS</strong><div class="vs-side foe"><img alt="" /><b></b><em></em></div><p class="vs-go"></p>`;
      const [me, them] = box.querySelectorAll(".vs-side");
      me.querySelector("img").src = STORY.CAST.bruss.poses.sly;
      me.querySelector("b").textContent = T`Brūss`;
      const duel = stake === "duel";
      me.querySelector("em").textContent = stake === "train" ? T`Treniņš` : duel ? T`${L.ARENA.rounds} raundi` : stake === null ? T`Likme: Uguns Šķēps` : T`Likme ${stake}`;
      them.querySelector("img").src = STORY.CAST[foeSeen(foe).who].poses[foeSeen(foe).win];
      them.querySelector("b").textContent = T(STORY.CAST[foeSeen(foe).who].name);
      them.querySelector("em").textContent = stake === "train" ? T`Bez likmes` : duel ? T`${L.ARENA.misses} garām gājienā` : stake === null ? T`Likme ${L.HEIST_PAY}` : T`Likme ${stake}`;
      box.querySelector(".vs-go").textContent = T`AIZIET!`;
      document.body.appendChild(box);
      sound.play("bossWall");
      setTimeout(() => sound.play("levelUp"), 2300);
      let gone = false;
      const end = () => {
        if (gone) return;
        gone = true;
        box.classList.add("out");
        setTimeout(() => (box.remove(), done()), 350);
      };
      box.addEventListener("click", end);
      setTimeout(end, 3600);
    });
  }
  function startArena(k, bet = false) {
    const foe = foeAt(k);
    // the stake goes on the table first: won, it comes back with the prize; lost, it is gone
    // (the last bet: no coins on the table, the Fire Spear is the stake)
    const training = Boolean(foe.training);
    const stake = bet || training ? 0 : arenaPay(foe);
    if (progress.coins < stake) return openArenaSheet();
    progress.coins -= stake;
    progress.arenaStaked = (progress.arenaStaked || 0) + stake;
    saveProgress();
    updateWallet();
    els.arenaSheet.hidden = true;
    closeMap();
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    mineRun = null;
    const def = L.arenaLevel(L.POLICE_SECTOR);
    stopId = def.id;
    levelStartScore = 0;
    // nothing from the hold, no capsule, no sands: the same for both
    begin(makeState({ ...def, stock: { ...NO_STOCK }, holdCap: null }));
    pendingHints = [];
    state.combo = 0;
    R.arenaPrime(state, L.ARENA.prime);
    view.sync(state);
    // beat the same fighter again and again: each win in a row makes him a little sharper (up to 5 steps);
    // a loss puts him back to zero, a draw changes nothing; another fighter, and it starts over
    const streak = !training && progress.arenaStreak && progress.arenaStreak.who === foe.who ? progress.arenaStreak.n : 0;
    if (!training) progress.arenaStreak = { who: foe.who, n: streak };
    saveProgress();
    arena = { foe, k, stake, training, told: {}, turn: "me", first: "me", rounds: training ? 2 : L.ARENA.rounds, maxMisses: L.ARENA.misses, seconds: L.ARENA.seconds, misses: L.ARENA.misses, round: 1, points: [0, 0], clock: L.ARENA.seconds, slot: [null, null], over: false, busy: true, lead: 0, boost: bet ? ARENA_BOOST_MAX + 2 : Math.min(ARENA_BOOST_MAX, streak), bet };
    document.body.classList.add("arena");
    document.body.classList.toggle("arena-boss", Boolean(foe.boss));
    els.arenaHud.hidden = false;
    // (the points start from nothing, not counted down from the last match)
    for (const pid of ["arenaMePoints", "arenaFoePoints"]) Object.assign($(pid), { _shown: 0, _to: 0, textContent: "0" });
    $("arenaFoeName").textContent = T(STORY.CAST[foe.fighter ? foe.fighter.who : foe.who].name);
    arenaFaces();
    applySector(L.POLICE_SECTOR);
    tutorial.active = false;
    timerStart = performance.now();
    updateArena();
    const a0 = arena;
    arenaCountdown(training ? T`TRENIŅŠ` : T`1. RAUNDS`)
      .then(() => trainSay("trainStart"))
      // two lost in a row before this one: he says what he thinks of it
      .then(() => (!training && !a0.duel && (progress.arenaLossRow || 0) >= 2 ? playScene("arenaStupid") : null))
      .then(() => {
        if (arena === a0 && !a0.over) a0.busy = false;
      });
  }
  /** A captain's duel on sector 6's road (its third wave is fought like the arena). */
  const isDuel = (id) => {
    const p = L.parseStop(id);
    return Boolean(p && p.kind === "pirate" && p.pirate && L.pirateCfg(p.pirate)?.kind === "duel");
  };
  /**
   * The pirates' duel: no rules. Both fire at the same time on one field,
   * whoever sees a group first takes it; no turns, no counted shots, only
   * the clock. Who has more points when it runs out wins.
   */
  const DUEL = { seconds: 40, shots: 5, perTurn: 30 };
  /** The two waves are won: the captain himself comes out, and the chaos begins. */
  let toDuelBusy = false;
  async function toDuel(id) {
    if (toDuelBusy) return;
    toDuelBusy = true;
    const p = L.parseStop(id);
    const cfg = L.pirateCfg(p.pirate);
    const who = cfg.captain === "pirate" ? "bzz" : cfg.captain;
    const foe = L.ARENA_FOES.find((f) => f.who === who) || L.ARENA_FOES[0];
    const size = state.size;
    view.callout(T`3. VILNIS`, "combo");
    sound.play("bossWall");
    await wait(900);
    view.callout(T`DUELIS!`, "lose", 200);
    await wait(1300);
    await versusScreen(foe, "duel");
    toDuelBusy = false;
    pirateId = null;
    duelOf = id;
    const def = { ...L.arenaLevel(p.sector), id, size };
    stopId = id;
    begin(makeState({ ...def, stock: { ...NO_STOCK }, holdCap: null }));
    pendingHints = [];
    state.combo = 0;
    R.arenaFill(state, L.ARENA.fill);
    R.arenaPrime(state, L.ARENA.prime);
    view.sync(state);
    // (the arena's own rules, 3 rounds of 3 misses, on the pirate's bigger field, topped up to 70% every turn;
    // we start. The chaos above waits for the last boss, the one-shot turns were too thin)
    arena = { foe, k: -1, stake: 0, turn: "me", first: "me", rounds: L.ARENA.rounds, maxMisses: L.ARENA.misses, seconds: L.ARENA.seconds, misses: L.ARENA.misses, round: 1, points: [0, 0], clock: L.ARENA.seconds, slot: [null, null], over: false, busy: true, lead: 0, boost: 0, bet: false, duel: id };
    // (its bottom button: back to the map, not "again")
    const rb = els.restartBtn.querySelector("span");
    if (rb) rb.textContent = T`Atpakaļ`;
    document.body.classList.add("arena");
    els.arenaHud.hidden = false;
    for (const pid of ["arenaMePoints", "arenaFoePoints"]) Object.assign($(pid), { _shown: 0, _to: 0, textContent: "0" });
    $("arenaFoeName").textContent = T(STORY.CAST[foe.fighter ? foe.fighter.who : foe.who].name);
    arenaFaces();
    applySector(p.sector);
    tutorial.active = false;
    timerStart = performance.now();
    updateArena();
    arenaCountdown(T`TAVS GĀJIENS`).then(() => {
      if (arena === null || arena.over) return;
      arena.busy = false;
    });
  }
  /** In the chaos the pirate fires at his own pace: Bzz slow and sloppy, Āmurs fast. */
  function chaosThinkMs(a) {
    const ms = (0.55 + Math.random() * 0.6) * a.foe.think * 1000;
    const face = $("arenaFoe");
    face.classList.add("thinking");
    setTimeout(() => face.classList.remove("thinking"), ms);
    return Math.max(700, ms);
  }
  let duelOf = null;
  /** The duel is over: the faces say who won, then the fight's usual end (the captain beaten, or "not yet"). */
  function duelBack() {
    const id = arena.duel;
    arena.over = true;
    leaveArena();
    duelOf = null;
    pirateId = null;
    progress.pirateTries[id] = (progress.pirateTries[id] || 0) + 1;
    saveProgress();
    if (state) state.status = "ended";
    openMap();
  }
  function duelEnd(a) {
    a.over = true;
    const won = a.points[0] > a.points[1];
    arenaFaces(won ? { me: "sly", foe: a.foe.lose } : { me: "sleep", foe: a.foe.win });
    view.callout(won ? T`UZVARA!` : T`ZAUDĒTS`, won ? "win" : "lose");
    sound.play(won ? "win" : "lose");
    setTimeout(() => {
      leaveArena();
      pirateId = duelOf || a.duel;
      duelOf = null;
      state.status = won ? "won" : "lost";
      showResult();
    }, 2200);
  }
  /** The faces: whoever leads is pleased, whoever trails is not (a close fight: neither). */
  const ARENA_LEAD = 150;
  const ARENA_ROUT = 800;
  /** After a shot: the faces follow the score as it stands now (not the shot), with a little jolt. */
  function arenaReact() {
    const a = arena;
    if (!a) return;
    arenaFaces();
    // only the one who shot reacts (the other one stays still: no blinking while he waits)
    for (const id of a.chaos ? ["arenaMeFace", "arenaFoeFace"] : [a.turn === "me" ? "arenaMeFace" : "arenaFoeFace"]) {
      const el = $(id);
      el.classList.remove("react");
      void el.offsetWidth;
      el.classList.add("react");
    }
  }
  function arenaFaces(mood = null) {
    const a = arena;
    if (!a) return;
    // how far ahead or behind: a close fight, a lead, or a rout
    const d = a.points[0] - a.points[1];
    const foeAngry = STORY.CAST[a.foe.who].poses.angry ? "angry" : a.foe.lose;
    const me = mood?.me || (d >= ARENA_ROUT ? "sly" : d >= ARENA_LEAD ? "sly" : d <= -ARENA_ROUT ? "angry" : d <= -ARENA_LEAD ? "grumpy" : "blank");
    const foe = mood?.foe || (d >= ARENA_ROUT ? foeAngry : d >= ARENA_LEAD ? a.foe.lose : d <= -ARENA_LEAD ? a.foe.win : a.foe.pose);
    // (a picture is set only when it changes: setting it again makes a phone redraw it, a blink)
    const put = (el, src) => {
      if (el.getAttribute("src") !== src) el.setAttribute("src", src);
    };
    put($("arenaMeFace"), STORY.CAST.bruss.poses[me] || STORY.CAST.bruss.poses.sly);
    // (who really sits in the foe's ship: the pirate king's galleon is flown by Bea; she cries when she loses)
    const f = a.foe.fighter;
    if (f) {
      // (she cries only when the whole fight is lost, at its end)
      const pose = mood?.end && foe === a.foe.lose ? f.cry || f.lose : foe === a.foe.lose || foe === foeAngry ? f.lose : foe === a.foe.win ? f.win : f.pose;
      return void put($("arenaFoeFace"), STORY.CAST[f.who].poses[pose] || STORY.CAST[f.who].poses[f.pose]);
    }
    put($("arenaFoeFace"), STORY.CAST[a.foe.who].poses[foe] || STORY.CAST[a.foe.who].poses[a.foe.pose]);
  }
  /** A short word over a fighter's head (now and then). */
  const ARENA_QUIPS = {
    me: { good: [T`Tā!`, T`Vēl.`, T`Viegli.`], bad: [T`Hm.`, T`Nākamreiz.`] },
    foe: { good: [T`HA!`, T`Redzi?`, T`Mans!`], bad: [T`Ko?!`, T`Nē, nē!`, T`Grr…`] },
  };
  function arenaQuip(side, tone) {
    if (Math.random() > 0.45) return;
    const host = $(side === "me" ? "arenaMe" : "arenaFoe");
    host.querySelector(".arena-quip")?.remove();
    const q = document.createElement("span");
    q.className = "arena-quip";
    const list = ARENA_QUIPS[side][tone];
    q.textContent = list[Math.floor(Math.random() * list.length)];
    host.appendChild(q);
    setTimeout(() => q.remove(), 1600);
  }
  /** On the screen, big: the round's name (if any), then 3, 2, 1, Aiziet! The clock waits for it. */
  function arenaCountdown(title = null) {
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "arena-count";
      document.body.appendChild(box);
      const steps = [...(title ? [title] : []), "3", "2", "1", T`AIZIET!`];
      let k = 0;
      const next = () => {
        if (k >= steps.length || !arena) {
          box.remove();
          return done();
        }
        box.innerHTML = "";
        const w = document.createElement("b");
        w.textContent = steps[k];
        w.className = k === steps.length - 1 ? "go" : title && k === 0 ? "round" : "num";
        box.appendChild(w);
        sound.play(k === steps.length - 1 ? "levelUp" : "tap");
        // one a second (the round's name a little longer), so it can be enjoyed
        const wait = title && k === 0 ? 1400 : 1000;
        k += 1;
        setTimeout(next, wait);
      };
      next();
    });
  }
  function updateArena() {
    if (!arena) return;
    const a = arena;
    // (in a match the bottom button gives up: there is no starting over)
    const rb = els.restartBtn.querySelector("span");
    if (rb && !a.duel) rb.textContent = a.over ? T`Vēlreiz` : T`Padoties`;
    countTo($("arenaMePoints"), a.points[0]);
    countTo($("arenaFoePoints"), a.points[1]);
    // the misses left: a turn ends after the last one
    const dots = (n) => "●".repeat(Math.max(0, n)) + "○".repeat(Math.max(0, a.maxMisses - n));
    // (the duel: each side's shots left, always shown)
    const shotDots = (n) => "●".repeat(Math.max(0, n)) + "○".repeat(Math.max(0, a.rounds - n));
    $("arenaMeMoves").textContent = a.shots ? shotDots(a.shots[0]) : a.turn === "me" && !a.chaos ? dots(a.misses) : "";
    $("arenaFoeMoves").textContent = a.shots ? shotDots(a.shots[1]) : a.turn === "bot" && !a.chaos ? dots(a.misses) : "";
    $("arenaMe").classList.toggle("on", a.turn === "me" || a.chaos);
    $("arenaFoe").classList.toggle("on", a.turn === "bot" || a.chaos);
    // the rounds as pips, the one being played lit
    const round = Math.min(a.round, a.rounds);
    $("arenaRound").innerHTML = `<b>${T`${round}. RAUNDS`}</b><i>${Array.from({ length: a.rounds }, (_, k) => `<u class="${k + 1 < round ? "past" : k + 1 === round ? "now" : ""}"></u>`).join("")}</i>`;
    const t = Math.max(0, Math.ceil(a.clock));
    $("arenaClockFill").style.width = `${(Math.max(0, a.clock) / a.seconds) * 100}%`;
    // the end of the turn coming: the line blinks and shakes, harder in the last seconds (and the phone ticks)
    const bar = $("arenaClockFill").parentElement;
    const live = !a.over && !a.busy;
    bar.classList.toggle("low", live && a.clock <= 10 && a.clock > 5);
    bar.classList.toggle("crit", live && a.clock <= 5);
    if (live && t <= 10 && t > 0 && t !== a.lastTick) {
      a.lastTick = t;
      sound.play("tick", t <= 5);
      if (a.turn === "me" || a.chaos) feel.play("tick", t <= 5);
    }
    $("arenaTurn").textContent = a.chaos ? T`HAOSS! Šauj!` : a.turn === "me" ? T`Tavs gājiens` : T`Pretinieka gājiens`;
    // the special waiting (ours big under the field: tap to take it in hand; theirs small by their face)
    [0, 1].forEach((side) => {
      const slot = $(side ? "arenaFoeSlot" : "arenaMeSlot");
      // ours stays shown while it is in hand: a tap puts it back
      const mine = a.turn === "me" || a.chaos;
      const inHand = side === 0 && mine && state.armed && !a.slot[0] ? state.armed.type : null;
      const type = a.slot[side] || inHand;
      slot.hidden = !type;
      if (type) slot.querySelector("use").setAttribute("href", `#${BAY_ICON[type]}`);
      slot.classList.toggle("ready", Boolean(a.slot[side]) && side === 0 && mine && !state.armed);
      slot.classList.toggle("in-hand", Boolean(inHand) && !state.armed.lit);
    });
  }
  /** Brūss takes the special from his slot in hand (his turn only). */
  function arenaUseSlot() {
    const a = arena;
    if (!a || a.over || a.busy || (a.turn !== "me" && !a.chaos) || (inFlight && !a.chaos)) return;
    // in hand already: changed our mind, it goes back to the slot (a lit fire cannot)
    if (state.armed) {
      if (state.armed.lit || a.slot[0]) return;
      a.slot[0] = state.armed.type;
      state.armed = null;
      state.stock = { ...NO_STOCK };
      setMessage(T`${STOCK_NAME[a.slot[0]]} atpakaļ vietā.`, "info");
      afterArm();
      updateArena();
      return;
    }
    if (!a.slot[0]) return;
    const type = a.slot[0];
    state.stock = { ...NO_STOCK, [type]: 1 };
    if (!R.armBank(state, type)) return;
    a.slot[0] = null;
    sound.play("armed");
    setMessage(T`${STOCK_NAME[type]} rokā: ${STOCK_HINT[type]}`, "good");
    afterArm();
    updateArena();
  }
  /** A shot in the chaos: its points to whoever fired it; no misses, no turns, the field never runs dry. */
  function chaosAfterShot(a, result, gained, side) {
    a.points[side] += gained;
    // a big group (4 or more): like the arena, the shooter's slot gets a special (ours under the field, his by his face)
    if ((result.arenaLoot || []).length) {
      const before = a.slot[side];
      a.slot[side] = ARENA_CHAIN[before] || R.RAINBOW;
      if (side === 0 && a.slot[0] !== before) view.callout(T`${STOCK_NAME[a.slot[0]].toUpperCase()} GAIDA!`, "rainbow", 200);
    }
    if (gained >= 200) {
      const lead = a.points[0] - a.points[1];
      if (Math.abs(lead) >= ARENA_LEAD) {
        arenaQuip(lead > 0 ? "me" : "foe", "good");
        arenaQuip(lead > 0 ? "foe" : "me", "bad");
      }
    }
    if (!state.cells.some(Boolean)) {
      a.points[side] += L.ARENA.clearBonus;
      view.callout(T`TĪRS LAUKUMS! +${L.ARENA.clearBonus}`, "tier-3", 150);
      refillArena();
    } else if (state.cells.filter(Boolean).length < state.size * 2) refillArena();
    arenaReact();
    updateArena();
    if (!R.hasValidShot(state)) arenaShakeUp();
  }
  /** A special waiting in a slot grows with each big group: rainbow, then nova, then laser. */
  const ARENA_CHAIN = { null: R.RAINBOW, [R.RAINBOW]: "nova", nova: "laser", laser: "laser" };
  /** After a shot in the arena: its points to whoever fired; a shot that blew up nothing costs a miss. */
  function arenaAfterShot(result, gained, shooter = 0) {
    const a = arena;
    if (!a || a.over) return;
    if (a.chaos) return void chaosAfterShot(a, result, gained, shooter);
    const side = a.turn === "me" ? 0 : 1;
    a.points[side] += gained;
    // the very last turn of the match, and the one shooting has gone past the other: it is decided, no waiting it out
    if (!a.duel && a.round >= a.rounds && a.turn !== a.first && a.points[side] > a.points[1 - side]) return void arenaDecided(side);
    // a big group (4 or more): the slot's special grows a step
    if ((result.arenaLoot || []).length) {
      const before = a.slot[side];
      // (Rex's own ball is the T-blast, a gladiator's his own, ours the T-blast when we fly the arena's ship:
      // it is earned step by step, like everyone's: a rainbow first, then a laser, then the own ball)
      const own = side === 1 ? a.foe.ball || (a.foe.boss ? "tblast" : null) : progress.ship === "maximus" ? "tblast" : null;
      const steps = own ? { null: R.RAINBOW, [R.RAINBOW]: "laser", laser: own, [own]: own } : ARENA_CHAIN;
      a.slot[side] = steps[before] || (own ? R.RAINBOW : R.RAINBOW);
      if (a.slot[side] !== before) view.callout(T`${STOCK_NAME[a.slot[side]].toUpperCase()} GAIDA!`, "rainbow", 200);
    }
    const missed = !result.cleared.length && !(result.triggered || []).length;
    // (a pirate's duel: every shot counts, a fixed number each)
    if (missed || a.countShots) a.misses -= 1;
    if (missed) {
      state.combo = 0;
      if (a.misses > 0) view.callout(T`GARĀM!`, "lose", 100);
    }
    // a word now and then from whoever leads the fight (no joy over a small blast in a rout)
    const lead = a.points[0] - a.points[1];
    if (Math.abs(lead) >= ARENA_LEAD && (missed || gained >= 200)) {
      arenaQuip(lead > 0 ? "me" : "foe", "good");
      arenaQuip(lead > 0 ? "foe" : "me", "bad");
    }
    // the whole field blown away: a bonus and a full field again
    if (!state.cells.some(Boolean)) {
      a.points[side] += L.ARENA.clearBonus;
      view.callout(T`TĪRS LAUKUMS! +${L.ARENA.clearBonus}`, "tier-3", 150);
      refillArena();
    }
    arenaReact();
    updateArena();
    // the training: the bartender explains the first hit, the first miss, the first special
    if (a.training && side === 0) {
      const say = (result.arenaLoot || []).length && a.slot[0] ? "trainSlot" : missed && a.misses > 0 ? "trainMiss" : !missed ? "trainHit" : null;
      if (say && !a.told[say] && a.misses > 0) return void trainSay(say).then(() => !R.hasValidShot(state) && arenaShakeUp());
    }
    if (a.misses <= 0) return void arenaEndTurn();
    // nowhere left to shoot in the middle of a turn: the field shakes up, the turn goes on
    if (!R.hasValidShot(state)) arenaShakeUp();
    if (a.turn === "bot") setTimeout(botShot, botThinkMs(a));
  }
  /** The match decided before its time runs out (the last shooter is ahead, or we gave up): a word, then the end. */
  function arenaDecided(winner) {
    const a = arena;
    if (!a || a.over || a.busy) return;
    a.busy = true;
    if (state.armed) {
      state.armed = null;
      afterArm();
    }
    updateArena();
    arenaFaces(winner === 0 ? { me: "sly", foe: a.foe.lose } : { me: "angry", foe: a.foe.win });
    const host = $(winner === 0 ? "arenaMe" : "arenaFoe");
    host.querySelector(".arena-quip")?.remove();
    const q = document.createElement("span");
    q.className = "arena-quip";
    q.textContent = winner === 0 ? T`UZVARA!` : T`HA-HA-HA!`;
    host.appendChild(q);
    sound.play(winner === 0 ? "win" : "lose");
    setTimeout(() => arena === a && arenaEnd(), 1600);
  }
  /** Giving up in the middle of a match: the stake is the fighter's, as if the match were lost. */
  function arenaGiveUp() {
    const a = arena;
    if (!a || a.over || a.duel) return;
    story({
      kicker: T`Arēna`,
      title: T`Padoties?`,
      text: T`Likme paliek pretiniekam.`,
      yes: T`Cīnīties tālāk`,
      no: T`Padoties`,
      onYes: () => {},
      onNo: () => {
        if (arena !== a || a.over) return;
        a.forfeit = true;
        a.busy = false;
        arenaDecided(1);
      },
    });
  }

  /** Bring the field back up to 70% (no group ready; nothing is taken away); the launchers keep their balls. */
  function refillArena() {
    // (no shot left at all: the field is shaken up first)
    if (!R.hasValidShot(state)) return void arenaShakeUp();
    const fresh = R.arenaFill(state, L.ARENA.fill);
    // (the launchers are left as they are: only the field in the middle is topped up)
    if (fresh.length) view.warpIn(fresh.map((index) => ({ index, ball: state.cells[index] })), () => "#ffd23f");
    view.sync(state);
  }
  /**
   * The arena's field jammed (no launcher can shoot): 30% of its balls burst
   * and the rest swap places (never into a ready group), so the game goes on.
   * Only then: the field is never thinned out otherwise.
   */
  const SHAKE_SHARE = 0.3;
  let shaking = false;
  function arenaShakeUp() {
    if (shaking || !arena) return;
    shaking = true;
    const balls = state.cells.map((c, i) => (c && !R.isBlocker(c) ? i : -1)).filter((i) => i >= 0);
    const order = balls.slice().sort(() => Math.random() - 0.5);
    const gone = order.slice(0, Math.max(1, Math.round(balls.length * SHAKE_SHARE))).map((index) => ({ index, ball: state.cells[index] }));
    for (const { index } of gone) state.cells[index] = null;
    // the rest change places: the same cells, the balls mixed (a few tries for a mix with no group ready)
    const kept = balls.filter((i) => state.cells[i]);
    const bag = kept.map((i) => state.cells[i]);
    for (let tries = 0; tries < 12; tries++) {
      const mix = bag.slice().sort(() => Math.random() - 0.5);
      kept.forEach((i, k) => (state.cells[i] = mix[k]));
      if (kept.every((i) => R.findGroup(state.cells, i).cells.length < R.MIN_GROUP)) break;
    }
    view.callout(T`SAKRATĪTS!`, "rainbow", 0);
    sound.play("rift");
    view.reshuffle(state, gone, (color) => FX_COLOR[color]).then(() => {
      shaking = false;
      updateArena();
    });
  }
  /** A turn is over (misses or its half minute): the field is topped up, then 3-2-1 and the other one shoots. */
  function arenaEndTurn() {
    const a = arena;
    if (!a || a.over || a.busy) return;
    a.busy = true;
    if (state.armed) {
      // a special still in hand goes back to the slot
      a.slot[a.turn === "me" ? 0 : 1] = a.slot[a.turn === "me" ? 0 : 1] || state.armed.type;
      state.armed = null;
      afterArm();
    }
    state.combo = 0;
    if (a.shots) a.shots[a.turn === "me" ? 0 : 1] -= 1;
    // our last turn is over and the fighter leads already: he does not even shoot, he laughs, and it is over
    if (a.turn !== a.first && a.turn === "me" && a.round >= a.rounds && a.points[1] > a.points[0]) {
      updateArena();
      arenaFaces({ me: "angry", foe: a.foe.win });
      const host = $("arenaFoe");
      host.querySelector(".arena-quip")?.remove();
      const q = document.createElement("span");
      q.className = "arena-quip";
      q.textContent = T`HA-HA-HA!`;
      host.appendChild(q);
      sound.play("lose");
      return void setTimeout(() => arena === a && arenaEnd(), 1800);
    }
    // (a round is over when the one who shoots second has shot)
    if (a.turn !== a.first) a.round += 1;
    if (a.round > a.rounds) {
      updateArena();
      return arenaEnd();
    }
    a.turn = a.turn === "me" ? "bot" : "me";
    a.misses = a.maxMisses;
    a.clock = a.seconds;
    updateArena();
    // the duel: the turn passes at once, with only a word (no 3-2-1 after every shot)
    if (a.swift) {
      return void setTimeout(() => {
        if (!arena || arena !== a || a.over) return;
        if (state.cells.filter(Boolean).length < state.size * 2) refillArena();
        if (!R.hasValidShot(state)) arenaShakeUp();
        view.callout(a.turn === "me" ? T`TAVS GĀJIENS` : T`${T(STORY.CAST[foeSeen(a.foe).who].name).toUpperCase()} ŠAUJ`, a.turn === "me" ? "combo" : "lose", 0);
        a.busy = false;
        updateArena();
        if (a.turn === "bot") setTimeout(botShot, botThinkMs(a));
      }, 450);
    }
    setTimeout(() => {
      if (!arena || arena !== a || a.over) return;
      refillArena();
      updateArena();
      const newRound = a.turn === a.first && a.round > 1;
      arenaCountdown(newRound ? T`${a.round}. RAUNDS` : a.turn === "me" ? T`TAVS GĀJIENS` : T`${T(STORY.CAST[foeSeen(a.foe).who].name).toUpperCase()} ŠAUJ`)
        .then(() => (a.turn === "bot" ? trainSay("trainBot") : newRound ? trainSay("trainRound") : null))
        .then(() => {
        if (!arena || arena !== a || a.over) return;
        a.busy = false;
        if (a.turn === "bot") setTimeout(botShot, botThinkMs(a));
      });
    }, 500);
  }

  // ---------- the arena's fighters ----------
  // None of them makes mistakes; they differ in how far they look.
  //   ★   Bzz:   the best shot there is now, and a little thought for the next
  //   ★★  Lūrs:  a little further, and he holds his special for a big moment
  //   ★★★ Āmurs: further still (what Lūrs used to be)

  /** How long the fighter thinks before a shot (a little different every time; he is seen thinking). */
  /**
   * How hurried the fighter is: 0 with time to spare, rising over his last
   * BOT_HURRY_FROM seconds to 1 at the end. Hurried, he shoots faster and
   * worse; at the very end he does silly things.
   */
  const BOT_HURRY_FROM = 18;
  const botHurry = (a) => Math.max(0, Math.min(1, (BOT_HURRY_FROM - a.clock) / BOT_HURRY_FROM));
  function botThinkMs(a) {
    const ms = (0.7 + Math.random() * 0.8) * a.foe.think * 1000 * (1 - 0.6 * botHurry(a));
    const face = $("arenaFoe");
    face.classList.add("thinking");
    setTimeout(() => face.classList.remove("thinking"), ms);
    return ms;
  }
  /** What a shot would score: played on a copy of the field. */
  function trialShot(base, feed, special = null) {
    const s = structuredClone(base);
    // (a guess at what comes next, not the real thing: the fighter cannot see the balls still to come)
    s.rngState = (Math.random() * 4294967296) >>> 0;
    for (const f of s.feeds) if (f.rngState !== undefined) f.rngState = (Math.random() * 4294967296) >>> 0;
    if (special) {
      s.stock = { ...NO_STOCK, [special]: 1 };
      if (!R.armBank(s, special)) return null;
    }
    if (!R.canFire(s, feed)) return null;
    const before = s.score;
    const res = R.fire(s, feed);
    if (!res.ok) return null;
    return { gain: s.score - before, cleared: res.cleared.length + (res.triggered || []).length, after: s, loot: (res.arenaLoot || []).length };
  }
  /** The best a player could score with one shot on this field. */
  function bestGain(s) {
    let best = 0;
    for (let i = 0; i < s.feeds.length; i++) {
      const t = trialShot(s, i);
      if (t && t.gain > best) best = t.gain;
    }
    return best;
  }
  function botChoose() {
    const a = arena;
    // (a duel on the road: the captain as he was the first time, no sharper than Lūrs, whatever the arena taught him)
    const skill = a.duel ? Math.min(1, a.foe.skill) : a.foe.skill;
    const lv = a.duel ? 0 : arenaLevelOf(a.foe);
    // how far ahead he looks: a little less than before for the two strong ones, more as they grow
    // (Rex fighting for the gladiator's title: about a tenth sharper than later)
    // (Rex the first time, and a gladiator until he has been beaten: at their sharpest)
    const title = (a.foe.boss && !progress.gladiator) || (a.foe.gladiator && !gladiatorBeaten(a.foe));
    // (Rex again, his ship given away: half as strong again as Āmurs, no more)
    const look = Math.min(0.6, [0.06, 0.12, 0.24, title ? 0.55 : 0.36][skill] + 0.08 * lv);
    const base = state;
    const shots = [];
    for (let i = 0; i < base.feeds.length; i++) {
      const t = trialShot(base, i);
      if (t) shots.push({ i, special: null, ...t });
    }
    // its special: a shot with it, wherever it scores most
    const own = a.slot[1];
    if (own) {
      for (let i = 0; i < base.feeds.length; i++) {
        const t = trialShot(base, i, own);
        if (t) shots.push({ i, special: own, ...t });
      }
    }
    if (!shots.length) return null;
    // the first fighter never gets as far as blowing the whole field away (a shot that would, he does not see)
    if (skill === 0) {
      const keeps = shots.filter((x) => x.after.cells.some(Boolean));
      if (keeps.length) shots.splice(0, shots.length, ...keeps);
    }
    const plain = shots.filter((x) => !x.special);
    const bestPlain = Math.max(0, ...plain.map((x) => x.gain));
    const value = (x) => {
      let v = x.gain + (x.loot ? 40 : 0);
      if (x.special) {
        // Bzz fires his special at once; the others keep it for a shot worth far more than a plain one
        const last = a.round >= a.rounds;
        if (skill >= 1 && !last && !a.foe.eager && x.gain < bestPlain * 1.8 + 60) v -= 100000;
        // (the fire man: his fire ball goes at once, whatever a trial shot makes of it)
        if (a.foe.eager) v += 100000;
      }
      if (x.cleared) {
        // a blast keeps the turn going: how good is the next shot on that field
        v += look * bestGain(x.after);
      } else if (a.misses > 1) {
        // a miss with misses to spare: everyone puts the ball where it sets up his next blast
        v += look * bestGain(x.after);
      } else if (skill >= 2 && lv >= 1) {
        // his last miss: leave us as little as possible
        v -= 0.6 * bestGain(x.after);
      }
      return v;
    };
    const ranked = shots.map((x) => ({ x, v: value(x) })).sort((p, q) => q.v - p.v);
    // a slip now and then (a little more often for the weaker ones), far more when the clock runs out
    const hurry = botHurry(a);
    // (about a third weaker than at first: they still play well, but they can be beaten)
    // (and a few points sharper every fight in a row against the same one: a.boost, see startArena)
    // (+3 points of slips for everyone: a touch weaker, the arena was very hard)
    const slip = Math.max(0.06, [0.33, 0.26, 0.14, title ? 0.03 : 0.09][skill] - 0.035 * (a.boost || 0)) + (title ? 0.35 : 0.55) * hurry * hurry;
    const plainRanked = ranked.filter((r) => !r.x.special);
    if (plainRanked.length > 1 && Math.random() < slip) {
      // nearly out of time: any shot at all, however silly
      if (hurry > 0.7 && Math.random() < 0.6) return plainRanked[Math.floor(Math.random() * plainRanked.length)].x;
      // otherwise a worse one than he should
      return plainRanked[1 + Math.floor(Math.random() * Math.min(3, plainRanked.length - 1))].x;
    }
    return ranked[0].x;
  }
  /** The fighter's shot. */
  function botShot() {
    const a = arena;
    if (a && a.chaos) return void chaosBotShot();
    if (!a || a.over || a.busy || a.turn !== "bot" || state.status !== "playing") return;
    if (inFlight || coaching || !els.comic.hidden) return void setTimeout(botShot, 400);
    const pick = botChoose();
    if (!pick) return arenaEndTurn();
    if (pick.special) {
      state.stock = { ...NO_STOCK, [pick.special]: 1 };
      if (R.armBank(state, pick.special)) {
        a.slot[1] = null;
        afterArm();
        updateArena();
      }
    }
    view.setAim?.(pick.i, "bot");
    setTimeout(() => {
      view.setAim?.(null, "bot");
      handleFire(pick.i, { bot: true });
    }, 350);
  }
  /** The pirate's shot in the chaos: he aims, fires, and is already looking for the next one. */
  function chaosBotShot() {
    const a = arena;
    if (!a || !a.chaos || a.over || state.status !== "playing") return;
    // (a pause for the big words, the shake-up, or two balls already flying: a moment later)
    if (a.busy || coaching || !els.comic.hidden || inFlight >= MAX_IN_FLIGHT || performance.now() < nextShotAt) return void setTimeout(chaosBotShot, 250);
    const pick = botChoose();
    if (!pick) return void setTimeout(chaosBotShot, 600);
    // (no aiming line of his: it would take our own aim from under our finger)
    view.feedSlots?.[pick.i]?.classList.add("bot-aim");
    setTimeout(() => {
      view.feedSlots?.[pick.i]?.classList.remove("bot-aim");
      if (!arena || arena.over) return;
      if (inFlight >= MAX_IN_FLIGHT || performance.now() < nextShotAt) return void setTimeout(chaosBotShot, 200);
      // his special: in his hand only for this one shot; ours (if we hold one) is put back right after
      const special = pick.special && arena.slot[1] === pick.special && pick.special !== "fire" ? pick.special : null;
      const ours = special ? { armed: state.armed, stock: state.stock } : null;
      if (special) {
        state.armed = null;
        state.stock = { ...NO_STOCK, [special]: 1 };
        if (R.armBank(state, special)) {
          arena.slot[1] = null;
          view.callout(T`${STOCK_NAME[special].toUpperCase()}!`, "lose", 0);
        }
      }
      handleFire(pick.i, { bot: true });
      // (the shot did not go: his special back in his slot)
      if (special && state.armed && state.armed.type === special) arena.slot[1] = special;
      if (ours) {
        state.armed = ours.armed;
        state.stock = ours.stock;
        afterArm();
        updateArena();
      }
      setTimeout(chaosBotShot, chaosThinkMs(arena));
    }, 260);
  }
  /**
   * The match is over: the points decide. A win pays the prize and the stake back.
   */
  /** A word from the bartender in the training (each once), the match held meanwhile. */
  function trainSay(id) {
    const a = arena;
    if (!a || !a.training || a.told[id]) return Promise.resolve();
    a.told[id] = true;
    const was = a.busy;
    a.busy = true;
    return playScene(id).then(() => {
      if (arena === a && !a.over) a.busy = was;
    });
  }
  /** The training over: no money either way; his word, and back to the arena's lobby. */
  function trainingEnd(a) {
    a.over = true;
    state.status = "ended";
    const won = !a.forfeit && a.points[0] > a.points[1];
    arenaFaces(won ? { me: "sly", foe: a.foe.lose, end: true } : { me: "sleep", foe: a.foe.win });
    view.callout(won ? T`UZVARA!` : T`ZAUDĒTS`, won ? "win" : "lose");
    sound.play(won ? "win" : "lose");
    progress.arenaTrained = true;
    saveProgress();
    setTimeout(() => {
      playScene(won ? "trainWon" : "trainLost").then(() => {
        leaveArena();
        quietMapOnce = true;
        openMap();
        openArenaSheet();
      });
    }, 1200);
  }
  function arenaEnd() {
    const a = arena;
    if (!a || a.over) return;
    if (a.duel) return void duelEnd(a);
    if (a.training) return void trainingEnd(a);
    a.over = true;
    state.status = "ended";
    // (given up: lost, whatever the points)
    const won = !a.forfeit && a.points[0] > a.points[1];
    const draw = !a.forfeit && a.points[0] === a.points[1];
    const wins = (progress.arenaWins || {})[a.foe.who] || 0;
    const pay = won ? arenaPrize(a.foe) : 0;
    const record = a.points[0] > (progress.arenaRecord || 0);
    if (record) progress.arenaRecord = a.points[0];
    const net = { ...(progress.arenaNet || {}) };
    if (a.bet) {
      // the last bet: 10000 against the Fire Spear
      progress.rexBet = won ? "won" : draw ? "draw" : "lost";
      if (won) {
        progress.coins += L.HEIST_PAY;
        sound.play("win");
      } else if (!draw) {
        loseLavaShip();
        sound.play("lose");
      }
      saveProgress();
      updateWallet();
      arenaFaces(won ? { me: "sly", foe: a.foe.lose, end: true } : draw ? null : { me: "sleep", foe: a.foe.win });
      return arenaEndScreen({ won, draw, pay: won ? L.HEIST_PAY : 0, stake: 0, record, points: a.points, foe: a.foe, bet: true });
    }
    if (won && a.foe.boss && !progress.gladiator) {
      // Rex beaten the first time: we are gladiators, and his ship is ours
      progress.gladiator = true;
      gladiatorDue = true;
    }
    // (losses in a row: two of them, and Brūss grumbles at the next match's start)
    progress.arenaLossRow = won ? 0 : draw ? progress.arenaLossRow || 0 : (progress.arenaLossRow || 0) + 1;
    if (won) {
      progress.arenaWins = { ...(progress.arenaWins || {}), [a.foe.who]: wins + 1 };
      if (!a.bet) progress.arenaStreak = { who: a.foe.who, n: Math.min(ARENA_BOOST_MAX, (progress.arenaStreak?.who === a.foe.who ? progress.arenaStreak.n : 0) + 1) };
      // three ticks for the first time: the arena owes us a bonus as big as this fighter's stake
      if (!a.foe.boss && !a.foe.gladiator && wins + 1 === ARENA_TICKS && !(progress.arenaBonus || {})[a.foe.who]) progress.arenaBonus = { ...(progress.arenaBonus || {}), [a.foe.who]: "ready" };
      progress.coins += a.stake + pay;
      net[a.foe.who] = (net[a.foe.who] || 0) + pay;
      sound.play("win");
    } else if (draw) {
      progress.coins += a.stake;
    } else {
      net[a.foe.who] = (net[a.foe.who] || 0) - a.stake;
      // (the gambler: a tenth of the stake back)
      if (hasStatus("gambler") && a.stake) progress.coins += Math.round(a.stake * 0.1);
      // a loss: he is back to his first strength (the sharpening starts again from zero)
      if (!a.bet && progress.arenaStreak?.who === a.foe.who) progress.arenaStreak = { who: a.foe.who, n: 0 };
      // a loss takes one tick back (only until all three are there: then they hold)
      if (!a.foe.boss && wins > 0 && wins < ARENA_TICKS) {
        progress.arenaWins = { ...(progress.arenaWins || {}), [a.foe.who]: wins - 1 };
        tickLost = { who: a.foe.who, j: wins - 1 };
      }
      sound.play("lose");
    }
    progress.arenaNet = net;
    syncBank();
    saveProgress();
    updateWallet();
    arenaFaces(won ? { me: "sly", foe: a.foe.lose, end: true } : draw ? null : { me: "sleep", foe: a.foe.win });
    arenaEndScreen({ won, draw, pay, stake: a.stake, record, points: a.points, foe: a.foe });
  }
  /**
   * The end of a match, big: who won in huge letters, the winner bright in
   * front and the loser sad behind, fireworks over everything for a win, the
   * coins counted over to whoever won. One way on: back to the arena's lobby.
   */
  function arenaEndScreen({ won, draw, pay, stake, record, points, foe, bet = false }) {
    const shark = !bet && !won && !draw && sharkDue();
    // broke again after Rex's job: he throws us out (and shows the way round the police)
    const thrown = !bet && !won && !draw && !shark && throwOutDue();
    // a gladiator broke: Rex offers one more round for the Fire Spear (if it is ours), or bows us out
    const gladBroke = !bet && !won && !draw && progress.gladiator && !gladiatorDue && progress.coins < Math.min(...L.ARENA_FOES.map(arenaPay));
    const box = document.createElement("div");
    box.className = `arena-end ${won ? "won" : draw ? "draw" : "lost"}`;
    const foeName = T(STORY.CAST[foeSeen(foe).who].name);
    box.innerHTML = `
      <div class="end-faces"><img class="end-me" alt="" /><img class="end-foe" alt="" /><p class="end-say" hidden></p></div>
      <h2 class="end-title"></h2>
      <div class="end-wallet"><span class="wallet-coin" aria-hidden="true"></span><strong>0</strong><em class="wallet-delta"></em></div>
      <p class="end-record" hidden></p>
      <button class="btn primary end-go" type="button"></button>`;
    // (lost: Brūss flat on the floor)
    box.querySelector(".end-me").src = STORY.CAST.bruss.poses[won ? "sly" : draw ? "blank" : "sleep"];
    // (us in front either way: won, Brūss beaming; lost, Brūss beaten, the winner laughing behind)
    box.querySelector(".end-foe").src = foe.fighter ? STORY.CAST[foe.fighter.who].poses[won ? foe.fighter.cry || foe.fighter.lose : draw ? foe.fighter.pose : foe.fighter.win] : STORY.CAST[foe.who].poses[won ? foe.lose : draw ? foe.pose : foe.win];
    box.querySelector(".end-title").textContent = won ? T`UZVARA!` : draw ? T`NEIZŠĶIRTS` : T`SAKĀVE!`;

    void foeName;
    if (record) {
      const r = box.querySelector(".end-record");
      r.hidden = false;
      r.textContent = T`JAUNS REKORDS! ${points[0]}`;
    }
    const go = box.querySelector(".end-go");
    go.textContent = T`Uz arēnu`;
    go.addEventListener("click", () => {
      box.remove();
      leaveArena();
      quietMapOnce = true;
      openMap();
      // the last bet over: on along the bypass
      // (a gladiator's round for the Fire Spear: his own words, every time)
      // (and the police still unpaid, the purse empty: Rex's job or his bypass at once)
      if (bet && progress.gladiator) return void playScene(won ? "rexGladBetWon" : draw ? "rexBetDraw" : "rexGladBetLost").then(() => (policeRescue() ? null : openMap()));
      if (bet) return void playScene(won ? "rexBetWon" : draw ? "rexBetDraw" : "rexBetLost", { once: !draw }).then(() => openMap());
      if (thrown) return void rexThrowsOut();
      if (gladBroke) return void gladiatorBroke();
      // broke for good: Rex calls with his job; Rex beaten: the gladiator's honours; otherwise back to the lobby
      if (shark) sharkCall();
      else if (gladiatorDue) becomeGladiator();
      else openArenaSheet();
    });
    document.body.appendChild(box);
    sound.duck(true);
    if (won) {
      // fireworks all over the screen
      // big bursts of sparks all over the screen, one after another, again and again
      for (let k = 0; k < 14; k++) {
        const fw = document.createElement("div");
        fw.className = "arena-firework";
        fw.style.left = `${8 + Math.random() * 84}%`;
        fw.style.top = `${6 + Math.random() * 60}%`;
        fw.style.setProperty("--hue", `${Math.floor(Math.random() * 360)}`);
        fw.style.setProperty("--size", `${110 + Math.random() * 120}px`);
        fw.style.animationDelay = `${(k * 0.28).toFixed(2)}s`;
        for (let j = 0; j < 16; j++) {
          const sp = document.createElement("i");
          sp.style.setProperty("--a", `${(j / 16) * 360}deg`);
          fw.appendChild(sp);
        }
        box.appendChild(fw);
      }
      setTimeout(() => sound.play("win"), 1200);
      setTimeout(() => sound.play("chest"), 400);
    }
    // only what is ours counts: the wallet runs to its new sum, and the difference flies up (+600 / −600)
    const wallet = box.querySelector(".end-wallet strong");
    const delta = box.querySelector(".wallet-delta");
    const net = bet ? (won ? pay : 0) : won ? pay : draw ? 0 : -stake;
    const after = progress.coins;
    const before = after - net;
    wallet.textContent = String(before);
    if (bet && !won && !draw) {
      delta.textContent = T`− Uguns Šķēps`;
      delta.className = "wallet-delta minus show";
      box.querySelector(".end-go").textContent = T`Tālāk`;
      return;
    }
    if (bet) box.querySelector(".end-go").textContent = T`Tālāk`;
    setTimeout(() => {
      if (!net) {
        delta.textContent = T`likme atpakaļ`;
        delta.className = "wallet-delta show";
        return;
      }
      delta.textContent = `${net > 0 ? "+" : "−"}${Math.abs(net)}`;
      delta.className = `wallet-delta ${net > 0 ? "plus" : "minus"} show`;
      box.querySelector(".end-wallet").classList.add(net > 0 ? "gain" : "loss");
      sound.play(net > 0 ? "coin" : "lose");
      const t0 = performance.now();
      const ms = 1400;
      const step = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - t, 3);
        wallet.textContent = String(Math.round(before + net * e));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, 700);
  }
  /**
   * Āmurs's job: when the arena has taken the last coins (too few for any
   * fight), the merchant's old chests are all dug out and the police still
   * want their fine, Āmurs calls. Taken, it makes us pirates (if we were not)
   * and puts his warehouse on the map; refused, he calls once more, but only
   * after we have found coins for a fight again and lost them too.
   */
  function sharkDue() {
    const job = progress.sharkJob;
    if (job && !(job === "refused" && progress.sharkRearm)) return false;
    if (progress.police !== "stopped") return false;
    if (!L.OLD_CHESTS.every((c) => progress.done[c.id])) return false;
    return progress.coins < Math.min(...L.ARENA_FOES.map(arenaPay));
  }
  function sharkCall() {
    const again = progress.sharkJob === "refused";
    storyFlight = true;
    playScene(again ? "sharkCallAgain" : "sharkCall").then(() => {
      story({
        kicker: T`Rex, arēnas saimnieks`,
        title: T`Darbiņš par ${L.HEIST_PAY}`,
        text: progress.pirateStatus ? T`Uzlauzt noliktavas aizsargsistēmu: trīs telpas, pēdējā ar trauksmi.` : T`Uzlauzt noliktavas aizsargsistēmu: trīs telpas, pēdējā ar trauksmi. Piekrītot mēs kļūsim par pirātiem.`,
        art: STORY.CAST.rex.poses.offer,
        yes: T`Piekrist`,
        no: T`Atteikties`,
        onYes: async () => {
          const newly = !progress.pirateStatus;
          progress.sharkJob = "accepted";
          // the warehouse's rooms: a little side road off the planet the ship is at
          progress.heistAt = heistAnchor();
          delete progress.sharkRearm;
          progress.pirateStatus = true;
          progress.wasPirate = true;
          // (the border guard is far behind: he has nothing to say about it)
          progress.seen["scene:guardPirate"] = true;
          saveProgress();
          await playScene("sharkYes");
          if (newly) await playScene("sharkPirate");
          storyFlight = false;
          mapFx.reveal = [`${L.POLICE_SECTOR}:wh`];
          openMap();
        },
        onNo: async () => {
          progress.sharkJob = again ? "refused2" : "refused";
          delete progress.sharkRearm;
          saveProgress();
          await playScene(again ? "sharkNoAgain" : "sharkNo");
          storyFlight = false;
        },
      });
    });
  }
  /**
   * After Rex's job: the warehouse's money lost in the arena too, and the
   * police still waiting. Rex throws us out (no arena until sector 6 is
   * done) and shows his secret bypass round the police, straight to the
   * sector's boss. Before we leave by it, he offers one last bet: 10000
   * against the Fire Spear. Lost, the ship stands by his arena, and can be
   * taken back by force (a little harder than the first time).
   */
  const ARENA_RAID = `${L.POLICE_SECTOR}:lr`;
  const BAN_UNTIL = "5:boss"; // the arena opens again once sector 6 is done
  const bypassTaken = () => Boolean(progress.routes[`${L.POLICE_SECTOR}:by`]);
  /**
   * The bypass's levels are played beside the ordinary road; once its last
   * one is won, the sector's road ends where the ship had got to (the rest
   * left in the clouds) and the boss is next, past the police.
   */
  function settleBypass() {
    const s = L.POLICE_SECTOR;
    if (!progress.bypassShown || bypassTaken() || !L.bypassIds(s).every((id) => progress.done[id])) return;
    const stops = L.playOrder(s, progress.routes).stops;
    const i = stops.findIndex((id) => !progress.done[id]);
    progress.routes[`${s}:by`] = stops[i > 0 ? i - 1 : 0] || `${s}:r1`;
    saveProgress();
  }
  // (a gladiator is never banned: Rex keeps his door open to him)
  const arenaBanned = () => Boolean(progress.arenaBan) && !progress.gladiator && !progress.done[BAN_UNTIL];
  function throwOutDue() {
    if (progress.gladiator || progress.sharkJob !== "done" || progress.arenaBan || progress.police !== "stopped" || bypassTaken()) return false;
    return progress.coins < Math.min(...L.ARENA_FOES.map(arenaPay));
  }
  function rexThrowsOut() {
    storyFlight = true;
    playScene("rexThrowsOut", { once: true }).then(() => {
      const s = L.POLICE_SECTOR;
      progress.arenaBan = true;
      // the bypass shows beside the ordinary road (which still leads to the police); taken to its end, it cuts the sector short
      progress.bypassShown = true;
      saveProgress();
      storyFlight = false;
      mapFx.reveal = L.bypassIds(s);
      openMap();
    });
  }
  /** Three map pieces together: the great secret chest, offered on the map (until it is opened). */
  function greatChestCall() {
    if (storyFlight || (progress.mapPieces || 0) < L.MAP_PIECES) return false;
    // (the pieces now open a road on the map: an older save that had them whole gets its road)
    if (!progress.greatChestAt) {
      const next = nextStop() || "0:r1";
      progress.greatChestAt = { id: `${L.parseStop(next).sector}:gc${(progress.greatChests || 0) + 1}`, at: shipStop(next) || next };
      saveProgress();
    }
    return false;
  }
  /**
   * Statuses: earned along the way, several at once; each with a bonus of
   * its own (applied where it bites: see `hasStatus`). New ones are
   * announced on the map, once; the garage lists them all.
   */
  const STATUSES = [
    { id: "police", name: T`Policijas draugs`, icon: "i-check", has: () => Boolean(progress.policeFriend || progress.seen["scene:precinctPraise"]), bonus: T`Veikalos un priekšposteņos viss par 10% lētāk.` },
    { id: "diamonds", name: T`Dimantu medniece`, icon: "i-blackdiamond", has: () => (progress.diamonds?.found || 0) >= 3, bonus: T`Dārgumu lādēs dimantu pusotrreiz vairāk.` },
    { id: "treasure", name: T`Dārgumu mednieks`, icon: "i-map", has: () => (progress.greatChests || 0) + (progress.starChests || 0) >= 1, bonus: T`Dārgumu lādēs monētu +20%.` },
    { id: "guard", name: T`Sargs`, icon: "i-crystal", has: () => PORTAL_ROOMS.every((x) => progress.done[x]), bonus: T`Melnā ķite aug lēnāk: gājienu vēlāk un pulkstenis lēnāks.` },
    // (the rich one: once STATUS_RICH coins were in the purse at one time)
    { id: "gladiators", name: T`Arēnas čempions`, icon: "i-tblast", has: () => L.ARENA_GLADIATORS.every((g) => ((progress.arenaWins || {})[g.who] || 0) >= ARENA_TICKS), bonus: T`Visi gladiatori uzvarēti trīs reizes: arēnā laimests +25%.` },
    { id: "rich", name: T`Bagātnieks`, icon: "i-coin", has: () => (progress.richest || 0) >= STATUS_RICH, bonus: T`No līmeņiem monētu +10%.` },
    // (the gambler: STATUS_GAMBLER coins put on the arena's table, all told)
    { id: "arenaOwner", name: T`Arēnu īpašnieks`, icon: "i-coin", has: () => Boolean(progress.arenaOwner), bonus: T`Arēna katru dienu atnes ${2000} monētu.` },
    // (all three big deals bought: the merchant's kit, every mine, Rex's arena)
    { id: "oligarch", name: T`Oligarhs`, icon: "i-coin", has: () => Boolean(progress.deals?.kit && progress.minesOwned && progress.arenaOwner), bonus: T`Nopirkts viss, ko var nopirkt: komplekts, raktuves un arēna. Veikalos viss par 10% lētāk.` },
    // (every ship there is, in the garage)
    { id: "collector", name: T`Kolekcionārs`, icon: "i-check", has: () => SHIPS.every((x) => progress.ships.includes(x.id)), bonus: T`Visi kuģi garāžā. No līmeņiem monētu +10%.` },
    { id: "gambler", name: T`Spēlmanis`, icon: "i-tblast", has: () => (progress.arenaStaked || 0) >= STATUS_GAMBLER, bonus: T`Zaudētā arēnas cīņā desmitā daļa likmes atgriežas.` },
  ];
  const STATUS_RICH = 50000;
  const STATUS_GAMBLER = 75000;
  const hasStatus = (id) => Boolean(STATUSES.find((x) => x.id === id)?.has());
  /** A status earned since last time: shown on the map, one at a time. */
  function statusCall() {
    if (storyFlight) return false;
    progress.statusSeen = progress.statusSeen || {};
    // (an older save: what it had already earned is not news)
    if (!progress.statusSeen._init) {
      for (const st of STATUSES) if (st.has()) progress.statusSeen[st.id] = true;
      progress.statusSeen._init = true;
      saveProgress();
      return false;
    }
    const st = STATUSES.find((x) => x.has() && !progress.statusSeen[x.id]);
    if (!st) return false;
    progress.statusSeen[st.id] = true;
    logEntry("status", st.id);
    saveProgress();
    storyFlight = true;
    // (the champion's title: Rex says it himself first)
    afterTally().then(() => (st.id === "gladiators" ? playScene("arenaChampion", { once: true }) : null)).then(() =>
      story({ kicker: T`Jauns statuss!`, title: st.name, text: st.bonus, art: STORY.CAST.pablo.poses.greedy || STORY.CAST.pablo.poses.happy, yes: T`Lieliski`, onYes: () => (storyFlight = false) }),
    );
    return true;
  }

  /** The Fire Spear stolen back: a move later, Rex on the radio. */
  function rexThreat() {
    if (storyFlight || progress.rexThreatAt === undefined || Object.keys(progress.done).length <= progress.rexThreatAt) return false;
    delete progress.rexThreatAt;
    saveProgress();
    storyFlight = true;
    afterTally()
      .then(() => playScene("rexRadio", { once: true }))
      .finally(() => (storyFlight = false));
    return true;
  }
  /**
   * A gladiator with no coins left: Rex never throws him out. With the Fire
   * Spear in our hangar he offers one more round for it; without it, a
   * silent bow (with respect: we are gladiators).
   */
  function gladiatorBroke() {
    // (the police still waiting: no bow, a way out instead: his job, or his bypass)
    if (!progress.ships.includes("stranger") || progress.spearStolen) {
      if (policeRescue()) return;
      return void playScene("rexGladBye").then(() => openMap());
    }
    playScene("rexGladOffer").then(() => {
      story({
        kicker: T`Rex, arēnas saimnieks`,
        title: T`${L.HEIST_PAY} pret Uguns Šķēpu`,
        text: T`Vēl viens raunds, gladiator. Uzvari – nauda tava. Zaudē – Uguns Šķēps paliek pie manas arēnas.`,
        art: STORY.CAST.rex.poses.sly,
        yes: T`Spēlējam`,
        no: T`Nē, paldies`,
        onYes: () => {
          if (!true /* (any ship flies into the arena now) */) {
            const big = progress.ships.find((x) => ARENA_SHIPS.includes(x));
            if (big) chooseShip(big);
          }
          closeMap();
          versusScreen(L.ARENA_BOSS, null).then(() => startArena("rex", true));
        },
        onNo: () => {
          if (policeRescue()) return;
          playScene("rexGladBye").then(() => openMap());
        },
      });
    });
  }
  /**
   * Never stuck at the police: too few coins for the fine, and no way to
   * them but grinding. Rex calls with his warehouse job (even a second time,
   * even for a gladiator); the job done and the money gone, he shows his
   * bypass round the police. True when something was started.
   */
  function policeRescue() {
    if (progress.police !== "stopped" || bypassTaken() || progress.coins >= L.POLICE_FINE) return false;
    const job = progress.sharkJob;
    if (!job || job === "refused") {
      if (job === "refused") progress.sharkRearm = true;
      sharkCall();
      return true;
    }
    // (the way out already given: Rex says it again, out loud, not a line at the bottom nobody reads)
    if (job === "accepted" || progress.bypassShown) {
      storyFlight = true;
      playScene(job === "accepted" ? "rexHeistReminder" : "rexBypassReminder").then(() => {
        storyFlight = false;
        mapFx.reveal = job === "accepted" ? [] : L.bypassIds(L.POLICE_SECTOR).filter((x) => !progress.done[x]).slice(0, 1);
        openMap();
      });
      return true;
    }
    if (!progress.gladiator) {
      rexThrowsOut();
      return true;
    }
    // a gladiator is not thrown out: Rex just tells him the way round
    storyFlight = true;
    playScene("rexGladBypass", { once: true }).then(() => {
      progress.bypassShown = true;
      saveProgress();
      storyFlight = false;
      mapFx.reveal = L.bypassIds(L.POLICE_SECTOR);
      openMap();
    });
    return true;
  }
  /** His last bet: only while we still fly the Fire Spear (or own it), once. */
  const rexBetDue = () => Boolean(progress.bypassShown) && !progress.rexBet && !progress.spearStolen && progress.ships.includes("stranger");
  function rexLastChance(goOn) {
    openMap();
    playScene("rexLastChance").then(() => {
      story({
        kicker: T`Rex, arēnas saimnieks`,
        title: T`${L.HEIST_PAY} pret Uguns Šķēpu`,
        text: T`Trīs raundi ar Rex. Uzvari – nauda tava. Zaudē – Uguns Šķēps paliek pie viņa arēnas.`,
        art: STORY.CAST.rex.poses.sly,
        yes: T`Spēlējam`,
        no: T`Nē, mūkam`,
        onYes: () => {
          if (!true /* (any ship flies into the arena now) */) {
            // (big ships only in the arena: he lets us in with the one we have)
            const big = progress.ships.find((x) => ARENA_SHIPS.includes(x));
            if (big) chooseShip(big);
          }
          closeMap();
          versusScreen(L.ARENA_BOSS, null).then(() => startArena("rex", true));
        },
        onNo: () => {
          progress.rexBet = "refused";
          saveProgress();
          goOn();
        },
      });
    });
  }
  /** The Fire Spear lost on the bet: it is his now, parked by the arena. */
  function loseLavaShip() {
    // (what it carried stays aboard it, in its own arsenal, for when we take it back)
    if (progress.ship === "stranger") chooseShip(progress.ships.filter((x) => x !== "stranger").pop() || "rattler");
    progress.ships = progress.ships.filter((x) => x !== "stranger");
    progress.lavaAtArena = true;
  }
  /** The Fire Spear by Rex's arena: take it back by force? */
  function askArenaRaid() {
    if (flying || progress.ships.includes("stranger")) return;
    story({
      kicker: T`Rex, arēnas saimnieks`,
      title: T`Uguns Šķēps`,
      text: T`Mūsu kuģis stāv pie Rex arēnas, sargi apkārt. Nolaupīt to atpakaļ? Būs grūtāk nekā pirmo reizi.`,
      art: STRANGER_SHIP,
      wide: true,
      yes: T`Nolaupīt`,
      no: T`Nē`,
      onYes: () => {
        const at = `${L.POLICE_SECTOR}:ar`;
        flying = true;
        sound.play("fly");
        starMap.flyTo(at).then(async () => {
          landAt(at);
          flying = false;
          await playScene("rexRaidStart", { once: true });
          closeMap();
          startPirate(ARENA_RAID);
        });
      },
    });
  }
  /** The warehouse on the map: its rooms in a row off one planet, the next one to crack (or all done). */
  function heistInfo(sector) {
    const n = L.HEIST_ROOMS.length;
    let step = 1;
    while (step <= n && progress.done[`${sector}:wh${step}`]) step += 1;
    return { id: `${sector}:wh`, rooms: Array.from({ length: n }, (_, k) => `${sector}:wh${k + 1}`), room: step <= n ? `${sector}:wh${step}` : null, step: Math.min(step, n), of: n, done: step > n, at: progress.heistAt || `${sector}:r1` };
  }
  /** The planets the bypass went round: never played, left in the clouds. */
  function skippedByBypass(s) {
    const routes = { ...progress.routes };
    delete routes[`${s}:by`];
    const order = L.playOrder(s, routes).stops;
    const layout = L.sectorLayout(s);
    const all = [...layout.road, ...layout.forks.flatMap((f) => [...f.L, ...f.R])];
    const kept = new Set(L.playOrder(s, progress.routes).stops);
    return all.filter((id) => !kept.has(id) && !progress.done[id] && (order.includes(id) || !progress.routes[`${s}:f${L.parseStop(id).k}`]));
  }
  /** Where the ship is now in the police sector (the warehouse goes beside it); its first planet otherwise. */
  function heistAnchor() {
    const s = L.POLICE_SECTOR;
    const at = shipStop(nextStop() || "");
    return at && L.parseStop(at)?.sector === s && /^\d+:(r|f)\d/.test(at) ? at : `${s}:r1`;
  }
  /**
   * Rex beaten for the first time: the picture of the gladiator, Rex keeps
   * his word (angry), and his ship Maximus is ours.
   */
  let gladiatorDue = false;
  /** Bursts of sparks over a box, one after another, again and again (the arena's salute). */
  function salute(box, count, every = 0.28) {
    for (let k = 0; k < count; k++) {
      const fw = document.createElement("div");
      fw.className = "arena-firework";
      fw.style.left = `${8 + Math.random() * 84}%`;
      fw.style.top = `${6 + Math.random() * 60}%`;
      fw.style.setProperty("--hue", `${Math.floor(Math.random() * 360)}`);
      fw.style.setProperty("--size", `${110 + Math.random() * 140}px`);
      fw.style.animationDelay = `${(k * every).toFixed(2)}s`;
      for (let j = 0; j < 16; j++) {
        const sp = document.createElement("i");
        sp.style.setProperty("--a", `${(j / 16) * 360}deg`);
        fw.appendChild(sp);
      }
      box.appendChild(fw);
    }
  }
  /** The crowd for a gladiator: the arena's salute over the screen, and the cheering. */
  function ovation() {
    const box = document.createElement("div");
    box.className = "arena-ovation";
    document.body.appendChild(box);
    salute(box, 12, 0.25);
    sound.play("win");
    setTimeout(() => sound.play("chest"), 600);
    setTimeout(() => box.classList.add("out"), 4200);
    setTimeout(() => box.remove(), 5000);
  }
  /**
   * The gladiator's title: a very big moment. The dark, then the picture
   * slowly rising out of it, the title letter by letter, and the arena's
   * salute going off all over the sky (it can be left only after a while).
   */
  function becomeGladiator() {
    gladiatorDue = false;
    const box = document.createElement("div");
    box.className = "gladiator-card";
    box.innerHTML = `<div class="glad-sky"></div><img alt="" src="${GLADIATOR_ART}" /><p></p>`;
    const title = box.querySelector("p");
    const text = T`Statuss: Gladiators`;
    // letter by letter (each word kept whole on its line)
    let k = 0;
    text.split(" ").forEach((word, w) => {
      if (w) title.appendChild(document.createTextNode(" "));
      const wb = document.createElement("b");
      for (const ch of word) {
        const s = document.createElement("span");
        s.textContent = ch;
        s.style.animationDelay = `${(3.4 + k++ * 0.09).toFixed(2)}s`;
        wb.appendChild(s);
      }
      title.appendChild(wb);
    });
    document.body.appendChild(box);
    sound.duck(true);
    setTimeout(() => sound.play("levelUp"), 900);
    setTimeout(() => sound.play("chest"), 3400);
    setTimeout(() => {
      if (!box.isConnected) return;
      // the salute: wave after wave over the whole sky
      salute(box.querySelector(".glad-sky"), 22, 0.32);
      sound.play("win");
    }, 4200);
    setTimeout(() => box.isConnected && sound.play("win"), 7600);
    let gone = false;
    let ready = false;
    setTimeout(() => (ready = true), 6500);
    const end = () => {
      if (gone || !ready) return;
      gone = true;
      box.classList.add("out");
      setTimeout(() => {
        box.remove();
        sound.duck(false);
        playScene("rexBeaten", { once: true }).then(() => getShip("maximus", { ask: true }));
      }, 900);
    };
    box.addEventListener("click", end);
    setTimeout(end, 13000);
  }
  const GLADIATOR_ART = "assets/view/gladiators.webp";
  function leaveArena() {
    arena = null;
    const rb = els.restartBtn.querySelector("span");
    if (rb) rb.textContent = T`Vēlreiz`;
    document.body.classList.remove("arena", "arena-boss");
    els.arenaHud.hidden = true;
    document.querySelector(".arena-count")?.remove();
  }

  /** Off to drive the pirates away from the mine: fly there and fight. */
  /** The pirates who heard the chest's gold catch the ship on any flight, the mine's too. */
  function armedAmbush(sector) {
    if (!progress.pirateArmed || progress.pirates[progress.pirateArmed]) return false;
    flyThenStart(`${sector}:t1`);
    return true;
  }
  function fightSiege(sector) {
    if (flying || armedAmbush(sector)) return;
    flying = true;
    sound.play("fly");
    starMap.flyTo(`${sector}:t1`).then(() => {
      landAt(`${sector}:t1`);
      flying = false;
      closeMap();
      startPirate(`${sector}:ps`);
    });
  }

  function flyThenStartMine(sector, spot) {
    if (flying || armedAmbush(sector)) return;
    flying = true;
    sound.play("fly");
    starMap.flyTo(`${sector}:t1`).then(() => {
      landAt(`${sector}:t1`);
      flying = false;
      closeMap();
      startMine(sector, spot);
    });
  }

  /** A mining run: 45 seconds of breaking ore; one go per spot, then it recharges. */
  function startMine(sector, spot) {
    const hold = carry();
    const kinds = STOCK_TYPES.filter((t) => hold[t] > 0); // no Novas for a ship that cannot carry them
    const def = L.mineLevel(sector, spot, progress.mineRuns[mineKey(sector, spot)] || 0, kinds);
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    mineRun = { sector, spot };
    stopId = def.id;
    levelStartScore = 0;
    begin(makeState({ ...def, stock: lendStock(), holdCap: carry(), ...shipSpecials() }));
    applySector(sector);
    tutorial.active = false;
    timerStart = performance.now() + 1800;
    const info = L.MINE_SPOTS.find((x) => x.id === spot);
    view.callout(info.name.toUpperCase(), "level");
    view.callout(T`SKALDI RŪDU`, "combo", 700);
    setMessage("", "");
  }
  let flying = false;

  /** The ship flies to the stop on the map, then the room opens. */
  let storyFlight = false; // his ship is flying across the map right now

  /** Which talk when the king comes: the first time; once in the third and once in the fourth sector his own; then he only watches. */
  function kingScene(again, sector) {
    if (!again) return "pirateKing";
    if (sector === 2 && !progress.seen["scene:pirateKing3"]) return "pirateKing3";
    if (sector === 3 && !progress.seen["scene:pirateKing4"]) return "pirateKing4";
    return "pirateKingAgain";
  }
  /** The pirate king looks at who broke his base, says nothing and flies on. */
  function kingVisit({ sector, base }) {
    // the first visit he is a stranger; later he just watches, and Pablo frets
    const again = Object.keys(progress.seen).some((k) => k.startsWith("king:"));
    progress.seen[`king:${base}`] = true;
    progress.kingDue = null;
    saveProgress();
    storyFlight = true;
    // after every word already said (the captain's "my base!"), so his ship is seen arriving
    sceneQueue
      .then(afterTally)
      .then(() => starMap.playKing(base, KING_SHIP, () => playScene(kingScene(again, sector))))
      .finally(() => (storyFlight = false));
  }

  /**
   * The very first voyage starts with the story, on the map: who pulled them
   * here, then his ship showing the way to the first boss.
   */
  function runIntro() {
    storyFlight = true;
    playScene("intro", { once: true })
      .then(() => starMap.playVillain(0, VILLAIN_SHIP))
      .then(() => {
        storyFlight = false;
        return playScene("introChase", { once: true });
      });
  }
  const villainWaits = () => villainSector() !== null;
  /** Where Nezināmais waits beside a boss for us (sector 1, then sector 2), or null. */
  function villainSector() {
    if (storyFlight) return null;
    if (progress.seen["scene:intro"] && !progress.seen["scene:bossMeet"] && !progress.done["0:boss"]) return 0;
    if (progress.seen["scene:villain2Hello"] && !progress.seen["scene:villain2Meet"] && !progress.done["1:boss"]) return 1;
    // sector 3: he waits at its boss too (and laughs if we have turned pirate)
    if (progress.done["1:boss"] && !progress.seen["scene:villain3Meet"] && !progress.done["2:boss"]) return 2;
    // sector 4: he waits at the first black room (his first test), and at the boss after the big crack
    const c = L.sectorLayout(L.CRACK_SECTOR).script;
    if (progress.done["2:boss"] && !progress.seen["scene:villain4Test"] && !progress.done[c.crack]) return 3;
    if (progress.done[c.big] && !progress.seen["scene:villain4Meet"] && !progress.done["3:boss"]) return 3;
    // sector 5: past the police, at its boss, he is the one waiting
    if (progress.done["3:boss"] && !progress.seen["scene:villain5Meet"] && !progress.done[`${L.POLICE_SECTOR}:boss`]) return L.POLICE_SECTOR;
    return null;
  }
  /** Where he waits in his sector: beside the boss, or (sector 4, before the first black room) beside it. */
  function villainAt() {
    const c = L.sectorLayout(L.CRACK_SECTOR).script;
    return villainSector() === 3 && !progress.done[c.crack] ? c.crack : null;
  }
  /** Sector 2: the boss is next, and he has not been seen for a long time. He comes. */
  function villainReturns() {
    if (storyFlight || progress.seen["scene:villain2Call"] || nextStop() !== "1:boss") return;
    storyFlight = true;
    afterTally()
      .then(() => playScene("villain2Call", { once: true }))
      .then(() => starMap.playVillain(1, VILLAIN_SHIP))
      .then(() => {
        storyFlight = false;
        return playScene("villain2Hello", { once: true });
      })
      .finally(() => (storyFlight = false));
  }

  /**
   * The border of sector 3: a guard lets nobody in before they pay. No way
   * round him: pay, or go back and earn it (he would also take Pablo, as a joke).
   */
  const GUARD_SECTOR = 2;

  /**
   * Standing among the pirates. Two bases fallen (two black skulls) make us
   * pirate hunters: a quarter more from every pirate hoard we win. Taking the
   * stranger's ship makes us pirates for good: a third more from treasure
   * rooms, and other pirates leave us alone (nothing taken, nothing given).
   */
  const HUNTER_SKULLS = 2;
  const HUNTER_BONUS = 0.25;
  const PIRATE_TREASURE_BONUS = 0.3;
  // what pirates take when they beat us out on the map (the safe keeps its share)
  const PIRATE_ROB_SHARE = 0.5;
  const pirateHunter = () => !progress.pirateStatus && (progress.skulls || 0) >= HUNTER_SKULLS;
  const hunterCut = (coins) => (pirateHunter() ? Math.round(coins * HUNTER_BONUS) : 0);
  const treasureCut = (coins) => (progress.pirateStatus ? Math.round(coins * PIRATE_TREASURE_BONUS) : 0);
  const GUARD_TOLL = 300;
  // he lets nobody in before they pay, and never the old rattler (a ship from a shop or the light ship will do)
  const FIRST_SHIP = "rattler";
  // he meets us at his border: on the way into his sector, after the boss before it
  const guardBlocks = (id) =>
    L.parseStop(id)?.sector === GUARD_SECTOR &&
    (!progress.guardPaid || progress.ship === FIRST_SHIP) &&
    !Object.keys(progress.done).some((k) => k.startsWith(`${GUARD_SECTOR}:`));
  let guardTalk = null; // the talk with the guard, while it lasts (one at a time)
  function meetGuard() {
    guardTalk = guardTalk || talkToGuard().finally(() => (guardTalk = null));
    return guardTalk;
  }
  async function talkToGuard() {
    if (progress.ship === FIRST_SHIP) {
      // not with that: another ship from the garage, or one from the merchant of sector 2
      const other = progress.ships.some((x) => x !== FIRST_SHIP);
      await playScene("guardShip");
      await playScene(other ? "guardShipSwap" : "guardShipBuy");
      return false;
    }
    if (progress.guardPaid) return true;
    const rich = progress.coins >= GUARD_TOLL;
    const pay = await playScene(progress.seen.guard ? "guardAgain" : "guardMeet", {
      choices: [
        { label: T`Atgriezties`, value: false },
        ...(rich ? [{ label: T`Samaksāt ${GUARD_TOLL}`, value: true, primary: true }] : []),
      ],
    });
    progress.seen.guard = true;
    if (pay) {
      progress.coins -= GUARD_TOLL;
      progress.guardPaid = true;
      saveProgress();
      updateWallet();
      els.mapCoin.textContent = String(progress.coins);
      sound.play("coin");
      await playScene("guardPaid");
      return true;
    }
    saveProgress();
    await playScene(rich ? "guardLeave" : "guardPoor");
    return false;
  }

  /**
   * Leaving sector 3: the guard has heard about the lair in his "pirate-free"
   * sector. As thanks he gives 100 of the toll back (the rest, he says, is spent).
   */
  const GUARD_REFUND = 100;
  // (and on the way to his sector's own boss, before we leave it; later stops if it was missed there)
  const refundDue = (id) =>
    (id === `${GUARD_SECTOR}:boss` || L.parseStop(id)?.sector > GUARD_SECTOR) && progress.guardPaid && progress.done[STRANGER_BASE] && !progress.seen["scene:guardRefund"];
  const guardScoldDue = (id) => progress.pirateStatus && !progress.seen["scene:guardPirate"] && L.parseStop(id)?.sector > GUARD_SECTOR;
  async function guardRefund() {
    if (progress.pirateStatus) {
      // he heard who took the stranger's ship
      progress.seen["scene:guardRefund"] = true;
      await playScene("guardPirate", { once: true });
      saveProgress();
      return;
    }
    await playScene("guardRefund", { once: true });
    progress.coins += GUARD_REFUND;
    saveProgress();
    updateWallet();
    els.mapCoin.textContent = String(progress.coins);
    sound.play("coin");
  }

  let backFromTrap = null; // a trap just broken: the next flight goes back by its fork
  function flyThenStart(id, { via = null } = {}) {
    // after the end, the last planet: only his words, his photo, the end
    if (progress.brussGone && id === `${L.FINALE_SECTOR}:boss`) return void brussMemorial();
    snapshotBoss(id);
    if (flying) return;
    if (!via && backFromTrap && !isTrap(id)) via = backFromTrap;
    // off the light path half way: it goes out
    const lightNext = lightFollow();
    if (lightNext && id !== lightNext) breakLight("away");
    // the last glimmer: the first touch shows the light girl's temple, the second flies there
    if (L.parseStop(id)?.kind === "starsRoom" && !progress.seen["light:temple"]) {
      progress.seen["light:temple"] = true;
      saveProgress();
      sound.play("artifact");
      starMap.render(mapView({ templeReveal: id }));
      return;
    }
    // took the stranger's ship: leaving the guard's sector, he is waiting to tell us what he thinks
    if (guardScoldDue(id) && !guardTalk) {
      progress.seen["scene:guardRefund"] = true;
      guardTalk = playScene("guardPirate", { once: true })
        .then(() => saveProgress())
        .finally(() => (guardTalk = null));
      guardTalk.then(() => flyThenStart(id));
      return;
    }
    if (refundDue(id) && !guardTalk) {
      guardTalk = guardRefund().finally(() => (guardTalk = null));
      guardTalk.then(() => flyThenStart(id));
      return;
    }
    if (guardBlocks(id)) {
      if (!guardTalk) meetGuard().then((paid) => paid && flyThenStart(id));
      return;
    }
    // sector 5: the police stop us at its door
    if (policeDue(id)) {
      maybePolice();
      return;
    }
    // sector 10: before the black hole he takes off the mask
    if ((id === `${L.FINALE_SECTOR}:ht1` || id === `${L.FINALE_SECTOR}:boss`) && !progress.seen["scene:unmask"]) {
      openMap();
      playScene("unmask", { once: true }).then(() => flyThenStart(id));
      return;
    }
    // the tentacles all gone: a short word from old Brūss before the black hole itself
    if (id === `${L.FINALE_SECTOR}:boss` && !progress.seen["scene:finaleReady"]) {
      openMap();
      playScene("finaleReady", { once: true }).then(() => flyThenStart(id));
      return;
    }
    // sector 5: nobody leaves before the fine is paid
    if (policeGate(id)) {
      askPolice().then((paid) => paid && flyThenStart(id));
      return;
    }
    if (isFork(id) || isQuestAsk(id)) {
      openMap();
      if (isQuestAsk(id)) openQuest();
      return;
    }
    const ambush = pendingAmbush(id);
    if (ambush) {
      // pirates catch the ship on the way: the flight stops where they wait
      flying = true;
      sound.play("fly");
      starMap
        .flyTo(ambush)
        .then(() => {
          sound.play("bossWall");
          sound.play("pirates");
          return starMap.playSwoop(ambush);
        })
        .then(() => {
          landAt(ambush);
          flying = false;
          closeMap();
          startPirate(ambush);
        });
      return;
    }
    flying = true;
    sound.play("fly");
    backFromTrap = null;
    // (straight there: back from an outpost it no longer turns at the fork first, that looked like flying off and back)
    starMap.flyTo(id).then(async () => {
      landAt(id);
      // at the first boss he is waiting for us: a word, then he leaves us to it
      const waits = villainSector();
      const crack = L.sectorLayout(L.CRACK_SECTOR).script;
      if (waits === 3 && (id === crack.crack || id === "3:boss")) {
        // sector 4: the first test, and the boss after it
        const scene = id === crack.crack ? "villain4Test" : "villain4Meet";
        progress.seen[`scene:${scene}`] = true;
        await playScene(scene);
        await starMap.villainLeave();
      } else if ((id === "0:boss" && waits === 0) || (id === "1:boss" && waits === 1) || (id === "2:boss" && waits === 2)) {
        if (waits === 2) {
          progress.seen["scene:villain3Meet"] = true;
          await playScene(progress.pirateStatus ? "villain3Pirate" : "villain3Meet");
        } else await playScene(waits === 0 ? "bossMeet" : "villain2Meet", { once: true });
        await starMap.villainLeave();
      } else if (waits === L.POLICE_SECTOR && id === `${L.POLICE_SECTOR}:boss`) {
        await playScene("villain5Meet", { once: true });
        await starMap.villainLeave();
      }
      // an ordinary-looking place on the road: pirates jump us there, not before
      if (isPirate(id) && L.parseStop(id).kind === "pirate" && !progress.pirates[L.parseStop(id).pirate]) {
        sound.play("bossWall");
        sound.play("pirates");
        await starMap.playSwoop(id);
      }
      flying = false;
      closeMap();
      startStop(id, 0, { quiet: true });
    });
  }
  let shownScore = 0;
  /** The voyage's score tile counts this room's coins (traps and the puzzles keep points). */
  const coinTile = () => mode === "timed" && trapId === null;
  /** What the score tile shows: on the voyage the coins (points are told in callouts and on the result), else the points. */
  const shownScoreValue = () => (coinTile() ? state.coins : state.score);
  let scoreTween = 0;

  // ---------- progress ----------

  /** The saved progress (fresh = a brand new player's, ignoring what is saved). */
  function loadProgress(fresh = false) {
    const empty = {
      timedBestLevel: 0,
      timedBestScore: 0,
      timedReached: 1, // (old ladder; kept for migration)
      puzzleBest: {},
      lastMode: "timed",
      assist: "auto",
      coins: 0,
      gems: 0,
      stock: { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 }, // specials in the ship's hold
      ship: "rattler",
      ships: ["rattler"], // owned
      mineSpots: {}, // "sector:spot" => time (ms) when it is ready again
      mineRuns: {}, // "sector:spot" => runs so far (each gets a new field)
      mineUsed: {}, // "sector:spot" => runs since the shaft was last filled
      sieges: {}, // sector => true while pirates besiege its mine
      radio: {}, // sector => true once the receiver has picked up its black anomaly
      crystals: 0, // mine crystals: each fills a dry shaft again
      visited: {}, // extras (shops) the ship has been to: id => true
      bought: {}, // "shopId:itemId" => how many bought
      capsules: { 25: 0, 50: 0, 75: 0, 100: 0 }, // time capsules in the hold, by %
      secrets: {}, // secret road id => true once its treasure map is bought
      outposts: {}, // trap id => { at: first sale of this period (ms) | null, bought: { itemId: n } }
      pirates: {}, // pirate id => "won" | "lost" | "base" (base taken after a loss)
      pirateTries: {}, // pirate stop or base id => attempts (each gets a new field)
      pirateArmed: null, // a chest attack waiting for the next flight
      pirateTier: {}, // how big a chest raid's crew is (by how much was dug: GREED)
      artifacts: {}, // artifact id => level (true = level 1, from older saves)
      hikes: {}, // "shopId:itemId" => true once the merchant raised the price
      chases: {}, // chase id => "Y" (chased the stranger) | "N" (let him go)
      catchTries: {}, // catch stop id => attempts (each gets a new field)
      challengeTries: {}, // trap id => single-attempt retries from its outpost
      wrecks: {}, // trap id => "open" (broken in a single attempt) | "done" (the wreck's ship taken)
      pirateStolen: {}, // pirate id => coins they took (their base gives half back)
      light: {}, // sector => steps of its light path played in order
      portals: {}, // sector => "open" once its light path is walked
      realm: {}, // sector => light-realm locations won (the golden room comes last)
      chestTries: {}, // chest room id => attempts (each gets a new field)
      diamonds: null, // the merchant's job (three black diamonds): { stage } once he has called
      sold: {}, // artifact id => what the merchant paid for it (buying it back costs more)
      sfx: true,
      music: true,
      feel: true, // vibration (haptics)
      tutorialDone: false,
      karma: false, // earned by helping the stranger (and being robbed)
      seen: {}, // first-time hints already shown (rainbow, bank ...)
      done: {}, // stop id => true once finished (levels and broken traps)
      routes: {}, // fork id => "L" | "R": the branch taken first (to the trap)
      traps: {}, // trap id => points collected so far
      trapTries: {}, // trap id => attempts so far (each gets a new field)
      mapVersion: 0,
    };
    let saved = empty;
    try {
      if (!fresh) saved = { ...empty, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
    } catch {
      saved = empty;
    }
    // the hold used to carry rainbows only
    if (typeof saved.bank === "number") {
      saved.stock = { rainbow: saved.bank, nova: 0, laser: 0, fire: 0, ...(saved.stock || {}) };
      delete saved.bank;
    }
    saved.stock = { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, ...saved.stock };
    saved.capsules = { 25: 0, 50: 0, 75: 0, 100: 0, ...saved.capsules };
    // sector 4 used to have forks (and a time loop): an older save is moved onto its new road, part by part
    {
      const done = saved.done || {};
      const routes = saved.routes || {};
      const old = Object.keys(done).filter((id) => /^3:(f\d|z\d|lp\d|t[23])/.test(id));
      if (old.length || Object.keys(routes).some((k) => /^3:f/.test(k))) {
        const c = L.sectorLayout(L.CRACK_SECTOR).script;
        const had = (re) => Object.keys(done).some((id) => re.test(id));
        const mark = (ids) => ids.forEach((id) => (done[id] = true));
        const layout = L.sectorLayout(L.CRACK_SECTOR);
        if (done["3:boss"]) mark(L.playOrder(L.CRACK_SECTOR, {}).stops.filter((id) => L.parseStop(id).kind !== "pirate"));
        else {
          if (had(/^3:(f1|z\d|lp)/) || done[c.crack]) mark([...layout.road, c.crack]);
          if (done[c.siege]) mark([...layout.road, c.crack, ...c.east]);
          if (had(/^3:f2/) || done["3:t2"]) mark([c.lone, c.monster]);
          if (done["3:t2"] || done["3:p1"]) mark([...c.rift, c.big]);
          if (had(/^3:f3/)) mark([c.last[0]]);
        }
        for (const id of old) delete done[id];
        for (const k of Object.keys(routes)) if (/^3:f/.test(k)) delete routes[k];
        saved.done = done;
        saved.routes = routes;
      }
    }
    // sector 5: an older version gave the three old maps away; such a save keeps them
    if (saved.seen && saved.seen["scene:policeMaps"] && saved.oldMapsGiven === undefined) saved.oldMapsGiven = true;
    // the receiver: anomalies already on the map in an older save stay there without the radio call
    saved.radio = saved.radio || {};
    if (saved.artifacts && saved.artifacts.receiver)
      for (let s = 0; s < 10; s++) {
        const a = L.anomalyFor(s);
        if (a && saved.done && !saved.radioV2 && (saved.done[`${s}:r2`] || saved.done[a.id])) saved.radio[s] = true;
      }
    // (that was for older saves only: since the receiver calls when its anomaly can be reached, never again)
    saved.radioV2 = true;
    // the stranger's ship parks at the bar once he has the receiver to give (older saves)
    if (saved.artifacts && saved.artifacts.receiver && !saved.pirateStatus) saved.strangerParked = true;
    // a hidden room opened before the light upgrades were put in them: they are given now
    saved.artifacts = saved.artifacts || {};
    saved.seen = saved.seen || {};
    for (const [sec, art] of Object.entries(L.HIDDEN_ARTIFACTS)) {
      const opened = Object.entries(saved.wrecks || {}).some(([trap, st]) => st === "done" && trap.startsWith(`${sec}:t`));
      if (opened && !saved.artifacts[art]) {
        saved.artifacts[art] = 1;
        saved.looksDue = [...(saved.looksDue || []), art];
      }
    }
    // (pirate status alone no longer hands over the stranger's ship: Rex's warehouse job makes pirates too.
    // A ship given that way while it still stands parked at the bar is taken back: it is won from the Fire Spear's captain)
    // Brūss's path came late: the levels already flown count a thousand points each
    if (saved.pathPoints === undefined && saved.done) saved.pathPoints = 1000 * Object.keys(saved.done).filter((id) => L.levelNumber(id, saved.routes || {})).length;
    const raided = Object.keys(saved.pirateTries || {}).some((k) => /:lr$/.test(k));
    if ((saved.strangerParked || !raided) && Array.isArray(saved.ships) && saved.ships.includes("stranger")) {
      saved.ships = saved.ships.filter((x) => x !== "stranger");
      if (saved.ship === "stranger") saved.ship = saved.ships.includes("breaker") ? "breaker" : saved.ships[0] || "rattler";
    }
    // the light path now runs from the boss back down: steps walked on the old path are void
    if (saved.lightVersion !== 2) {
      saved.light = {};
      saved.lightVersion = 2;
    }
    // the Nova formula is gone (the ship decides what it can make)
    saved.artifacts = saved.artifacts || {};
    delete saved.artifacts.nova;
    // the turbo drill is gone (the mine runs on its crystal's ten runs)
    delete saved.artifacts.drill;
    // (the Fire Spear already taken back by force in an older save: Rex's bets for it are over)
    if (saved.rexDebt !== undefined || saved.seen?.["scene:rexRadio"]) saved.spearStolen = true;
    return migrate(saved);
  }

  /**
   * Players from the old 1–40 ladder: every sector they had passed counts as
   * done (left branches first), and the road of the sector they were in is
   * done as far as they had come, so nothing they reached is locked.
   */
  function migrate(saved) {
    if (saved.mapVersion >= 2) return saved;
    saved.done = saved.done || {};
    saved.routes = {};
    saved.traps = {};
    saved.trapTries = {};
    const reached = saved.timedReached || 1;
    for (let s = 0; s * 10 < reached - 1; s++) {
      const layout = L.sectorLayout(s);
      const passed = Math.min(10, reached - 1 - s * 10); // old levels of this sector behind the player
      if (passed >= 10) {
        for (const f of layout.forks) saved.routes[f.id] = "L";
        for (const id of L.playOrder(s, saved.routes).stops) saved.done[id] = true;
      } else {
        layout.road.slice(0, passed).forEach((id) => (saved.done[id] = true));
      }
    }
    saved.mapVersion = 2;
    return saved;
  }

  /**
   * The last few steps the game took, kept as it goes (the note after a crash
   * shows them: where it was heading when the phone closed it).
   */
  const trail = [];
  let trailBefore = []; // the last run's steps (read before this run writes its own)
  try {
    trailBefore = JSON.parse(localStorage.getItem("space-sliders.trail") || "[]");
  } catch (e) {
    trailBefore = [];
  }
  function mark(step) {
    trail.push(`${new Date().toTimeString().slice(3, 8)} ${step}`);
    if (trail.length > 8) trail.shift();
    try {
      localStorage.setItem("space-sliders.trail", JSON.stringify(trail));
    } catch (e) {
      /* (no storage: nothing to note) */
    }
  }

  /** The stop the player goes to next: a level, a trap, or a fork to decide. */
  function nextStop() {
    for (let s = 0; ; s++) {
      const order = L.playOrder(s, progress.routes);
      const open = order.stops.find((id) => !progress.done[id]);
      if (open) return open;
      if (order.pending) return order.pending;
    }
  }

  const isFork = (id) => /:f\d+$/.test(id);
  const isTrap = (id) => /:t\d+$/.test(id);
  const isQuestAsk = (id) => /:q$/.test(id);
  const isAmbush = (id) => /:qa$/.test(id);
  const isPirate = (id) => /:(p\d+b?|h\d+)$/.test(id);
  const isLoopMark = (id) => /:lp\d$/.test(id);

  /**
   * The phone's battery: endless glows that animate a shadow, a filter or
   * a colour make the browser repaint them 60 times a second. Each such loop
   * is set to move in a few steps per beat instead (it still pulses, the
   * phone repaints it ten times less). Transforms and opacity are left smooth.
   */
  let calmAt = 0;
  const calmed = new WeakSet();
  const SMOOTH = new Set(["opacity", "transform", "translate", "scale", "rotate"]);
  let mapAwake = true;
  function calmLoops() {
    for (const a of document.getAnimations()) {
      if (calmed.has(a) || a.playState !== "running" || !a.effect) continue;
      calmed.add(a);
      if (a.effect.getTiming().iterations !== Infinity) continue;
      const props = new Set((a.effect.getKeyframes() || []).flatMap((k) => Object.keys(k)).filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)));
      if ([...props].every((p) => SMOOTH.has(p))) continue;
      // a loop that repaints (a pulsing shadow, a filter): it would keep the page redrawn every frame of
      // the game. Its movement (scale, turn, fade) stays, on the graphics chip; the repainting part goes
      // (its looks rest at the element's own style)
      const frames = a.effect.getKeyframes().map((k) => {
        const f = { offset: k.offset, easing: k.easing };
        for (const p of Object.keys(k)) if (SMOOTH.has(p)) f[p] = k[p];
        return f;
      });
      const keep = [...props].filter((p) => SMOOTH.has(p));
      const el = a.effect.target;
      const timing = a.effect.getTiming();
      const at = a.currentTime || 0;
      a.cancel();
      if (!keep.length || !el) continue;
      const again = el.animate(frames, { duration: timing.duration, delay: timing.delay, direction: timing.direction, iterations: Infinity, easing: timing.easing, pseudoElement: a.effect.pseudoElement || undefined });
      again.currentTime = at;
      calmed.add(again);
    }
  }
  /** Play any stop: a level, a trap, the pirates' base, or open the map for a decision. */
  function startStop(id, score = 0, { quiet = false } = {}) {
    mark(`start ${id}`);
    // (who we were most of the way: a level counted as pirate or as treasure hunter)
    progress.roleLevels = progress.roleLevels || { pirate: 0, hunter: 0 };
    progress.roleLevels[progress.pirateStatus ? "pirate" : "hunter"] += 1;
    snapshotSector(id);
    snapshotBoss(id);
    // pirates wait on the way ("Tālāk" from a result): they swoop in on the map first
    const jumped = isPirate(id) ? L.parseStop(id).kind === "pirate" && !progress.pirates[L.parseStop(id).pirate] : pendingAmbush(id);
    if (!quiet && jumped) {
      openMap();
      requestAnimationFrame(() => flyThenStart(id));
      return;
    }
    if (guardBlocks(id) || refundDue(id) || guardScoldDue(id) || policeDue(id) || policeGate(id) || ((id === `${L.FINALE_SECTOR}:ht1` || id === `${L.FINALE_SECTOR}:boss`) && !progress.seen["scene:unmask"]) || (id === `${L.FINALE_SECTOR}:boss` && !progress.seen["scene:finaleReady"])) {
      // the border guard (and the police) stand on the map, not in a level
      openMap();
      flyThenStart(id);
      return;
    }
    if (isFork(id)) openMap();
    else if (isQuestAsk(id)) {
      openMap();
      openQuest();
    } else if (id === L.sectorLayout(L.CRACK_SECTOR).script.siege && !progress.done[id]) startCrackSiege();
    else if (isTrap(id)) startTrap(id);
    else if (isAmbush(id)) startAmbush(id);
    else if (isPirate(id)) startPirate(id);
    else if (id === JAIL) enterJail();
    else if (id === CAVE_TRAP) springCaveTrap();
    else if (id === CAVE_DOOR) enterCave();
    else if (/:([xy]c|gp)$/.test(id)) startChestRoom(id);
    else if (/:wk\d*$/.test(id)) startWreck(id);
    else if (/:cc$/.test(id)) (progress.kaiBeaten ? followEnd(id) : startCatch(id));
    else if (isLoopMark(id)) openMap();
    else if (/:ar$/.test(id)) openArenaSheet();
    else if (id === `${L.POLICE_SECTOR}:by1` && rexBetDue()) rexLastChance(() => startLevel(id, score));
    // sector 7: the white road (bright light levels), its last room the light girl's
    else if (/:w(\d|s)$/.test(id)) startLight(id);
    else startLevel(id, score);
  }

  /** Where the ship waits on the map: the stop played just before `next` (null at a sector start). */
  function shipStop(next) {
    const sector = Number(String(next).split(":")[0]);
    const order = L.playOrder(sector, progress.routes).stops;
    const i = order.indexOf(next);
    if (i > 0) return order[i - 1];
    if (i < 0) return order[order.length - 1] || null; // a decision after the last stop
    return null;
  }

  function ship() {
    return SHIPS.find((s) => s.id === progress.ship) || SHIPS[0];
  }

  /**
   * What the ship flown now can take into a level: its own arsenal (the kinds
   * it can use, and how many of each at once).
   */
  const carry = () => ({ ...NO_STOCK, ...shipHold(ship()) });
  /**
   * The store of specials is ours, not a ship's: one pool, as big for each
   * kind as the biggest hold among our ships. A ball bought once serves every
   * ship that has that kind in its arsenal (each takes in what its own hold allows).
   */
  function poolCap() {
    const out = { ...NO_STOCK };
    for (const id of progress.ships) {
      const sh = SHIPS.find((x) => x.id === id);
      if (!sh) continue;
      const hold = shipHold(sh);
      for (const t of STOCK_TYPES) out[t] = Math.max(out[t], hold[t] || 0);
    }
    return out;
  }
  /** Saves from the days of an arsenal per ship: it all goes back into the one pool. */
  function mergeArsenal() {
    if (!progress.arsenal) return;
    const cap = poolCap();
    for (const sid of Object.keys(progress.arsenal)) for (const t of STOCK_TYPES) progress.stock[t] = Math.min(cap[t], (progress.stock[t] || 0) + (progress.arsenal[sid][t] || 0));
    delete progress.arsenal;
  }
  /**
   * Into a level the ship takes from the pool what its own arsenal holds;
   * the pool follows it by changes only: a ball spent aboard is one less in
   * the pool, one won is one more. (Never a copy of the pool from the start:
   * whatever changed the pool meanwhile, a shop, the anomaly giving its hold
   * back, stays.)
   */
  let lent = null; // { last: what was aboard when the pool was last settled, state: the level it is for }
  /** A level still running is settled (its balls back in the pool), then never again. */
  function settleRunning() {
    if (state && state.status === "playing" && !state.arena && lent && lent.state === state && !state.stockSettled) {
      const aboard = { ...state.stock };
      if (state.armed) aboard[state.armed.type] += 1;
      progress.stock = poolAfter(aboard);
    }
    if (state) state.stockSettled = true;
  }
  function lendStock({ anomaly = false } = {}) {
    settleRunning();
    // out of an anomaly room: what it drank is back before the next level takes its share
    if (!anomaly) restoreAnomalyHold();
    const hold = carry();
    const out = { ...NO_STOCK };
    for (const t of STOCK_TYPES) out[t] = Math.min(progress.stock[t] || 0, hold[t] || 0);
    lent = { last: { ...out }, state: null };
    return { ...out };
  }
  /** The pool after what is aboard now changed (spent, won): only the change counts. */
  // (balls found in a room are ours only once the room is won: while it runs, and when it is lost or
  // started again, only what was spent counts; `keep` at a won end banks the rest)
  function poolAfter(aboard, keep = false) {
    if (!lent || !state || lent.state !== state || state.stockSettled) return { ...NO_STOCK, ...progress.stock };
    const cap = poolCap();
    const out = { ...NO_STOCK, ...progress.stock };
    for (const t of STOCK_TYPES) {
      const now = aboard[t] || 0;
      const was = lent.last[t] || 0;
      if (now === was || (now > was && !keep)) continue;
      out[t] = Math.max(0, Math.min(Math.max(cap[t], out[t]), out[t] + now - was));
      lent.last[t] = now;
    }
    return out;
  }
  /** The specials the ship flown now makes in a level: a kind its own hold has room for. */
  const shipMakes = (kind) => (shipHold(ship())[kind] || 0) > 0;
  /** A level's special-ball settings for the ship flown now. */
  const shipSpecials = () => ({ nova: shipMakes("nova"), coreNova: shipMakes("nova"), laser: shipMakes("laser"), fire: shipMakes("fire"), tblast: shipMakes("tblast"), white: shipMakes("white"), black: shipMakes("black"), blast: shipMakes("blast"), chain: shipMakes("chain") });

  /** A ship's hold: the light ship grows with every golden room (+2 Rainbows, +1 Nova a level). */
  function shipHold(sh) {
    const lv = isLightShip(sh.id) ? artLevel("lightCore") : 0;
    // each upgrade: one rainbow and one Nova more
    // (Stars: its light balls grow instead of Novas)
    if (sh.id === "stars") return { ...sh.hold, rainbow: sh.hold.rainbow + lv, white: (sh.hold.white || 0) + lv };
    return { ...sh.hold, rainbow: sh.hold.rainbow + lv, nova: sh.hold.nova + lv };
  }
  /** The biggest time capsule a level may carry: +25% until the light ship's first upgrade. */
  const capsuleCap = () => L.ARTIFACTS.lightCore.power[artLevel("lightCore")];

  /** An artifact's level (0 = not found yet). */
  function artLevel(id) {
    // the time sands grow by themselves: a level for every sector whose boss is beaten
    if (id === "sands") return Math.min(L.artifactMax("sands"), Array.from({ length: 10 }, (_, s) => progress.done[`${s}:boss`]).filter(Boolean).length);
    const v = progress.artifacts[id];
    return v === true ? 1 : Number(v) || 0;
  }

  /** What an artifact does at the level it has (0 if not found). */
  function artPower(id) {
    return L.ARTIFACTS[id].power[Math.min(artLevel(id), L.artifactMax(id))] || 0;
  }

  /** The hold follows the live level: rainbows taken out are spent. */
  function syncBank() {
    // (the arena brings no specials of ours: nothing to settle)
    if (state && state.mode === "timed" && !state.arena) {
      const aboard = { ...state.stock };
      if (state.armed) aboard[state.armed.type] += 1;
      progress.stock = poolAfter(aboard);
    }
    saveProgress();
  }

  const Prefs = nativePlugin("Preferences");
  let prefsTimer = 0;
  function saveProgress() {
    let text = "";
    try {
      text = JSON.stringify(progress);
      localStorage.setItem(STORAGE_KEY, text);
    } catch {
      /* storage unavailable (private mode): progress just isn't kept */
    }
    // (CrazyGames: also in the player's CrazyGames account, through its SDK's data module)
    if (text && window.__cgData) {
      try {
        window.__cgData.setItem(STORAGE_KEY, text);
      } catch {
        /* (the portal's store refused: the browser's copy stays) */
      }
    }
    // (a player with a progress code: the cloud copy follows, a little later)
    if (text) cloudSoon();
    // (the iPhone app: also in its own storage, which iOS never clears the way it may clear a web view's)
    if (Prefs && text) {
      clearTimeout(prefsTimer);
      const write = () => (window.__prefsPending ? (prefsTimer = setTimeout(write, 300)) : Prefs.set({ key: STORAGE_KEY, value: JSON.stringify(progress) }).catch(() => {}));
      prefsTimer = setTimeout(write, 400);
    }
  }

  // ---------- level flow ----------

  function startLevel(id, score = 0, { showTutorial = true } = {}) {
    const p = L.parseStop(id);
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    mineRun = null;
    stopId = id;
    const secretLevel = p.kind === "secret";
    const chaseLevel = p.kind === "chase";
    levelNo = L.levelNumber(id, progress.routes) || 1;
    const n = levelNo;
    levelStartScore = score;
    const def = quietHelp(L.levelDef(id), id);
    // the biggest time capsule in the hold rides along; it fires only if time runs out
    begin(makeState({ ...def, score, stock: lendStock(), holdCap: carry(), ...shipSpecials(), overflow: progress.karma ? KARMA_OVERFLOW : 1, capsule: loadedCapsule(), sands: artPower("sands"), sandsMoves: Math.min(4, artLevel("sands")) }));
    showCapsuleSlot(true);
    progress.lastMode = "timed";
    saveProgress();
    // a short intro before the bar starts to drain
    applySector(p.sector);
    const sector = SECTORS.sectorFor(p.sector);
    const newChapter = p.kind === "road" && p.i === 1 && p.sector > 0;
    timerStart = performance.now() + (newChapter ? 2200 : 1300);
    if (def.boss) timerStart = performance.now() + 2600;
    if (newChapter) {
      view.callout(sector.name.toUpperCase(), "level");
      view.callout(T`${state.size}×${state.size} · ${state.colors.length} KRĀSAS`, "combo", 700);
    } else if (def.boss) {
      if (p.kind === "crackBoss") sound.play("rift");
      // the first time at this boss: his own picture, the whole screen (the bar waits for it)
      const intro = bossIntroArt(def, p);
      if (intro && !progress.seen[`bossIntro:${id}`]) {
        progress.seen[`bossIntro:${id}`] = true;
        saveProgress();
        timerStart = performance.now() + 2600 + 3400;
        bossIntro(intro, def.boss.name);
      }
      view.callout(T`BOSS!`, "lose");
      view.callout(def.boss.name.toUpperCase(), "combo", 700);
    } else if (p.kind === "kingBase") {
      trapAlarm();
    } else if (p.kind === "fakeShop") {
      // the "merchant's" warehouse: it flickers… and it is a trap
      view.callout(T`TIRGOTĀJA NOLIKTAVA?!`, "lose");
      view.callout(T`IZTURI ${state.waves} VIĻŅUS`, "combo", 700);
    } else if (secretLevel) {
      view.callout(T`SLEPENAIS CEĻŠ`, "level");
    } else if (chaseLevel) {
      view.callout(progress.kaiBeaten ? T`SEKOJAM KAIAM` : T`PAKAĻDZĪŠANĀS`, "lose");
      view.callout(`${p.j}/${L.extrasFor(p.sector).chase.levels.length}`, "combo", 700);
    } else {
      view.callout(T`LĪMENIS ${n}`, "level");
    }
    if (def.branchName && p.j === 1) view.callout(def.branchName.toUpperCase(), "combo", 700);
    setMessage("", "");
    if (showTutorial && id === "0:r1" && !progress.tutorialDone) startTutorial();
    else tutorial.active = false;
  }

  // ---------- the villain's trap ----------

  /**
   * A trap round: endless waves on a short clock. Points from every round
   * add up; when the total reaches the goal the lock breaks and the boss opens.
   */
  /** A broken trap tried again from its outpost: one go, CHALLENGE points, nothing banked. */
  let trapChallenge = false;

  function startTrap(id, challenge = false) {
    // the sector's other traps are held by pirates: an ordinary pirate fight frees the place
    const held = !challenge && !progress.done[id] ? L.heldTrap(id) : null;
    if (held) {
      startPirate(held);
      trapAlarm(L.BARS[id] ? T`PIRĀTI IEŅĒMUŠI BĀRU!` : T`PIRĀTI IEŅĒMUŠI ŠO VIETU!`, false);
      return;
    }
    const p = L.parseStop(id);
    trapChallenge = challenge;
    mode = "timed";
    trapId = id;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    mineRun = null;
    stopId = id;
    levelStartScore = 0;
    const tries = challenge ? 7 + (progress.challengeTries[id] || 0) : progress.trapTries[id] || 0;
    const def = L.trapLevel(id, tries);
    if (challenge) def.goal = L.TRAP.challenge;
    const banked = challenge ? 0 : progress.traps[id] || 0;
    trapFresh = !banked && !progress.trapTries[id];
    begin(makeState({ ...def, scoreGoal: Math.max(1, def.goal - banked), stock: lendStock(), holdCap: carry(), ...shipSpecials() }));
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    timerStart = performance.now() + 2400;
    trapAlarm();
    view.callout(T`PĀRSLOGO SLĒDZENI`, "combo", 1900);
    // (from sector 4 on, each trap is its own kind: its name follows)
    if (def.name) setTimeout(() => view.callout(T(def.name).toUpperCase(), "combo", 1700), 2000);
    setMessage("", "");
    drawTrapRing();
  }

  /**
   * We have flown into a trap: a big red "SLAZDS!" blinks over everything, and
   * the room keeps a red pulse at its edges while we are in it.
   */
  const ALARM_MS = 2400;
  let alarmAt = -1e9;
  function trapAlarm(text = T`SLAZDS!`, trap = true) {
    // a room set up behind the lobby or the map (on start): no alarm over them
    if (!els.lobbyScreen.hidden || !els.mapScreen.hidden) return;
    alarmAt = performance.now();
    sound.play(trap ? "trap" : "pirates");
    if (trap) els.board.classList.add("trap-room");
    document.querySelector(".trap-alarm")?.remove();
    const a = document.createElement("div");
    // (a long warning, like the pirates' ones, goes in smaller letters)
    a.className = `trap-alarm${text.length > 12 ? " long" : ""}`;
    a.setAttribute("role", "alert");
    a.textContent = text;
    document.body.appendChild(a);
    sound.play("bossWall");
    setTimeout(() => a.remove(), ALARM_MS);
  }

  /** A ring around the field that fills with the points collected towards the lock. */
  function drawTrapRing() {
    let ring = els.board.querySelector(".trap-ring");
    if (!ring) {
      ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      ring.setAttribute("class", "trap-ring");
      ring.setAttribute("viewBox", "0 0 100 100");
      ring.setAttribute("aria-hidden", "true");
      ring.innerHTML = '<rect class="trap-ring-track" x="1" y="1" width="98" height="98" rx="8" pathLength="100"/><rect class="trap-ring-fill" x="1" y="1" width="98" height="98" rx="8" pathLength="100"/>';
      els.board.appendChild(ring);
    }
    const t = trapProgress();
    ring.querySelector(".trap-ring-fill").setAttribute("stroke-dasharray", `${Math.min(100, (t.total / t.goal) * 100).toFixed(1)} 100`);
  }

  // ---------- the stranger's quest ----------

  let questAsked = null;
  function openQuest(id = nextStop()) {
    if (!isQuestAsk(id)) return;
    questAsked = id;
    playScene("kaijaAsk", {
      choices: [
        { label: T`Lidot garām`, value: false },
        { label: T`Palīdzēt`, value: true, primary: true },
      ],
    }).then((yes) => yes !== undefined && answerQuest(yes));
  }

  function answerQuest(yes) {
    const ask = questAsked;
    if (!ask) return;
    progress.routes[ask] = yes ? "Y" : "N";
    saveProgress();
    sound.play(yes ? "forge" : "ui");
    openMap();
    if (yes) setTimeout(() => flyThenStart(nextStop()), 400);
  }

  // ---------- comic scenes ----------

  const STORY = window.SlidersStory;
  let comic = null; // the scene being shown: { lines, k, typing, choices, resolve }

  /**
   * Play a scene from src/data/story.js like a comic: the speaker's picture
   * rises at their side, their words type out in a bubble, a tap goes on.
   * With `choices` ([{ label, value, primary }]) the last line waits for an
   * answer. Resolves with the chosen value (or undefined). A scene marked
   * `once` plays only the first time.
   */
  let sceneQueue = Promise.resolve();
  /** The light girl follows some moments with a word of her own (each once). */
  const GODDESS_AFTER = { pabloLight: "goddessAqua", brussLight: "goddessCape" };
  function playScene(id, opts = {}) {
    const run = playSceneOnly(id, opts);
    const next = GODDESS_AFTER[id];
    return next ? run.then((v) => (progress.seen[`scene:${next}`] ? v : wait(600).then(() => playSceneOnly(next, { once: true })).then(() => v))) : run;
  }
  function playSceneOnly(id, { choices = null, once = false } = {}) {
    // (the very end: nobody else calls in the middle of it)
    if (finaleEnding && !["finaleEnd", "finaleCry", "finaleAfter"].includes(id)) return Promise.resolve(undefined);
    mark(`scene ${id}`);
    const key = `scene:${id}`;
    if (once && progress.seen[key]) return Promise.resolve(undefined);
    progress.seen[key] = true;
    saveProgress();
    // one scene at a time: a scene asked for while another is open waits its turn
    const shown = sceneQueue.then(afterTally).then(() => showScene(id, choices));
    sceneQueue = shown.catch(() => {});
    return shown;
  }

  let comicGlitch = 0; // the flicker of a false face (sector 4)
  function showScene(id, choices) {
    logEntry("scene", id);
    return new Promise((resolve) => {
      // (after the end Brūss is gone: whatever he would have said, old Brūss says)
      const gone = progress.brussGone && !finaleEnding;
      const old = STORY.CAST.oldBruss.poses;
      const lines = gone ? STORY.SCENES[id].map((l) => (l.who === "bruss" ? { ...l, who: "oldBruss", pose: old[l.pose] ? l.pose : "calm" } : l)) : STORY.SCENES[id];
      comic = { id, lines, k: -1, typing: null, choices, resolve };
      for (const face of [els.comicLeft, els.comicRight]) {
        face.removeAttribute("src");
        delete face.dataset.src;
      }
      els.comicLeft.className = "comic-face side-left";
      els.comicRight.className = "comic-face side-right";
      els.comicChoices.hidden = true;
      els.comicSkip.hidden = Boolean(choices);
      els.comic.classList.toggle("in-level", els.mapScreen.hidden && Boolean(state && state.status === "playing"));
      els.comic.hidden = false;
      document.body.classList.add("comic-on");
      sound.duck(true);
      comicNext();
    });
  }

  function comicNext() {
    const c = comic;
    if (!c) return;
    if (c.typing) {
      // a tap while typing shows the whole line
      clearInterval(c.typing.timer);
      els.comicText.textContent = c.typing.text;
      c.typing = null;
      comicAfterLine();
      return;
    }
    if (!els.comicChoices.hidden) return;
    c.k += 1;
    if (c.k >= c.lines.length) return comicEnd(undefined);
    const line = c.lines[c.k];
    const who = STORY.CAST[line.who];
    // allies on the left, a guest (Kais, Nezināmais) on the right; with a
    // guest in the scene, Pablo joins Brūss's side
    const guest = c.lines.some((l) => STORY.CAST[l.who].side === "right" && l.who !== "pablo");
    const side = line.who === "pablo" && guest ? "left" : who.side;
    const face = side === "left" ? els.comicLeft : els.comicRight;
    const other = face === els.comicLeft ? els.comicRight : els.comicLeft;
    const src = who.poses[line.pose];
    // (`dark`: only a voice in the dark, no face yet)
    if (line.dark) {
      for (const f of [els.comicLeft, els.comicRight]) f.classList.remove("on", "speaking");
    } else if (face.dataset.src !== src) {
      face.dataset.src = src;
      face.dataset.who = line.who;
      face.src = src;
      face.classList.remove("pop");
      void face.offsetWidth;
      face.classList.add("pop");
    }
    if (!line.dark) {
      face.classList.add("on", "speaking");
      other.classList.remove("speaking");
    }
    // a face that is not what it seems: now and then, for a blink, it is someone else's
    clearInterval(comicGlitch);
    face.classList.remove("glitching");
    if (line.glitch) {
      const alt = STORY.CAST[line.glitch.who].poses[line.glitch.pose];
      // `times`: only that many blinks, and very short ones ("did I really see that?")
      let left = line.glitch.times || Infinity;
      const blink = left === Infinity ? 90 + Math.random() * 90 : 55 + Math.random() * 30;
      comicGlitch = setInterval(() => {
        if (Math.random() < (left === Infinity ? 0.45 : 0.5)) return;
        face.src = alt;
        face.classList.add("glitching");
        setTimeout(() => {
          face.src = src;
          face.classList.remove("glitching");
        }, blink);
        if (--left <= 0) clearInterval(comicGlitch);
      }, left === Infinity ? 700 : 1100);
    }
    els.comicPanel.className = `comic-panel from-${side}`;
    els.comicName.textContent = T(who.name);
    els.comicName.style.color = who.color;
    // the words type out
    const text = I18N.sceneLine(c.id, c.k, line.text);
    let n = 0;
    els.comicText.textContent = "";
    sound.play("dialog");
    c.typing = {
      text,
      timer: setInterval(() => {
        n = Math.min(text.length, n + 2);
        els.comicText.textContent = text.slice(0, n);
        if (n >= text.length) {
          clearInterval(c.typing.timer);
          c.typing = null;
          comicAfterLine();
        }
      }, 22),
    };
  }

  /** After the last line of a scene with choices: the answers appear. */
  function comicAfterLine() {
    const c = comic;
    if (!c || !c.choices || c.k < c.lines.length - 1) return;
    els.comicChoices.innerHTML = "";
    for (const ch of c.choices) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn ${ch.primary ? "primary" : "secondary"}`;
      btn.textContent = ch.label;
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        comicEnd(ch.value);
      });
      els.comicChoices.appendChild(btn);
    }
    els.comicChoices.hidden = false;
  }

  function comicEnd(value) {
    const c = comic;
    if (!c) return;
    if (c.typing) clearInterval(c.typing.timer);
    clearInterval(comicGlitch);
    for (const f of [els.comicLeft, els.comicRight]) f.classList.remove("glitching");
    comic = null;
    els.comic.hidden = true;
    document.body.classList.remove("comic-on");
    els.comicChoices.hidden = true;
    els.comicChoices.innerHTML = "";
    sound.duck(overlayOpen());
    // back in a level: a breath before the clock runs again
    if (state && state.status === "playing") timerStart = Math.max(timerStart, performance.now() + 700);
    c.resolve(value);
  }

  // ---------- story dialogs ----------

  let storyAnswer = null;
  /** A character speaks: a card with one or two answers (no = null for a single button). */
  function story({ kicker, title, text, yes, no = null, onYes, onNo = null, art = null, wide = false }) {
    els.storyArt.hidden = !art;
    if (art) {
      els.storyArt.src = art;
      els.storyArt.classList.toggle("wide", wide);
      // the picture flies in
      els.storyArt.classList.remove("arrive");
      void els.storyArt.offsetWidth;
      els.storyArt.classList.add("arrive");
    }
    els.storyKicker.textContent = kicker;
    els.storyTitle.textContent = title;
    els.storyText.textContent = text;
    els.storyYes.textContent = yes;
    els.storyNo.hidden = !no;
    els.storyNo.textContent = no || "";
    storyAnswer = { onYes, onNo };
    els.storySheet.hidden = false;
    sound.duck(true);
    els.storyYes.focus();
  }

  function answerStory(yes) {
    const a = storyAnswer;
    storyAnswer = null;
    els.storySheet.hidden = true;
    sound.duck(overlayOpen());
    const fn = a && (yes ? a.onYes : a.onNo);
    if (fn) fn();
  }

  // ---------- the chase ----------

  /** The chase of a sector, if the stranger is there to be chased and nobody has decided yet. */
  function chaseOffer(sector) {
    const c = extrasInfo(sector).chase;
    return c && c.offered && !c.answer ? c : null;
  }

  /**
   * Kais shows up at the fork and flees: no question, we are after him. The
   * chase's planets stay hidden until the scene, then appear one by one.
   * Returns the ids to reveal, or null.
   */
  function chaseStarts() {
    if (storyFlight) return null;
    const sector = L.parseStop(nextStop() || "")?.sector;
    const c = sector === undefined ? null : chaseOffer(sector);
    if (!c) return null;
    progress.chases[c.id] = "Y";
    saveProgress();
    return [...c.levels, c.catch];
  }
  function playChaseStart(ids) {
    storyFlight = true;
    sound.play("bossWall");
    afterTally()
      .then(() => playScene(progress.kaiBeaten ? "kaijaFollow" : "kaijaSpotted", { once: true }))
      .then(() => starMap.playRunner(ids))
      .then(() => starMap.playReveal(ids))
      .finally(() => (storyFlight = false));
  }

  /** Following Kais (he was beaten in his own room): at the end of his road he hands over the map himself. */
  function followEnd(id) {
    const sector = L.parseStop(id).sector;
    progress.done[id] = true;
    saveProgress();
    // (the map opens only after he hands it over: its new road then draws itself before our eyes)
    const road = L.secretRoad(sector, "chase", progress.routes);
    playScene("kaijaGivesMap", { once: true }).then(() => {
      mapFx.reveal = [...road.levels, road.chest];
      openMap();
    });
  }

  /** The catch: the stranger's ship hops around the field; hit it before the moves run out. */
  function startCatch(id) {
    const p = L.parseStop(id);
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    mineRun = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    catchId = id;
    stopId = id;
    levelStartScore = 0;
    const def = L.catchLevel(id, progress.catchTries[id] || 0);
    begin(makeState({ ...def, stock: lendStock(), holdCap: carry(), ...shipSpecials() }));
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    timerStart = performance.now() + 1800;
    sound.play("bossWall");
    view.callout(T`NOĶER VIŅU!`, "lose");
    view.callout(T`${def.runner.hits} TRĀPĪJUMI`, "combo", 700);
    setMessage("", "");
  }

  /** The wreck behind a trap: novas only, relic stones in the middle, no limits. */
  function startWreck(id) {
    const p = L.parseStop(id);
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    mineRun = null;
    wreckId = id;
    stopId = id;
    levelStartScore = 0;
    const hid = L.wreckFor(L.wreckTrap(id));
    // a hidden room with nothing of the light left to give (no ship, its upgrade already ours):
    // a real chest room instead (locks, no novas), with a piece of the star map in it
    wreckChest = !hid.ship && !(hid.artifact && !(artLevel(hid.artifact) > 0));
    if (wreckChest && p.k) {
      wreckId = null;
      wreckChest = false;
      return startChestRoom(`${p.sector}:wc${p.k}`);
    }
    const def = wreckChest ? { ...L.wreckLevel(id), mining: { ore: 7 + p.sector, rich: 0.45, coin: 14 + p.sector * 4, gemChance: 0.25, specialChance: 0, kinds: [] } } : L.wreckLevel(id);
    begin(makeState({ ...def }));
    document.body.classList.add("free-room");
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    sound.play("forge");
    view.callout(hid.ship ? T`SENAIS VRAKS` : wreckChest ? T`LĀDES ISTABA` : T`SLĒPTĀ ISTABA`, "level");
    view.callout(T`${def.relics.count} SENIE AKMEŅI`, "combo", 700);
    setMessage("", "");
  }

  /** The next planet on a light path already begun, while flying the light ship (null otherwise). */
  function lightFollow() {
    if (!isLightShip(progress.ship)) return null;
    for (const [sector, step] of Object.entries(progress.light)) {
      if (step > 0 && !progress.portals[sector]) return L.lightPath(Number(sector))[step] || null;
    }
    return null;
  }

  /**
   * The light path has to be walked in one go: losing anywhere, or flying
   * anywhere else than its next planet, puts it out (back to the start).
   * Once its last planet is won it burns for good (the portal opens).
   */
  function breakLight(reason) {
    let broke = false;
    for (const [sector, step] of Object.entries(progress.light)) {
      if (step > 0 && !progress.portals[sector]) {
        progress.light[sector] = 0;
        broke = true;
      }
    }
    if (broke) {
      saveProgress();
      if (reason === "away") setMessage(T`Gaismas ceļš izdzisa: tas jāiziet vienā reizē.`, "bad");
    }
    return broke;
  }

  /** The light ship's path: a won level counts if it is the next one on its sector's path. */
  function walkLight(id) {
    const p = L.parseStop(id);
    if (!p || !isLightShip(progress.ship) || !progress.done[`${p.sector}:boss`] || progress.portals[p.sector]) return null;
    const path = L.lightPath(p.sector);
    const step = progress.light[p.sector] || 0;
    if (path[step] !== id) return null;
    progress.light[p.sector] = step + 1;
    if (step + 1 >= path.length) progress.portals[p.sector] = "open";
    saveProgress();
    return progress.portals[p.sector] === "open" ? "portal" : "step";
  }

  /** After the catch: he hands over the map, or he got away this time. */
  function settleCatch(won, lines) {
    const id = catchId;
    if (!won) {
      progress.catchTries[id] = (progress.catchTries[id] || 0) + 1;
      saveProgress();
      return { title: T`Viņš izspruka!`, lines: [[T`Kais`, T`slēpjas turpat tuvumā`], [T`Mēģināt vēlreiz`, T`pieskaries viņam kartē`], ...lines] };
    }
    progress.done[id] = true;
    saveProgress();
    return { title: T`Noķerts!`, lines: [[T`Kais`, T`padodas`], [T`Dārgumu karte`, T`lāde šī sektora sākumā`, "perfect"], ...lines] };
  }

  /**
   * The pirates' base: it looks like three waves and freedom, but the waves
   * never stop, the clock speeds up and junk rains down. It ends with the
   * stranger robbing the player (settleLoot).
   */
  function startAmbush(id) {
    const p = L.parseStop(id);
    mode = "timed";
    trapId = null;
    ambushId = id;
    chestId = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    mineRun = null;
    stopId = id;
    levelStartScore = 0;
    begin(makeState({ ...L.ambushLevel(id), stock: lendStock(), holdCap: carry(), ...shipSpecials() }));
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    timerStart = performance.now() + 2400;
    trapAlarm();
    view.callout(T`PIRĀTU BĀZE`, "lose", 1900);
    view.callout(T`ATBRĪVO GŪSTEKŅUS`, "combo", 2600);
    setMessage("", "");
  }

  // ---------- pirates ----------

  /** A pirate fight: on the road ("?"), in an ambush, or the attack on their base. */
  /** The crack sector's mine, besieged by pirates: drive them off and it is ours. */
  function startCrackSiege() {
    startPirate(`${L.CRACK_SECTOR}:ps`);
    trapAlarm(T`PIRĀTU IELENKTAS RAKTUVES!`, false);
  }

  function startPirate(id) {
    const p = L.parseStop(id);
    const base = p.kind === "pirateBase";
    mode = "timed";
    trapId = null;
    ambushId = null;
    chestId = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    mineRun = null;
    stopId = id;
    levelStartScore = 0;
    pirateId = id;
    const def = L.pirateLevel(id, progress.pirateTries[id] || 0, (progress.pirateTier || {})[id] || 0);
    begin(makeState({ ...def, stock: lendStock(), holdCap: carry(), ...shipSpecials(), overflow: progress.karma ? KARMA_OVERFLOW : 1, capsule: loadedCapsule(), sands: artPower("sands"), sandsMoves: Math.min(4, artLevel("sands")) }));
    showCapsuleSlot(true);
    els.board.classList.add("pirate-fight");
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    timerStart = performance.now() + 2400;
    sound.play("bossWall");
    // (sector 4's pirates catch us and take us to their base: the fight is there)
    const atBase = !base && p.kind === "pirate" && L.piratesFor(p.sector, progress.routes).find((x) => x.id === id)?.atBase;
    view.callout(base ? T`PIRĀTU BĀZE` : atBase ? T`AIZVESTI UZ PIRĀTU BĀZI!` : T`PIRĀTI!`, "lose");
    view.callout(def.pirateName.toUpperCase(), "combo", 700);
    setMessage("", "");
  }

  /**
   * An attack waiting on the way to `target`: the chest attack (first flight
   * after the treasure chest) or an ambush on the way to its planet the first
   * time. Returns the pirate stop id or null.
   */
  function pendingAmbush(target) {
    if (progress.pirateArmed && !progress.pirates[progress.pirateArmed]) return progress.pirateArmed;
    const sector = Number(String(target).split(":")[0]);
    for (const p of L.piratesFor(sector, progress.routes)) {
      if (p.kind === "ambush" && p.anchor === target && !progress.pirates[p.id] && !progress.done[target]) return p.id;
    }
    return null;
  }


  /** After a pirate fight: loot, or half the coins gone and their base beside the road. */
  /**
   * Kais waited by his chest: once it is open he jumps us and takes every
   * coin again (the secret pocket keeps its share).
   */
  /** Kais waits by the chest he sent us to: we fight him off, or he takes everything. */
  async function kaisStrikesAgain(chest) {
    sound.play("bossWall");
    sound.play("pirates");
    await starMap.playSwoop(chest);
    await playScene("kaijaRaid", { once: true });
    closeMap();
    startPirate(`${L.parseStop(chest).sector}:kr`);
  }
  /** Lost to Kais at his chest: every coin outside the safe is gone. */
  async function kaisRobsUs() {
    const hidden = Math.floor(progress.coins * artPower("pocket"));
    const lost = progress.coins - hidden;
    await stealFx(lost, 0);
    progress.coins = hidden;
    saveProgress();
    updateWallet();
    const lines = [[T`Monētas`, `−${lost}`, "bad"]];
    if (hidden) lines.push([T`Seifs`, T`+${hidden} seifā`, "pocket"]);
    return lines;
  }

  /** The most a pirate base gives back in all (its loot and what it took from us). */
  const PIRATE_HOARD = 250;
  /** The outpost's trap tried again: coins for the energy (0.02 a point, at most 40) and 40 for a full lock (it can be played again and again). */
  const TRAINING_PAY = { perPoint: 0.02, max: 40, win: 40 };
  /** Does winning this pirate fight bring their base down (the base itself, or pirates fought at their base)? */
  function baseFalls(id) {
    const p = L.parseStop(id);
    if (p.kind === "pirateBase") return true;
    return p.kind === "pirate" && Boolean(L.piratesFor(p.sector, progress.routes).find((x) => x.id === p.pirate)?.atBase);
  }
  /** Losing at a pirate base costs this share of the coins outside the safe. */
  const BASE_FINE = 0.1;
  /** Levels a besieged mine may wait before freeing it counts as slow (the cave's luck). */
  const SLOW_SIEGE = 2;
  /** Every n-th place freed from pirates opens a room with a money chest. */
  const HELD_CHEST_EVERY = 2;
  function settlePirates(won, lines) {
    const id = pirateId;
    const p = L.parseStop(id);
    const base = p.kind === "pirateBase";
    // the siege of the mine: won, the mine works again; lost, they stay (try again)
    if (p.kind === "pirateSiege") {
      progress.pirateTries[id] = (progress.pirateTries[id] || 0) + 1;
      // the crack sector: the mine on its road is freed for the first time (it becomes the sector's mine)
      const crack = p.sector === L.CRACK_SECTOR ? L.sectorLayout(p.sector).script : null;
      const first = crack && !progress.done[crack.siege];
      if (won && first) {
        progress.done[crack.siege] = true;
        progress.traps[crack.siege] = L.trapLevel(crack.siege).goal;
        mapFx.reveal = [...crack.fake, crack.room];
        setTimeout(() => playScene("fakeCall", { once: true }), 700);
      }
      if (won) {
        // a mine left to the pirates for more than a couple of levels: the cave's luck remembers
        const since = (progress.siegeAt || {})[p.sector];
        if (since !== undefined && Object.keys(progress.done).length - since > SLOW_SIEGE) progress.slowSiege = true;
        delete progress.sieges[p.sector];
        progress.siegeFreed = { ...(progress.siegeFreed || {}), [p.sector]: Object.keys(progress.done).length };
      }
      saveProgress();
      if (won) sound.play("win");
      return won
        ? { title: T`Raktuves atbrīvotas!`, lines: [...lines, [T`Raktuves`, T`atkal strādā`, "perfect"]] }
        : { title: T`Pirāti joprojām ielenc raktuves`, lines: [...lines, [T`Mēģināt vēlreiz`, T`pieskaries raktuvēm kartē`]] };
    }
    // a place held by pirates: won, it is free (an outpost, or the bar) and every second
    // place freed opens a room with a money chest; lost, they stay (try again)
    if (p.kind === "pirateHeld") {
      progress.pirateTries[id] = (progress.pirateTries[id] || 0) + 1;
      if (!won) {
        saveProgress();
        return { title: T`Pirāti joprojām tur`, lines: [...lines, [T`Mēģināt vēlreiz`, T`pieskaries vietai kartē`]] };
      }
      progress.done[p.trap] = true;
      progress.traps[p.trap] = L.trapLevel(p.trap).goal;
      const bar = Boolean(L.BARS[p.trap]);
      const out = [...lines, [bar ? T`Bārs` : T`Vieta`, T`atbrīvota`, "perfect"]];
      if (!bar) {
        progress.heldFreed = (progress.heldFreed || 0) + 1;
        if (progress.heldFreed % HELD_CHEST_EVERY === 0 && L.wreckFor(p.trap)) {
          progress.wrecks[p.trap] = "open";
          out.push([T`Pirātu lāde`, T`istaba atvērta blakus`, "perfect"]);
        }
      }
      saveProgress();
      sound.play("win");
      return { title: bar ? T`Bārs atbrīvots!` : T`Vieta atbrīvota!`, lines: out };
    }
    // Kais at his chest: one go; won, he flees; lost, he robs us (after the tally, see showResult)
    if (p.kind === "kaiRaid") {
      progress.done[id] = true;
      saveProgress();
      if (won) sound.play("win");
      return won ? { title: T`Kais aizbēga!`, lines: [...lines, [T`Monētas`, T`palika pie mums`, "perfect"]] } : { title: T`Kais paņēma visu!`, lines };
    }
    // our raid on the stranger's ship: won, it is ours and we are pirates; lost, nothing lost
    if (p.kind === "lavaRaid") {
      progress.pirateTries[id] = (progress.pirateTries[id] || 0) + 1;
      if (won) {
        progress.pirateStatus = true;
        progress.wasPirate = true;
        progress.strangerParked = false;
        if (id === ARENA_RAID) {
          progress.lavaAtArena = false;
          // he won it fairly: until we pay him, we owe him (10k, his bet)
          progress.rexDebt = true;
          // (taken back by force: Rex never bets for it again)
          progress.spearStolen = true;
          // on the next move Rex calls on the radio
          progress.rexThreatAt = Object.keys(progress.done).length;
        }
        if (!progress.ships.includes("stranger")) progress.ships.push("stranger");
        // its hold comes with two fire balls
        progress.stock.fire = Math.max(progress.stock.fire || 0, 2);
        sound.play("win");
      }
      saveProgress();
      return won
        ? { title: T`Uguns Šķēps ir mūsu!`, lines: [...lines, [T`Statuss`, T`Pirāts`, "bad"]] }
        : { title: id === ARENA_RAID ? T`Rex sargi atsita uzbrukumu` : T`Kapteinis atsita uzbrukumu`, lines: [...lines, [T`Mēģināt vēlreiz`, id === ARENA_RAID ? T`pieskaries kuģim pie arēnas` : T`pieskaries kuģim pie bāra`]] };
    }
    // a guard post of the lair: a little loot, and the next post; a loss costs nothing
    if (p.kind === "hideout") {
      if (!won) {
        progress.pirateTries[id] = (progress.pirateTries[id] || 0) + 1;
        saveProgress();
        return { title: T`Sardze atsita uzbrukumu`, lines: [...lines, [T`Mēģināt vēlreiz`, T`pieskaries posteņa ikonai kartē`]] };
      }
      const loot = L.pirateLoot(id);
      progress.coins += loot.coins;
      progress.gems += loot.gems;
      progress.done[id] = true;
      lines.push([T`Laupījums`, `+${loot.coins}`, "coin"], [T`Laupījuma dimanti`, `+${loot.gems}`, "gem"]);
      const lair = L.piratesFor(p.sector, progress.routes).find((x) => x.kind === "hideout");
      const left = lair.levels.filter((x) => !progress.done[x]).length;
      lines.push(left ? [T`Slēptuvē`, T`vēl ${left} posteņi, tad piestātne`] : [T`Priekšā`, T`piestātne ar svešzemnieka kuģi`, "bad"]);
      sound.play("win");
      saveProgress();
      updateWallet();
      return { title: T`Sardzes postenis krita!`, lines };
    }
    // sector 6: the armada after our diamonds, and the captains' duels on the road
    const own = !base && p.pirate ? L.pirateCfg(p.pirate) : null;
    if (own && own.kind === "duel") {
      const who = T(STORY.CAST[own.captain === "pirate" ? "bzz" : own.captain]?.name || T`Kapteinis`);
      if (!won) {
        // a lost duel costs nothing: he waits on the road, fly in again
        progress.pirateTries[id] = (progress.pirateTries[id] || 0) + 1;
        saveProgress();
        return { title: T`Vēl nē!`, lines: [...lines, [who, T`gaida uz ceļa vēlreiz`]] };
      }
      const loot = L.pirateLoot(id);
      progress.coins += loot.coins;
      progress.gems += loot.gems;
      if (loot.coins) lines.push([T`Laupījums`, `+${loot.coins}`, "coin"]);
      if (loot.gems) lines.push([T`Laupījuma dimanti`, `+${loot.gems}`, "gem"]);
      progress.done[id] = true;
      progress.pirates[p.pirate] = "won";
      sound.play("win");
      saveProgress();
      updateWallet();
      return { title: T`${who} pieveikts!`, lines };
    }
    if (own && own.kind === "raid") {
      progress.done[id] = true;
      progress.pirates[p.pirate] = won ? "won" : "lost";
      if (won) {
        sound.play("win");
        saveProgress();
        return { title: T`Armāda atsista!`, lines: [...lines, [T`Dimanti`, T`palika pie mums`, "perfect"]] };
      }
      // they came for the diamonds, and took them (no diamonds: half the coins instead; pirates or not, the armada asks no one)
      const gems = progress.gems;
      progress.gems = 0;
      const coins = gems ? 0 : Math.floor((progress.coins * (1 - artPower("pocket"))) / 2);
      progress.coins -= coins;
      saveProgress();
      updateWallet();
      return { title: gems ? T`Pirāti paņēma dimantus!` : T`Pirāti paņēma pusi naudas!`, lines: [...lines, ...(gems ? [[T`Dimanti`, `−${gems}`, "bad"]] : []), ...(coins ? [[T`Monētas`, `−${coins}`, "bad"]] : [])] };
    }
    if (won) {
      // pirates beat off pirates out on the map: no loot (only the coins won in the level)
      const loot = progress.pirateStatus && !base ? { coins: 0, gems: 0 } : L.pirateLoot(id);
      const extra = hunterCut(loot.coins);
      progress.coins += loot.coins + extra;
      progress.gems += loot.gems;
      if (loot.coins) lines.push([T`Laupījums`, `+${loot.coins}`, "coin"]);
      if (extra) lines.push([T`Pirātu mednieks`, `+${extra}`, "coin"]);
      if (loot.gems) lines.push([T`Laupījuma dimanti`, `+${loot.gems}`, "gem"]);
      if (!loot.coins && !base) lines.push([T`Laupījums`, T`pirāti pirātus neaplaupa`]);
      for (const pct of [].concat(loot.capsule || [])) {
        progress.capsules[pct] = (progress.capsules[pct] || 0) + 1;
        lines.push([T`Laika kapsula`, `+1 · ${pct}%`, "bank"]);
      }
      // everyone who calls this base home (its own pirates and patrols that fled here)
      const crews = base ? L.piratesFor(p.sector, progress.routes).filter((x) => x.base === id).map((x) => x.id) : [];
      const stolen = crews.reduce((sum, x) => sum + (progress.pirateStolen[x] || 0), 0);
      if (stolen) {
        // their hoard: half of what they took, but a base never pays more than PIRATE_HOARD in all
        // (the rest is long shared out among them)
        const back = Math.max(0, Math.min(Math.floor(stolen / 2), PIRATE_HOARD - loot.coins));
        const backExtra = hunterCut(back);
        progress.coins += back + backExtra;
        for (const x of crews) progress.pirateStolen[x] = 0;
        if (back) lines.push([T`Atgūts no nozagtā`, `+${back + backExtra}`, "coin"]);
        lines.push([T`Pārējais`, T`jau sadalīts starp pirātiem`, "bad"]);
      }
      progress.done[id] = true;
      progress.pirates[p.pirate] = base ? "base" : "won";
      // fought at their base already (sector 4): there is no base left to raid, it fell with them
      const cfgHere = !base && L.piratesFor(p.sector, progress.routes).find((x) => x.id === p.pirate);
      const atBase = Boolean(cfgHere && cfgHere.atBase);
      if (atBase) progress.done[cfgHere.base] = true;
      if (progress.pirateArmed === p.pirate) progress.pirateArmed = null;
      // a base fell: the pirate king comes to look at it (every base)
      if (base && !progress.seen[`king:${id}`]) progress.kingDue = { sector: p.sector, base: id };
      // every base fallen leaves a black skull behind (what they are for comes later)
      if (base || atBase) {
        const wasHunter = pirateHunter();
        progress.skulls = (progress.skulls || 0) + 1;
        lines.push([T`Melnais galvaskauss`, `+1 · ${progress.skulls}`, "perfect skull"]);
        if (!wasHunter && pirateHunter()) lines.push([T`Jauns statuss`, T`Pirātu mednieks`, "perfect"]);
      }
      // beaten, they run for their base: it waits one step aside on the map
      if (!base && !atBase) lines.push([T`Pirāti`, T`aizbēga uz savu bāzi blakus ceļam`], [T`Bāzē`, T`viņu laupījums, ja to iekarosi`]);
      sound.play("win");
      saveProgress();
      updateWallet();
      return { title: base || atBase ? T`Pirātu bāze iznīcināta!` : T`Pirāti atsisti!`, lines };
    }
    progress.pirateTries[id] = (progress.pirateTries[id] || 0) + 1;
    if (base) {
      // beaten at their base: they take a tenth of the coins (the safe keeps its share)
      const purse = progress.coins - Math.floor(progress.coins * artPower("pocket"));
      const fine = Math.floor(purse * BASE_FINE);
      progress.coins -= fine;
      saveProgress();
      updateWallet();
      const out = [[T`Pirāti`, T`vēl sēž savā bāzē`]];
      if (fine) out.unshift([T`Monētas`, `−${fine}`, "bad"]);
      out.push([T`Atriebties`, T`vari jebkurā laikā`]);
      return { title: T`Bāze vēl turas`, lines: out };
    }
    // pirates take half (only what the secret pocket hides is safe); from fellow pirates nothing
    const hidden = Math.floor(progress.coins * artPower("pocket"));
    const lost = progress.pirateStatus ? 0 : Math.floor((progress.coins - hidden) * PIRATE_ROB_SHARE);
    progress.coins -= lost;
    progress.pirateStolen[p.pirate] = lost;
    progress.done[id] = true;
    progress.pirates[p.pirate] = "lost";
    if (progress.pirateArmed === p.pirate) progress.pirateArmed = null;
    saveProgress();
    updateWallet();
    if (progress.pirateStatus) {
      const out0 = [[T`Monētas`, T`pirāti pirātus neaplaupa`], [T`Pirāti`, T`atkāpās uz savu bāzi blakus ceļam`]];
      return { title: T`Pirāti palaida mūs vaļā`, lines: out0 };
    }
    const out = [[T`Monētas`, `−${lost}`, "bad"]];
    if (hidden) out.push([T`Seifs`, T`+${hidden} seifā`, "pocket"]);
    out.push([T`Pirāti`, T`atkāpās uz savu bāzi blakus ceļam`], [T`Bāzē`, T`daļa nozagtā, ja to iekarosi`]);
    return { title: T`Pirāti paņēma pusi!`, lines: out, pocket: hidden > 0 };
  }

  function trapProgress() {
    if (trapChallenge) return { goal: L.TRAP.challenge, total: Math.min(L.TRAP.challenge, state.score) };
    const goal = L.trapLevel(trapId).goal;
    return { goal, total: Math.min(goal, (progress.traps[trapId] || 0) + state.score) };
  }

  /** Dress the screen in a sector's colours: nebula, neon accents, music key. */
  function applySector(chapter) {
    const sector = SECTORS.sectorFor(chapter);
    space.setColors(sector.nebulae);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--pink", sector.accent.pink);
    rootStyle.setProperty("--cyan", sector.accent.cyan);
    rootStyle.setProperty("--violet", sector.accent.violet);
    sound.setTheme(chapter);
  }

  // ---------- star map ----------

  /**
   * Where the ship last landed if that was off the main road (a shop, the
   * secret road, the mine, a pirate base ...): the map keeps it there until
   * it flies again. On the road the map works it out from the route.
   */
  let offRoad = null;
  function landAt(id) {
    const sector = Number(String(id).split(":")[0]);
    // a road level played again: the ship stays at that level, not at the front of the road
    const onRoad = L.playOrder(sector, progress.routes).stops.includes(id) && !sideAfter(id);
    offRoad = onRoad && !(progress.done[id] && id !== nextStop()) ? null : id;
  }

  /** Everything the star map needs to draw the voyage so far. */
  /** The false merchant's detour (sector 4): its next stop, once the mine is free (null when walked or not open). */
  function detourNext() {
    const s = L.CRACK_SECTOR;
    if (!progress.done[L.sectorLayout(s).script.siege]) return null;
    return L.crackDetour(s).find((id) => !progress.done[id]) || null;
  }
  /**
   * Detours left open beside the road (the boss road taken first at a fork):
   * the next planet of each, in every sector reached. They glow, dimmer, and
   * can be flown whenever the player likes.
   */
  function sideOpen() {
    const here = L.parseStop(nextStop() || "0:r1")?.sector ?? 0;
    const out = [];
    for (let s = 0; s <= here; s++) {
      const light = L.sectorLayout(s).light;
      for (const chain of L.playOrder(s, progress.routes).side || []) {
        // (sector 7's glimmers: only once the road has reached where they start)
        if (light && chain[0] === light.ids[0] && !progress.done[light.from]) continue;
        const open = chain.find((id) => !progress.done[id]);
        if (open) out.push(open);
      }
    }
    // (the monster's tentacles: once the road reaches them, any of them in any order)
    const next = nextStop();
    // (a fork is no stop of its own: parseStop knows nothing of it)
    const nextAt = next ? L.parseStop(next) : null;
    const mid = nextAt ? L.sectorLayout(nextAt.sector).mids.find((m) => m.tentacles && m.tentacles.includes(next)) : null;
    if (mid) out.push(...mid.tentacles.filter((id) => !progress.done[id]));
    return out;
  }
  /** On a detour: its next planet after this one (null when it is walked, or this is no detour). */
  function sideAfter(id) {
    const s = L.parseStop(id || "")?.sector;
    if (s === undefined) return null;
    const chain = (L.playOrder(s, progress.routes).side || []).find((c) => c.includes(id));
    return chain ? chain.find((x) => !progress.done[x]) || null : null;
  }
  /**
   * The police station at the end of the police sector (beside planet 99,
   * or the last one before the boss): seen once we get there. For a pirate
   * it calls; the parrot takes back the stolen 10 000 there.
   */
  function precinctInfo(sector) {
    const stops = L.playOrder(sector, progress.routes).stops.filter((id) => L.levelNumber(id, progress.routes));
    const boss = `${sector}:boss`;
    // (once it has stood somewhere it stays there: the numbers shift with the roads taken, the station must not)
    const at = (progress.precinctAt && progress.precinctAt.startsWith(`${sector}:`) && progress.precinctAt) || stops.find((id) => L.levelNumber(id, progress.routes) === 99 && id !== boss) || stops.filter((id) => id !== boss).pop();
    if (!at || !(progress.done[at] || shipStop(nextStop() || "") === at || progress.precinctAt === at)) return null;
    if (progress.precinctAt !== at) {
      progress.precinctAt = at;
      saveProgress();
    }
    // (it calls while we are pirates, the debt unpaid; paid, it goes quiet)
    // (and only once the coins to pay are there: before that there is nothing to do in it)
    // (and not while the fine at the sector's exit is unpaid: that one comes first, the warehouse after it)
    return { id: `${sector}:pd`, at, calls: Boolean(progress.pirateStatus) && progress.coins >= L.HEIST_PAY && progress.police !== "stopped" };
  }
  async function precinctVisit(id) {
    // the fine at the exit unpaid: the station sends us there first (no paying here for the wrong thing)
    if (progress.police === "stopped" && !bypassTaken()) {
      await playScene("precinctFineFirst");
      return void openMap();
    }
    if (!progress.pirateStatus) {
      await playScene("precinctHonest");
      return void openMap();
    }
    if (progress.coins < L.HEIST_PAY) {
      await playScene("precinctAsk");
      return void openMap();
    }
    await playScene("precinctOffer");
    story({
      kicker: T`Policijas iecirknis`,
      title: T`Atdot ${L.HEIST_PAY}`,
      text: T`Atdot noliktavā nozagto un vairs nebūt pirātiem?`,
      art: POLICE_ART,
      wide: true,
      yes: T`Atdot`,
      no: T`Vēlāk`,
      onYes: async () => {
        await stealFx(L.HEIST_PAY, 0);
        progress.coins -= L.HEIST_PAY;
        progress.pirateStatus = false;
        const newKarma = !progress.karma;
        progress.karma = true;
        saveProgress();
        updateWallet();
        progress.policeFriend = true;
        await playScene("precinctPraise");
        openMap({ title: T`Godīgi ceļotāji`, lines: [[T`Statuss: Pirāts`, T`noņemts`, "perfect"], ...(newKarma ? [[T`Karma`, T`laika josla tagad līdz 120%; zeltā viss skaitās ×2`, "perfect"]] : [[T`Laika josla`, T`atkal līdz 120%`, "perfect"]])] });
      },
      onNo: () => openMap(),
    });
  }
  /** A boss's own picture (the user's), when he has one. */
  function bossIntroArt(def, p) {
    const b = def.boss;
    if (!b) return null;
    if (p.kind === "anomalyCore") return "assets/bosses/vs/anomalijas-kodols.webp";
    // (the merchant: just himself, with his error face)
    if (p.kind === "merchantFight") return STORY.CAST.merchant.poses.error;
    if (p.kind === "diamondRoom") return null;
    // (a tentacle's room: the tentacle itself, not the eye; before the putty, since its boss is putty too)
    if (p.kind === "tentacle" || p.kind === "heroTentacle") return "assets/bosses/vs/tausteklis.webp";
    if (p.kind === "boss" && p.sector === L.FINALE_SECTOR) return "assets/bosses/vs/melnais-caurums.webp";
    // (the crack's putty: the one with the teeth; the monster: the putty mass with the eye)
    if (p.kind === "monster" || b.kind === "eye") return "assets/bosses/vs/melna-kite.webp";
    if (p.kind === "crackBoss" || b.kind === "goo") return "assets/bosses/vs/liela-kite.webp";
    if (b.kind === "builder") return "assets/bosses/vs/murnieks.webp";
    if (b.kind === "twin") return "assets/bosses/vs/dvini.webp";
    if (b.kind === "devourer") return /caurums/i.test(b.name) ? "assets/bosses/vs/melnais-caurums.webp" : "assets/bosses/vs/rijejs.webp";
    return null;
  }
  /**
   * Face to face, like the arena: Brūss on one side, the boss (or the
   * monster, or its tentacle) on the other, VS between them (a tap lets it go sooner).
   */
  function bossIntro(art, name) {
    const box = document.createElement("div");
    // (the VS pictures made for it come in from the screen's corner, as drawn: not mirrored)
    box.className = `arena-vs boss boss-vs${art.includes("/bosses/vs/") ? " bleed" : ""}`;
    box.innerHTML = `<div class="vs-side me"><img alt="" /><b></b></div><strong class="vs-mark">VS</strong><div class="vs-side foe"><img alt="" /><b></b></div><p class="vs-go"></p>`;
    const [me, them] = box.querySelectorAll(".vs-side");
    me.querySelector("img").src = STORY.CAST.bruss.poses.sly;
    me.querySelector("b").textContent = T`Brūss`;
    them.querySelector("img").src = art;
    them.querySelector("b").textContent = String(name).toUpperCase();
    box.querySelector(".vs-go").textContent = T`AIZIET!`;
    document.body.appendChild(box);
    sound.play("bossWall");
    setTimeout(() => sound.play("levelUp"), 2300);
    let gone = false;
    const end = () => {
      if (gone) return;
      gone = true;
      box.classList.add("out");
      setTimeout(() => box.remove(), 450);
    };
    setTimeout(() => box.addEventListener("click", end), 700);
    setTimeout(end, 3400);
  }
  /** The id of sector s's secret road (its treasure map), or null. */
  const secretOf = (s) => L.extrasFor(s, progress.routes).secret?.id || null;
  function mapView(extraFx = {}) {
    const next = nextStop();
    return {
      done: new Set(Object.keys(progress.done)),
      next,
      sideNext: detourNext(),
      sideOpen: new Set(sideOpen()),
      templeSeen: Boolean(progress.seen["light:temple"]),
      shipAt: offRoad || shipStop(next),
      ship: progress.ship,
      brussGone: Boolean(progress.brussGone),
      shipTop: shipArt(progress.ship, "top"),
      mines: (sector) => mineInfo(sector),
      extras: (sector) => extrasInfo(sector),
      pirates: (sector) =>
        L.piratesFor(sector, progress.routes).map((x) => ({
          ...x,
          result: progress.pirates[x.id] || null,
          baseDone: Boolean(progress.done[x.base]),
          // others who fled to this pirate's base (it shows even before this pirate is met)
          fled: L.piratesFor(sector, progress.routes).some((o) => o.home && `${sector}:${o.home}` === x.id && progress.pirates[o.id]),
          armed: progress.pirateArmed === x.id && !progress.pirates[x.id],
          ...(x.kind === "hideout" ? lairInfo(x) : {}),
        })),
      // the wreck behind a trap broken in a single attempt
      wreck: (trapId) => {
        const w = L.wreckFor(trapId);
        // (the jail stands with the police places now, at the sector's start: see police)
        if (progress.wrecks[trapId] === "jail") return null;
        // (nothing of the light left in it: a chest room, and it looks like one)
        const chest = Boolean(w) && !w.ship && !(w.artifact && !(artLevel(w.artifact) > 0)) && /:wk\d+$/.test(w.id);
        return w && progress.wrecks[trapId] ? { id: w.id, done: progress.wrecks[trapId] === "done", ship: Boolean(w.ship), money: Boolean(L.heldTrap(trapId)), chest } : null;
      },
      // the light ship's path through a finished sector: only while flying it,
      // except a path walked to its end, which burns for good
      light: (sector) =>
        progress.done[`${sector}:boss`] && (isLightShip(progress.ship) || progress.portals[sector])
          ? { path: L.lightPath(sector), step: progress.light[sector] || 0, portal: progress.portals[sector] || null, id: `${sector}:gp`, burned: Boolean(progress.portals[sector]) }
          : null,
      // after the intro, Nezināmais waits beside the first boss until we get there
      villain: villainWaits() ? { sector: villainSector(), at: villainAt(), art: VILLAIN_SHIP } : null,
      fx: { ...mapFx, ...extraFx },
      // (older saves: the receiver he gave means his ship is already free)
      // the stranger's ship waits by the bar (until we take it by force)
      parked: [
        ...(progress.strangerParked && !progress.ships.includes("stranger") ? [{ at: STRANGER_BAR, art: STRANGER_SHIP_TOP, id: "stranger", label: T`Svešzemnieka kuģis` }] : []),
        // lost to Rex on the last bet: it stands by his arena (until we take it back)
        ...(progress.lavaAtArena && !progress.ships.includes("stranger") ? [{ at: `${L.POLICE_SECTOR}:ar`, art: STRANGER_SHIP_TOP, id: "lavaArena", label: T`Uguns Šķēps pie arēnas`, far: 74 }] : []),
      ],
      completion: sectorCompletion,
      current: mode === "timed" ? stopId : null,
      routes: progress.routes,
      traps: (id) => ({ points: progress.traps[id] || 0, goal: L.trapLevel(id).goal, open: Boolean(progress.done[id]), tried: Boolean(progress.trapTries[id] || progress.traps[id]), reward: L.trapReward(id), bar: L.BARS[id] ? L.BARS[id].name : null, held: Boolean(L.heldTrap(id)), black: L.blackHeld(id), calling: Boolean(L.BARS[id] && progress.done[id] && !progress.pirateStatus && (!progress.seen[`bar:${id}`] || diamondStage() === "bar")) }),
      // sector 7: the black portal the receiver found after the theft (the merchant waits there)
      blackPortal: (sector) => (sector === 6 ? portalInfo() : null),
      skullGate: (sector) => (sector === SKULL_SECTOR ? skullGateInfo() : null),
      // the great secret chest (three map pieces) and the star chest (five star map pieces)
      greatChests: (sector) => [progress.greatChestAt, progress.starChestAt].filter((gc) => gc && L.parseStop(gc.id)?.sector === sector && !progress.done[gc.id]),
      shopsClosed: shopsClosed(),
      // sector 5 once the police have stopped us: the arena and the three old chests
      police: (sector) =>
        sector === L.POLICE_SECTOR && progress.police
          ? {
              arena: `${sector}:ar`,
              // (reached by the road: once its second fork, beside it, has begun)
              // (past both forks: once the long road after them is reached)
              arenaOpen: arenaReached(),
              chests: L.OLD_CHESTS.map((c, k) => ({ id: c.id, opened: Boolean(progress.done[c.id]), shown: progress.oldMapsGiven || Boolean(progress.done[c.id]) || Boolean(progress.bought[`${sector}:shop:old${k + 1}`]) })),
              // Āmurs's warehouse, once his job is taken: the room we are at, or done
              heist: ["accepted", "done"].includes(progress.sharkJob) ? heistInfo(sector) : null,
              precinct: precinctInfo(sector),
              // Kais in the pirates' jail, right at the sector's start (then his trap, then the cave)
              jail: { id: JAIL, done: Boolean(progress.done[JAIL]), cave: caveSpot() },
              // Rex's bypass: its levels, the next of them, and the planets it leaves behind in the clouds
              bypass: progress.bypassShown || bypassTaken() ? { ids: L.bypassIds(sector), next: L.bypassIds(sector).find((x) => !progress.done[x]) || null, done: L.bypassIds(sector).map((x) => Boolean(progress.done[x])), skipped: bypassTaken() ? skippedByBypass(sector) : [] } : null,
              arenaBanned: arenaBanned(),
              gladiator: Boolean(progress.gladiator),
              lavaAtArena: Boolean(progress.lavaAtArena && !progress.ships.includes("stranger")),
            }
          : null,
      // the black anomalies, once the stranger's receiver is on board
      anomaly: (sector) => {
        const a = artLevel("receiver") > 0 ? L.anomalyFor(sector) : null;
        // it shows once the receiver has picked it up (the radio call after the sector's first planet)
        if (!a || !(progress.radio || {})[sector]) return null;
        // it sits high up the map: no flying there past planets not yet won
        const gate = anomalyGate(sector);
        // (in the crack sector its trail leaves the level that opens it)
        const near = sector === L.CRACK_SECTOR;
        return { id: a.id, from: near ? gate : a.from, near, done: Boolean(progress.done[a.id]), locked: Boolean(gate && !progress.done[gate]), gateN: gate ? L.levelNumber(gate, progress.routes) : null };
      },
    };
  }

  /** The planet level with an anomaly on the map (the 5th of the sector): won first, then the anomaly opens. */
  function anomalyGate(sector) {
    // the crack sector: past the crack, at 64
    if (sector === L.CRACK_SECTOR) return `${sector}:e2`;
    return L.playOrder(sector, progress.routes).stops[4] || null;
  }

  /**
   * How much of sector s is found, in %: every level of both roads, the
   * traps and the boss, Kais' road (once taken up), each pirate fight and
   * its base, the shop, the secret road and its chest, the chase (once taken
   * up), the wreck behind a trap and the light portal's golden room.
   */
  function sectorCompletion(s) {
    const layout = L.sectorLayout(s);
    const checks = [];
    const done = (id) => checks.push(Boolean(progress.done[id]));
    layout.road.forEach(done);
    for (const f of layout.forks) [...f.L, ...f.R, ...(f.noTrap ? [] : [f.trap])].forEach(done);
    // the crack sector: every stop of its own road (its pirates count below)
    if (layout.script) L.playOrder(s, {}).stops.filter((id) => !id.endsWith(":boss") && L.parseStop(id).kind !== "pirate" && !layout.road.includes(id)).forEach(done);
    done(layout.boss);
    if (layout.quest && progress.routes[layout.quest.id] === "Y") [...layout.quest.levels, layout.quest.ambush].forEach(done);
    for (const p of L.piratesFor(s, progress.routes)) {
      checks.push(Boolean(progress.pirates[p.id]));
      done(p.base);
    }
    const { shop, secret, chase } = L.extrasFor(s, progress.routes);
    if (shop) checks.push(Boolean(progress.visited[shop.id]));
    if (secret) [...secret.levels, secret.chest].forEach(done);
    const anomaly = artLevel("receiver") > 0 ? L.anomalyFor(s) : null;
    if (anomaly) done(anomaly.id);
    if (chase && progress.chases[chase.id] === "Y") [...chase.levels, chase.catch, ...(chase.map ? chase.map.levels : []), chase.chest].forEach(done);
    for (const f of layout.forks) if (!f.noTrap && L.wreckFor(f.trap)) checks.push(progress.wrecks[f.trap] === "done");
    // the light realm behind the portal: each of its locations, the golden room last
    const realm = L.lightRealm(s);
    for (let j = 1; j < realm.count; j++) checks.push(progress.portals[s] === "done" || (progress.realm[s] || 0) >= j);
    checks.push(progress.portals[s] === "done");
    return Math.floor((100 * checks.filter(Boolean).length) / checks.length);
  }

  /** The shop and the secret road of a sector, as the map draws them. */
  function extrasInfo(sector) {
    const { shop, secret, chase } = L.extrasFor(sector, progress.routes);
    const out = { shop: null, secret: null, chase: null };
    if (chase) {
      // only for whoever helped him (and was robbed), once the fork's trap is broken
      // whoever was robbed by him in the sector before meets him again here
      const offered = Boolean(progress.done[chase.trap]) && Boolean(progress.done[`${sector - 1}:qa`]);
      const answer = progress.chases[chase.id] || null;
      const chain = [...chase.levels, chase.catch];
      const caught = Boolean(progress.done[chase.catch]);
      out.chase = {
        ...chase,
        offered,
        answer,
        next: answer === "Y" ? chain.find((id) => !progress.done[id]) || null : null,
        caught,
        done: new Set(chain.filter((id) => progress.done[id])),
      };
      // his treasure map: once he is caught, its road leads from the start of the sector to the chest
      if (chase.map) {
        const road = [...chase.map.levels, chase.map.chest];
        out.chase.map = {
          ...chase.map,
          open: caught,
          next: caught ? road.find((id) => !progress.done[id]) || null : null,
          opened: Boolean(progress.done[chase.map.chest]),
          done: new Set(road.filter((id) => progress.done[id])),
        };
      }
    }
    if (shop) {
      // a shop we know glows only while its treasure map is still there and we can pay for it
      const map = shop.items.find((it) => it.kind === "map");
      const price = map && (map.hike && progress.hikes[`${shop.id}:map`] ? map.hike : map.price);
      // (sector 5: the merchant's old maps still on his shelf, while the police wait: the shop glows too)
      const oldMaps = sector === L.POLICE_SECTOR && progress.police === "stopped" && !progress.oldMapsGiven && shop.items.some((it) => it.kind === "oldMap" && !progress.bought[`${shop.id}:${it.id}`]);
      const calling = oldMaps || Boolean(map && !progress.bought[`${shop.id}:map`] && !(secretOf(sector) && progress.secrets[secretOf(sector)]) && progress.coins >= price);
      out.shop = { ...shop, visited: Boolean(progress.visited[shop.id]), ready: Boolean(shop.anchor && progress.done[shop.anchor]), calling };
    }
    if (secret) {
      const chain = [...secret.levels, secret.chest];
      const open = Boolean(progress.secrets[secret.id]);
      const next = open && progress.done[secret.from] ? chain.find((id) => !progress.done[id]) || null : null;
      out.secret = { ...secret, open, next, opened: Boolean(progress.done[secret.chest]), done: new Set(chain.filter((id) => progress.done[id])) };
    }
    return out;
  }

  /**
   * A new ship of ours (won, bought, given): once everything else on the map
   * has had its say, it is shown with "Lidot ar viņu" or "Atteikties".
   */
  function offerNewShip() {
    // (never over the end of the voyage)
    if (finaleEnding) return;
    // (an older save: the ships it already has were seen long ago)
    if (!Array.isArray(progress.shipsSeen)) {
      progress.shipsSeen = [...progress.ships];
      saveProgress();
      return;
    }
    const fresh = progress.ships.find((id) => !progress.shipsSeen.includes(id));
    if (!fresh) return;
    // only on the map, when nothing else is on screen (a scene, a card, a flight)
    const busy = els.mapScreen.hidden || !els.comic.hidden || !els.storySheet.hidden || !els.tally.hidden || flying || storyFlight || document.querySelector(".coach, .radio-call");
    if (busy) {
      if (!els.mapScreen.hidden || !els.comic.hidden || !els.tally.hidden) setTimeout(offerNewShip, 900);
      return;
    }
    progress.shipsSeen = [...progress.shipsSeen, fresh];
    saveProgress();
    if (progress.ship === fresh) return;
    const sh = SHIPS.find((x) => x.id === fresh);
    sound.play("levelUp");
    story({
      kicker: T`Jauns kuģis`,
      title: shipName(fresh),
      text: sh ? sh.blurb : "",
      art: SHIP_ART[fresh]?.art || null,
      wide: true,
      yes: T`Lidot ar viņu`,
      no: T`Atteikties`,
      onYes: () => {
        chooseShip(fresh);
        sound.play("forge");
      },
      onNo: () => {},
    });
  }

  function openMap(summary = null) {
    // (the last boss's screen dressing goes with the room)
    if (!state || !state.finale || state.status !== "playing") finaleStop();
    mark("map");
    settleBypass();
    if (!summary || !Array.isArray(summary.lines)) summary = null; // also used as a click handler
    if (mineRun && state.status === "playing") {
      setMessage(T`Vispirms pabeidz raktuvju maiņu.`, "bad");
      return;
    }
    // once the first shot is fired there is no running away (before it, the fight just waits)
    if ((ambushId || pirateId) && state.status === "playing" && state.shotsUsed > 0) {
      setMessage(T`No pirātiem nevar aizbēgt!`, "bad");
      return;
    }
    // back from a room (not from the lobby, not a redraw): the map opens in a growing circle
    const fromRoom = els.mapScreen.hidden && els.lobbyScreen.hidden && els.realmScreen.hidden && performance.now() - lobbyClosedAt > 500;
    closeSheets();
    closeLobby();
    if (arena) leaveArena();
    // out of an anomaly room: the specials it drank are back in the hold
    if (!(anomalyId !== null && state && state.status === "playing")) restoreAnomalyHold();
    showSummary(summary);
    const next = nextStop();
    // Kais at the fork: the chase starts by itself (its trail hidden until he is seen)
    const chaseIds = chaseStarts();
    if (chaseIds) mapFx = { ...mapFx, reveal: chaseIds, chase: true };
    // a new sector's first planet won: the receiver crackles and the black anomaly appears
    const radioAt = !chaseIds && !mapFx.reveal ? radioDue() : null;
    if (radioAt !== null) {
      progress.radio = { ...(progress.radio || {}), [radioAt]: true };
      saveProgress();
      mapFx = { ...mapFx, reveal: [L.anomalyFor(radioAt).id], radio: true };
    }
    // sector 5: the road has brought us up to the arena: it shows now (and Pablo smells money)
    let arenaNear = false;
    if (!chaseIds && !mapFx.reveal && progress.police && !progress.seen["scene:arenaNear"] && L.parseStop(next || "")?.sector === L.POLICE_SECTOR && arenaReached()) {
      arenaNear = true;
      mapFx = { ...mapFx, reveal: [`${L.POLICE_SECTOR}:ar`] };
    }
    starMap.render(mapView());
    els.mapCoin.textContent = String(progress.coins);
    els.mapGem.textContent = String(progress.gems);
    // no play button: the player taps the glowing planet (or a fork choice) on the map
    const hint = isFork(next) ? T`Izvēlies ceļu kartē` : isQuestAsk(next) ? T`Kais gaida kartē` : T`Pieskaries spīdošajai planētai`;
    els.mapRecord.textContent = hint;
    els.mapScreen.hidden = false;
    document.body.classList.add("map-open");
    if (fromRoom) iris();
    // the camera on the ship at once (a frame later the map would first show and then jump)
    starMap.focusShip(Boolean(offRoad));
    space.setPaused(false);
    sound.duck(true);
    // the first fork: Pablo explains the choice
    // the first fork: the finger on the branch pictures
    if (isFork(next) && !progress.seen["hint:fork"]) {
      progress.seen["hint:fork"] = true;
      setTimeout(() => {
        const emblem = els.mapScreen.querySelector(".fork-emblem");
        if (emblem && !els.mapScreen.hidden) coachAt({ rect: emblem.getBoundingClientRect(), label: T`Izvēlies ceļu!` });
      }, 1200);
    }
    const fx = mapFx;
    mapFx = { raid: false, reveal: null, king: null };
    const lightNext = lightFollow();
    requestAnimationFrame(() => {
      starMap.focusShip(Boolean(offRoad));
      if (fx.chase) playChaseStart(fx.reveal);
      else if (fx.radio) radioCall().then(() => starMap.playReveal(fx.reveal));
      else if (fx.reveal) starMap.playReveal(fx.reveal);
      else if (fx.raid) starMap.playRaid();
      // the secret is found (one step walked): the camera follows the light to its next planet
      else if (lightNext) setTimeout(() => starMap.focusStop(lightNext), fx.lightNew ? 900 : 0);
      if (fx.king) kingVisit(fx.king);
    });
    // upgrades from hidden rooms opened in an older version: shown now, once
    if (progress.looksDue && progress.looksDue.length) {
      const due = progress.looksDue;
      delete progress.looksDue;
      saveProgress();
      let talk = afterTally();
      for (const art of due) if (ARTIFACT_SCENE[art]) talk = talk.then(() => playScene(ARTIFACT_SCENE[art], { once: true }));
    }
    // a ship that is new to us: fly it now, or not
    setTimeout(offerNewShip, 1200);
    if (arenaNear) afterTally().then(() => playScene("arenaNear", { once: true }));
    // sector 7: robbed, the rattler only; a white beam off the road calls
    // sector 7's last road: Kais and the stranger come running from the monster ahead
    if (next === "6:boss" && !progress.seen["scene:kaiFlee"]) afterTally().then(() => playScene("kaiFlee", { once: true }));
    // (the first glimmer, once the road has reached it)
    if (L.parseStop(next || "")?.sector === 6 && progress.done[L.sectorLayout(6).light.from] && !progress.done["6:w1"] && !progress.seen["scene:whiteBeam"]) afterTally().then(() => playScene("whiteBeam", { once: true }));
    // sector 6: the first road chosen, and the king with all three captains is waiting
    if (L.parseStop(next || "")?.sector === 5 && progress.done["5:r3"] && !progress.seen["scene:kingTrap"]) afterTally().then(() => playScene("kingTrap", { once: true }));
    // (sector 9's crew talk is gone: after the thanks for the rescue, only the villain has his say)
    // sector 9, after its second fork: home is fading
    if (progress.done["8:t2"]) afterTally().then(() => playScene("homeFade2", { once: true }));
    // the crack sector: 62 won, the crack under it waits
    if (next === L.sectorLayout(L.CRACK_SECTOR).script.crack) afterTally().then(() => playScene("crackAhead", { once: true }));
    // the mine's crystal ran out on the last run: the keeper calls us over
    if (fx.keeper !== undefined && fx.keeper !== null) afterTally().then(() => playScene("keeperEmpty"));
    // sector 2: once the level the captain's ambush stood guard on is won, the merchant calls
    const callStop = merchantCallStop();
    // something is being shown on the map already (Kais flees, the king comes...): no siege or reminder on top of it
    const showing = Boolean(fx.king || fx.chase || fx.reveal || fx.raid);
    if (fx.king) storyFlight = true;
    if (!progress.diamonds && callStop && progress.done[callStop]) merchantCall();
    // (straight back into the arena's lobby: no calls or reminders over it)
    else if (quietMapOnce) quietMapOnce = false;
    else if (showing || (!maybeSiege() && !mapReminder() && !merchantOldMapsCall() && !rexThreat() && !greatChestCall() && !kaiAway() && !kaiSells() && !statusCall())) villainReturns();
  }

  /**
   * Sector 5: the merchant does not push his old maps on us; only once we have
   * kept away from his shop a while (a few levels won since the police) does he call.
   */
  const OLD_MAPS_CALL_AFTER = 3;
  function merchantOldMapsCall() {
    const s = L.POLICE_SECTOR;
    if (storyFlight || progress.police !== "stopped" || progress.seen["scene:merchantOldMaps"] || progress.visited[`${s}:shop`]) return false;
    const won = Object.keys(progress.done).filter((id) => L.parseStop(id)?.sector === s && L.levelNumber(id, progress.routes)).length;
    if (won < OLD_MAPS_CALL_AFTER) return false;
    storyFlight = true;
    afterTally()
      // (an ordinary call: the black receiver only answers the black planets)
      .then(() => playScene("merchantOldMaps", { once: true }))
      .finally(() => (storyFlight = false));
    return true;
  }

  /**
   * The merchant raised a treasure map's price and we never went back: once
   * the coins are there, Pablo reminds us after every level until it is bought.
   */
  function mapReminder() {
    if (storyFlight) return false;
    const here = L.parseStop(nextStop() || "")?.sector;
    const waiting = Object.keys(progress.hikes).find((key) => {
      const [sector, , item] = key.split(":");
      // only the map of the sector we are in: a shop left behind does not pull the camera back
      if (item !== "map" || progress.bought[key] || Number(sector) !== here) return false;
      const map = L.extrasFor(Number(sector), progress.routes).shop?.items.find((it) => it.id === "map");
      return map && progress.coins >= map.hike;
    });
    if (waiting) {
      const shopId = waiting.split(":").slice(0, 2).join(":");
      afterTally()
        .then(() => playScene(progress.seen["scene:mapRemind"] ? "mapRemindAgain" : "mapRemind", { once: !progress.seen["scene:mapRemind"] }))
        .then(() => starMap.beckon(shopId));
      return true;
    }
    // a treasure map still on a shelf we know (and could pay for): now and then Pablo brings it up
    const sector = L.parseStop(nextStop() || "")?.sector;
    if (sector === undefined) return false;
    const { shop, secret } = L.extrasFor(sector, progress.routes);
    if (!secret || progress.secrets[secret.id]) return false;
    const bar = Object.keys(L.BARS).find((id) => L.parseStop(id).sector === sector);
    const shelf = shop && progress.visited[shop.id] ? shop.items.find((it) => it.kind === "map") : bar && progress.seen[`bar:${bar}`] ? { price: BAR_MAP_PRICE } : null;
    if (!shelf || progress.coins < shelf.price) return false;
    // (and only while the coins pay for the price he asks now, raised or not)
    const asked = shelf.hike && progress.hikes[`${shop && progress.visited[shop.id] ? shop.id : bar}:map`] ? shelf.hike : shelf.price;
    if (progress.coins < asked) return false;
    progress.mapNag = (progress.mapNag || 0) + 1;
    if (progress.mapNag % MAP_NAG_EVERY) return false;
    // the price he raised it to (once raised, it stays)
    const where = shop && progress.visited[shop.id] ? shop.id : bar;
    const price = shelf.hike && progress.hikes[`${where}:map`] ? shelf.hike : shelf.price;
    // short of it: Pablo still brings it up, and Bruce reminds him what is in the purse
    // the bar or the shop, by name; either way the camera then shows where the map waits
    const inBar = where === bar;
    afterTally()
      .then(() => playScene(progress.coins < price ? (inBar ? "mapLookBarPoor" : "mapLookPoor") : inBar ? "mapLookBar" : "mapLook"))
      .then(() => starMap.beckon(where));
    return true;
  }
  /** How often (every n-th level) Pablo reminds of a treasure map still for sale. */
  const MAP_NAG_EVERY = 3;
  const BAR_MAP_PRICE = 2500;

  // ---------- the black diamonds: the bar, the stranger's ship, the anomalies ----------

  /** The stranger's ship is held at this pirate base (sector 3, Āmurs). */
  const STRANGER_BASE = "2:p1b";
  /** His bar ("Violetā Varde"): his freed ship parks beside it. */
  const STRANGER_BAR = "2:t3";

  /** The pirates' lair: seen once the stranger's signal leads there; its posts in order, then the base. */
  function lairInfo(x) {
    const chain = [...x.levels, x.base];
    const done = new Set(chain.filter((id) => progress.done[id]));
    return { visible: diamondStage() === "ship" || done.size > 0, done, next: chain.find((id) => !progress.done[id]) || null };
  }
  const isLairPost = (id) => L.parseStop(id)?.kind === "hideout";
  const diamondStage = () => (progress.diamonds ? progress.diamonds.stage : null);

  /** A bar: the bartender's hello the first time, the stranger while the job is on. */
  async function barArrive(id) {
    // pirates are not served here
    if (progress.pirateStatus) {
      const first = !progress.seen["scene:barNoPirates"];
      if (first) await playScene("barNoPirates", { once: true });
      openMap(first ? null : { title: T`Pirātus neapkalpo`, lines: [[T`Bārs`, T`durvis ciet`, "bad"]] });
      return;
    }
    if (!progress.seen[`bar:${id}`]) {
      progress.seen[`bar:${id}`] = true;
      saveProgress();
      await playScene("barHello");
    }
    if (diamondStage() === "bar") {
      if (progress.done[STRANGER_BASE]) {
        // the base is already rubble: his ship is free
        await playScene("barMeetFree");
        await giveReceiver();
        // his ship stands parked by the bar from now on
        progress.strangerParked = true;
        saveProgress();
        starMap.render(mapView());
      } else {
        await playScene("barMeet");
        progress.diamonds.stage = "ship";
        saveProgress();
        // his ship's signal: the camera follows the trail to the hidden lair
        const lair = L.piratesFor(L.parseStop(id).sector, progress.routes).find((x) => x.kind === "hideout");
        if (lair) mapFx.reveal = [...lair.levels, lair.base];
        openMap({ title: T`Kuģa signāls!`, lines: [[T`Pirātu slēptuve`, T`${lair ? lair.levels.length : 5} sardzes posteņi, tad bāze`, "bad"], [T`Tur`, T`svešzemnieka kuģis`]] });
        return;
      }
    }
    openStation(id);
  }

  /** His ship is back: he gives the receiver that picks up the black anomalies. */
  async function giveReceiver() {
    progress.diamonds.stage = "signal";
    progress.artifacts.receiver = 1;
    saveProgress();
    await artifactReveal("receiver");
    openMap({ title: T`Radio uztvērējs!`, lines: [[T`Melnās anomālijas`, T`no 4. sektora, viena katrā sektorā`, "perfect"]] });
  }

  // ---------- the dark rooms ----------

  /**
   * The dark room's light: a blast lights the cells around it, then the light
   * holds LIGHT_HOLD ms and dies away in LIGHT_STEPS steps over LIGHT_FADE ms.
   * An ordinary blast lights a 3×3 square; a hit on an anomaly a bright 5×5,
   * a dimmer ring round it and a faint one round that.
   */
  let lit = new Map(); // cell index → { b: brightness 0…1, at: when it was lit }
  let litTimer = 0;
  let darkTimer = 0;
  const LIGHT_HOLD = 3000;
  const LIGHT_FADE = 2000;
  const LIGHT_STEPS = 4;
  const RING_GLOW = [1, 0.55, 0.25];
  function lightNow(entry, now) {
    const age = now - entry.at;
    if (age <= LIGHT_HOLD) return entry.b;
    const step = Math.ceil(((age - LIGHT_HOLD) / LIGHT_FADE) * LIGHT_STEPS);
    return step >= LIGHT_STEPS ? 0 : entry.b * (1 - step / LIGHT_STEPS);
  }
  /** Brightness per cell now (the dead light is dropped). */
  function litLevels() {
    const now = performance.now();
    const out = new Map();
    for (const [i, entry] of lit) {
      const b = lightNow(entry, now);
      if (b > 0) out.set(i, b);
      else lit.delete(i);
    }
    return out;
  }
  function lightUp(result) {
    const n = state.size;
    const now = performance.now();
    // `full`: the bright square's reach; then one dimmer and one faint ring per `rings`
    const glow = (i, full, rings) => {
      const r = Math.floor(i / n);
      const c = i % n;
      const reach = full + rings;
      for (let dr = -reach; dr <= reach; dr++) {
        for (let dc = -reach; dc <= reach; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const d = Math.max(Math.abs(dr), Math.abs(dc));
          const b = RING_GLOW[Math.max(0, d - full)];
          const k = rr * n + cc;
          const old = lit.get(k);
          if (!old || lightNow(old, now) <= b) lit.set(k, { b, at: now });
        }
      }
    };
    for (const c of result.cleared || []) glow(c.index, 1, 0);
    for (const st of result.boss?.stones || []) glow(st.index, 2, 2);
    for (const st of result.boss?.chipped || []) glow(st.index, 2, 2);
    // where the ball came to rest is seen for a moment too
    if (result.plan && result.plan.swallow === null) glow(result.plan.landing, 0, 0);
    view.setLit(state, litLevels());
    // the light dies away by the clock, shot or no shot
    clearInterval(litTimer);
    litTimer = setInterval(() => {
      if (!state || !state.dark) return clearInterval(litTimer);
      const now = litLevels();
      view.setLit(state, now);
      if (!now.size) clearInterval(litTimer);
    }, 150);
  }

  function startAnomaly(id) {
    const p = L.parseStop(id);
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    mineRun = null;
    wreckId = null;
    anomalyId = id;
    lightId = null;
    stopId = id;
    levelStartScore = 0;
    progress.anomalyTries = progress.anomalyTries || {};
    const def = L.anomalyLevel(id, progress.anomalyTries[id] || 0);
    settleRunning();
    // the anomaly drinks the ship's hold dry at the door: everything in it is gone
    // the black ship is the dark's own: the anomaly drinks nothing from it, its whole hold is there to use
    const blackShip = ship().id === "black";
    const blackKeep = 0;
    const drained = !blackShip && stockTotal(progress.stock) > 0;
    // only while inside: what it took comes back when we leave (restoreAnomalyHold)
    if ((drained || blackKeep) && !blackShip && !progress.anomalyHeld) progress.anomalyHeld = { ...progress.stock };
    if (drained) for (const t of STOCK_TYPES) progress.stock[t] = 0;
    if (!blackShip) progress.stock.black = blackKeep;
    // what is forged in here goes straight into the launchers (the black ship's own hold stays)
    if (blackShip) begin(makeState({ ...def, stock: lendStock({ anomaly: true }), ...shipSpecials(), white: false }));
    else begin(makeState({ ...def, stock: lendStock({ anomaly: true }), holdCap: { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: blackKeep }, ...shipSpecials(), white: false }));
    // (begin() first syncs the hold from the level before: empty it again)
    if (drained) for (const t of STOCK_TYPES) progress.stock[t] = 0;
    if (!blackShip) progress.stock.black = blackKeep;
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    // the room is seen for a moment, then the dark falls
    els.board.classList.add("dark-room");
    darkTimer = setTimeout(() => els.board.classList.add("dark"), 1800);
    sound.play("bossWall");
    view.callout(T`MELNĀ ANOMĀLIJA`, "lose");
    // a room without a clock: the lessons do not run by themselves here
    if (drained) {
      view.callout(T`KRĀTUVE TUKŠA!`, "lose", 700);
      updateBank();
      playScene("anomalyDrain", { once: true });
    }
    // the dark room's finger (it has no "Aiziet!" card of its own to wait for)
    setTimeout(() => pendingHints.length && els.roomIntro.hidden && runHints(), 1400);
    setMessage("", "");
  }

  /** Out of the anomaly: the specials it drank at the door are back in the hold. */
  function restoreAnomalyHold() {
    const held = progress.anomalyHeld;
    if (!held) return;
    for (const t of STOCK_TYPES) progress.stock[t] = Math.max(progress.stock[t] || 0, held[t] || 0);
    // (the black balls given at the door stay in the dark: the hold has what it had)
    progress.stock.black = held.black || 0;
    delete progress.anomalyHeld;
    saveProgress();
    updateBank();
  }
  /** After an anomaly room: what it held (a black diamond in three of them). */
  function settleAnomaly(won) {
    const id = anomalyId;
    restoreAnomalyHold();
    const a = L.anomalyFor(L.parseStop(id).sector);
    if (!won) {
      progress.anomalyTries[id] = (progress.anomalyTries[id] || 0) + 1;
      saveProgress();
      return { title: T`Anomālija vēl dzīva`, lines: [[T`Mēģināt vēlreiz`, T`pieskaries anomālijai kartē`]], scene: null };
    }
    progress.done[id] = true;
    const lines = [];
    let scene = "anomalyFind";
    if (a.find.diamond) {
      const found = (progress.diamonds.found || 0) + 1;
      progress.diamonds.found = found;
      progress.artifacts.blackDiamond = found;
      lines.push([T`Melnais dimants`, T`${found} no 3`, "perfect"]);
      scene = `diamond${found}`;
      if (found >= 3) {
        // no delivery: a black ship (the merchant, though we do not know it) takes them on the way
        progress.diamonds.stage = "deliver";
        scene = null;
        setTimeout(() => diamondsStolen(), 300);
      }
    } else {
      progress.coins += a.find.coins || 0;
      progress.gems += a.find.gems || 0;
      if (a.find.coins) lines.push([T`Anomālijā: monētas`, `+${a.find.coins}`, "coin"]);
      if (a.find.gems) lines.push([T`Anomālijā: dimanti`, `+${a.find.gems}`, "gem"]);
    }
    saveProgress();
    updateWallet();
    return { title: T`Anomālija izzuda!`, lines, scene };
  }

  // ---------- the merchant's radio call: the black diamonds ----------

  /** What the merchant pays for the rusty key (buying it back later costs more). */
  const KEY_OFFER = 2000; // what he promises over the radio
  const KEY_PRICE = 300; // what he pays once he has seen the key
  /** The sector 2 level the captain's ambush waits on the way to (level 34, or 30 without Kais' road). */
  function merchantCallStop() {
    const p = L.piratesFor(1, progress.routes).find((x) => x.kind === "ambush");
    return p ? p.anchor : null;
  }

  /**
   * On the map, once: whoever found the rusty key is angry about the dear map
   * and may sell him the key; then everyone hears the job: three black
   * diamonds, and a robbed trader in the "Violetā Varde" bar in sector 3.
   */
  async function merchantCall() {
    progress.diamonds = { stage: "bar" };
    saveProgress();
    if (artLevel("key") > 0) {
      // he offers a fortune, then looks at the key closer and offers what it is worth to him
      const agree = await playScene("merchantCall", {
        choices: [
          { label: T`Paturēt`, value: false },
          { label: T`Pārdot (+${KEY_OFFER})`, value: true, primary: true },
        ],
      });
      const sell = agree && (await playScene("merchantLook", {
        choices: [
          { label: T`Paturēt`, value: false },
          { label: T`Pārdot (+${KEY_PRICE})`, value: true, primary: true },
        ],
      }));
      if (sell) {
        delete progress.artifacts.key;
        progress.coins += KEY_PRICE;
        progress.sold.key = KEY_PRICE;
        saveProgress();
        updateWallet();
        els.mapCoin.textContent = String(progress.coins);
        sound.play("coin");
      }
      await playScene(sell ? "merchantSold" : "merchantKept");
    } else {
      await playScene("merchantHello");
    }
    await playScene("merchantJob");
    // whoever bought his dear map has a word to say about that first
    if (progress.secrets["1:x"]) await playScene("merchantDoubt");
    await playScene("merchantJobWhere");
  }

  // ---------- the tally after a level ----------

  let tallyOpen = null; // a promise while the tally is on screen
  let sandsGrew = false; // a sector just cleared: the time sands grew (Pablo says so after the tally)
  /** Whatever waits for the map (a scene, a question) waits for the tally to close first. */
  const afterTally = () => tallyOpen || Promise.resolve();

  /** A level is over: count in what it gave, then (on "Turpināt") the map, without the old summary. */
  function finishLevel(summary, next = openMap) {
    mark(`tally ${stopId || "-"}`);
    showTally(summary).then(() => {
      try {
        next();
      } catch (err) {
        // whatever broke on the way to the map, never a dead screen: the error is kept, the lobby opens
        console.error(err);
        window.__logError?.((err && err.stack) || err, "finishLevel");
        openLobby();
      }
    });
  }

  function tallyIcon(type) {
    if (type === "pocket") return L.artifactImg("pocket", artLevel("pocket")) ? `<img class="tally-icon" alt="" src="${L.artifactImg("pocket", artLevel("pocket"))}" />` : `<svg class="tally-icon" aria-hidden="true"><use href="#i-pocket"/></svg>`;
    if (type === "coin" || type === "gem") return `<svg class="tally-icon" aria-hidden="true"><use href="#i-${type}"/></svg>`;
    if (String(type).includes("skull")) return `<img class="tally-icon" alt="" src="${BLACK_SKULL}" />`;
    return "";
  }

  /**
   * The lines of a summary, one after another, quickly: numbers count up,
   * specials fly into the hold (those that do not fit flash red). A tap
   * shows everything at once; "Turpināt" closes it.
   */
  function showTally({ title, lines }) {
    els.tallyKicker.textContent = els.levelLabel.textContent;
    els.tallyTitle.textContent = title;
    els.tallyLines.innerHTML = "";
    // a road level won: the coins it paid itself (not a chest's, a bonus's or a status's) doubled for an ad;
    // offered on every third such win only, so it stays a treat and not a habit
    $("tallyAd")?.remove();
    const road = ["road", "branch"].includes(L.parseStop(stopId || "")?.kind) && pirateId === null;
    const won = state && state.status === "won" && !state.arena && mode === "timed" && road;
    if (won) progress.adDoubleCount = (progress.adDoubleCount || 0) + 1;
    const offer = won && progress.adDoubleCount % 3 === 0;
    const coinsWon = offer ? lines.filter(([label, v, tone]) => tone === "coin" && label === T`Monētas`).reduce((a, [, v]) => a + (Number(String(v).match(/^\+(\d+)/)?.[1]) || 0), 0) : 0;
    if (coinsWon > 0) {
      const ad = document.createElement("button");
      ad.id = "tallyAd";
      ad.type = "button";
      ad.className = "btn primary tally-ad";
      ad.textContent = T`▶ Monētas ×2 (+${coinsWon})`;
      ad.addEventListener("click", async (event) => {
        event.stopPropagation();
        ad.disabled = true;
        if (!(await watchAd())) return void (ad.disabled = false);
        progress.coins += coinsWon;
        saveProgress();
        updateWallet();
        sound.play("buy");
        ad.textContent = T`Monētas ×2 ✓`;
      });
      els.tallyGo.insertAdjacentElement("beforebegin", ad);
    }
    const rows = lines.map(([label, value, tone, hold]) => {
      const li = document.createElement("li");
      li.className = `tally-line${tone ? ` ${tone}` : ""}`;
      li.innerHTML = `<span class="tally-label"></span><b class="tally-value"></b>`;
      li.firstChild.insertAdjacentHTML("afterbegin", tallyIcon(tone));
      li.firstChild.append(label);
      const valueEl = li.lastChild;
      const text = String(value);
      const m = text.match(/^([+−\-×]?)(\d+)(.*)$/);
      const balls = [];
      if (hold) {
        // a ball per special: the ones that fit, then the ones the full ship could not take
        for (const t of STOCK_TYPES) {
          for (let k = 0; k < (hold.kept[t] || 0); k++) balls.push({ t, ok: true });
          for (let k = 0; k < (hold.lost[t] || 0); k++) balls.push({ t, ok: false });
        }
        valueEl.innerHTML = balls.map((x) => `<i class="tally-ball t-${x.t}${x.ok ? "" : " lost"}"></i>`).join("");
        if (balls.some((x) => !x.ok)) valueEl.insertAdjacentHTML("beforeend", `<em class="tally-full">${T`kuģis pilns`}</em>`);
      } else valueEl.textContent = m ? `${m[1]}0${m[3]}` : text;
      els.tallyLines.appendChild(li);
      return { li, valueEl, m, text, balls: [...valueEl.querySelectorAll(".tally-ball")], full: valueEl.querySelector(".tally-full") };
    });
    els.tally.hidden = false;
    sound.duck(true);
    let skip = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false;
    const pause = (ms) => (skip ? Promise.resolve() : wait(ms));
    const finish = (r) => {
      r.li.classList.add("in");
      if (r.m) r.valueEl.textContent = r.text;
      for (const b of r.balls) b.classList.add("in");
      if (r.full) r.full.classList.add("in");
    };
    const play = async () => {
      await pause(250);
      for (const r of rows) {
        if (skip) break;
        r.li.classList.add("in");
        sound.play("ui");
        if (r.m) {
          const target = Number(r.m[2]);
          const ms = Math.min(520, 160 + target * 2);
          const t0 = performance.now();
          await new Promise((resolve) => {
            let lastTick = -1;
            const step = (now) => {
              const t = skip ? 1 : Math.min(1, (now - t0) / ms);
              r.valueEl.textContent = `${r.m[1]}${Math.round(target * t)}${r.m[3]}`;
              const k = Math.floor(t * 6);
              if (k !== lastTick && t < 1) (lastTick = k), sound.play("tally", k);
              if (t < 1) requestAnimationFrame(step);
              else resolve();
            };
            requestAnimationFrame(step);
          });
        }
        for (const b of r.balls) {
          if (skip) break;
          await pause(110);
          b.classList.add("in");
          sound.play(b.classList.contains("lost") ? "tick" : "forge");
        }
        if (r.full && !skip) {
          r.full.classList.add("in");
        }
        await pause(170);
      }
      for (const r of rows) finish(r);
    };
    play();
    tallyOpen = new Promise((resolve) => {
      els.tally.onclick = (event) => {
        if (event.target.closest("#tallyGo")) {
          skip = true;
          els.tally.hidden = true;
          els.tally.onclick = null;
          tallyOpen = null;
          resolve();
        } else skip = true; // a tap anywhere else: show it all now
      };
    });
    return tallyOpen;
  }

  /** The level just won, shown at the top of the map. */
  function showSummary(summary) {
    const box = els.mapSummary;
    box.hidden = !summary;
    if (!summary) return;
    box.querySelector("h3").textContent = summary.title;
    const list = box.querySelector("ul");
    list.innerHTML = "";
    for (const [label, value, tone] of summary.lines) {
      const li = document.createElement("li");
      if (tone) li.className = tone;
      li.innerHTML = "<span></span> <b></b>";
      li.firstChild.textContent = label;
      li.lastChild.textContent = value;
      list.appendChild(li);
    }
  }

  // the mine timers count down while the map is open
  setInterval(() => {
    // (not while a story scene or his flight is on: the picture would jump)
    if (!els.mapScreen.hidden && !flying && !comic && !storyFlight && !finaleEnding) {
      const top = els.mapScreen.querySelector(".map-scroll").scrollTop;
      starMap.render(mapView());
      els.mapScreen.querySelector(".map-scroll").scrollTop = top;
    }
  }, 30000);

  /** The level's map button: inside a light realm it leads back to the realm. */
  function toMap() {
    if (arena && !arena.over && !arena.duel) return void arenaGiveUp();
    // puzzles are opened from the lobby: the button goes back there
    if (mode === "puzzle") return void openLobby();
    // in the middle of a room: the game waits, and asks first (the room would be lost)
    if (mode === "timed" && state && state.status === "playing" && state.shotsUsed > 0 && !mineRun && !ambushId && !pirateId) {
      story({
        kicker: T`Pauze`,
        title: T`Tiešām uz karti?`,
        text: T`Istaba vēl nav izieta. Ja aiziesi, tā būs jāsāk no jauna.`,
        yes: T`Turpināt spēlēt`,
        no: T`Uz karti`,
        onYes: () => {},
        onNo: leaveToMap,
      });
      return;
    }
    leaveToMap();
  }
  function leaveToMap() {
    if (realmSector !== null && !(state && state.status === "playing" && (ambushId || pirateId))) openRealm(realmSector);
    else openMap();
  }

  function closeMap() {
    if (!els.mapScreen.hidden) mapClosedAt = performance.now();
    els.mapScreen.hidden = true;
    document.body.classList.remove("map-open");
    space.setPaused((document.body.classList.contains("room-pic") || !els.lobbyScreen.hidden));
    sound.duck(false);
  }

  // ---------- tutorial ----------

  function startTutorial() {
    tutorial.active = true;
    tutorial.shots = 0;
    timerStart = Infinity; // the clock starts after the guided shots
    setTimeout(() => tutorial.active && pointNext(), 600);
  }

  /** The launcher whose shot destroys the most cores (else lands next to one). */
  function hintFeed() {
    let best = null;
    state.feeds.forEach((_, i) => {
      const plan = R.planShot(state, i);
      if (!plan.ok) return;
      const n = state.size;
      const cores = plan.outcome.clear.filter((k) => plan.after[k]?.core).length;
      const L = plan.landing;
      const near = [L - n, L + n, L % n ? L - 1 : -1, (L + 1) % n ? L + 1 : -1].some(
        (k) => k >= 0 && k < n * n && state.cells[k]?.core && state.cells[k].color === plan.ball.color,
      );
      const value = cores * 100 + plan.outcome.clear.length * 10 + (near ? 5 : 0);
      if (value > 0 && (!best || value > best.value)) best = { i, value };
    });
    return best ? best.i : null;
  }

  function pointNext() {
    const feed = hintFeed();
    view.showHand(feed);
    view.hintCores(tutorial.shots === 1);
    if (feed === null) return endTutorial();
    setMessage(
      tutorial.shots === 0
        ? coarsePointer
          ? T`Turi pirkstu uz iezīmētās bumbas un atlaid.`
          : T`Uzklikšķini uz iezīmētās bumbas.`
        : T`Bumbas ar zelta loku ir kodoli: iznīcini tos visus. Vēl viens šāviens!`,
      "info",
    );
  }

  function endTutorial() {
    tutorial.active = false;
    view.showHand(null);
    for (const el of els.board.querySelectorAll(".hint-core")) el.classList.remove("hint-core");
    progress.tutorialDone = true;
    saveProgress();
    setMessage(T`Katrs sprādziens piepilda laika joslu. Lielākas grupas un sērijas dod vairāk.`, "info");
    const bar = hintFor("time");
    (bar ? coachAt(bar, { hold: 3000 }) : Promise.resolve()).then(() => {
      view.callout(T`LAIKS SĀKAS!`, "level");
      timerStart = performance.now() + 900;
    });
  }

  /** One-time pointers: a Nova or a Rainbow made in a launcher, the finger on it until it is fired. */
  function firstTimeHints(result) {
    if (arena) return; // (the arena teaches nothing: the moves are the player's own)
    for (const type of ["nova", R.RAINBOW]) {
      const f = result.forged.find((x) => x.ball.type === type);
      if (f && !progress.seen[`coach:${type}`]) {
        progress.seen[`coach:${type}`] = true;
        saveProgress();
        coachFeed(f.feedIndex);
        return;
      }
    }
  }

  /**
   * A special explained by hand, no words from Pablo: the finger on it in the
   * hold (nothing else can be done), then on the launcher to fire it from,
   * then it is fired. The clock waits meanwhile.
   */
  let specialCoach = null; // { stage: "chip" | "feed", type, feed }
  function coachChip(type) {
    // (not in the last boss's fight: nobody stops to explain anything there)
    if (arena || state?.finale || !els.holdTray.querySelector(`[data-kind="${type}"]`)) return;
    progress.seen[`coach:${type}`] = true;
    saveProgress();
    if (state.armed) R.disarmBank(state), afterArm();
    specialCoach = { stage: "chip", type };
    document.body.classList.add("coaching");
    pointAtChip(type);
  }
  function coachFeed(feed) {
    if (feed === null || feed === undefined) return endCoach();
    specialCoach = { ...(specialCoach || {}), stage: "feed", feed };
    document.body.classList.add("coaching");
    view.showHand(feed);
  }
  function endCoach() {
    specialCoach = null;
    document.body.classList.remove("coaching");
    clearChipHands();
    if (!tutorial.active) view.showHand(null);
  }
  /** The best launcher for the special in hand (any that can fire, at worst). */
  function coachTarget() {
    // (the special in hand: the launcher where it does the most, tried on a copy of the field; a few tries each, as what comes next is a guess)
    const type = state.armed?.type || specialCoach?.type;
    if (type) {
      const base = structuredClone(state);
      base.armed = null;
      let best = null;
      for (let i = 0; i < state.feeds.length; i++) {
        let sum = 0;
        for (let k = 0; k < 3; k++) {
          const t = trialShot(base, i, type);
          if (!t) {
            sum = -1;
            break;
          }
          sum += t.cleared * 10 + t.gain;
        }
        if (sum > 0 && (!best || sum > best.sum)) best = { i, sum };
      }
      if (best) return best.i;
    }
    const best = hintFeed();
    if (best !== null) return best;
    const ok = state.feeds.findIndex((_, i) => R.planShot(state, i).ok);
    return ok >= 0 ? ok : null;
  }

  function startPuzzle(id) {
    mode = "puzzle";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    mineRun = null;
    const def = PUZZLES.find((p) => p.id === id) || PUZZLES[0];
    applySector(def.colors - 2);
    levelNo = def.id;
    begin(makeState(def));
    progress.lastMode = "puzzle";
    saveProgress();
    view.callout(def.name.toUpperCase(), "level");
    setMessage(T`Notīri visu laukumu: neviena bumba nedrīkst palikt.`, "info");
    // the first rainbow snake, the first fused Nova: one word on how they go off
    const has = (ch) => def.map.some((row) => row.includes(ch));
    const tip = has("@") && !progress.seen["tip:fuse"] ? "fuse" : has("*") && !progress.seen["tip:snake"] ? "snake" : null;
    if (tip) {
      progress.seen[`tip:${tip}`] = true;
      saveProgress();
      setTimeout(() =>
        story({
          kicker: T`Puzle`,
          title: tip === "fuse" ? T`Nova ar degli` : T`Varavīksnes uz lauka`,
          text: tip === "fuse" ? T`Uzsprāgst, kad blakus sprāgst grupa, un aizdedzina kaimiņus. Viens šāviens var paņemt pusi lauka.` : T`Varavīksne der jebkurai krāsai. Varavīkšņu ķēde sprāgst no jebkura pieskāriena.`,
          yes: T`Skaidrs`,
          onYes: () => {},
        }), 700);
    }
  }

  /** Each sector's pirates answer to their own captain: Bzz, Lūrs, Āmurs. */
  // (Lūrs in sector 4 is a second meeting: scenes of his own, the first ones were played once)
  const CAPTAIN_SCENES = ["pirate", "lurs", "amurs", "lursAgain"];
  function pirateScene(moment, stop = pirateId) {
    // sector 6 has all three: each fight names its own captain
    const own = stop && L.parseStop(stop).pirate ? L.pirateCfg(L.parseStop(stop).pirate) : null;
    if (own && own.captain) return own.captain + moment;
    const sector = stop ? L.parseStop(stop).sector : 0;
    return (CAPTAIN_SCENES[sector] || CAPTAIN_SCENES[0]) + moment;
  }

  /** A level's state; its settings are kept so Pablo knows what is new in it. */
  let lastDef = {};
  let gooClockT = 0; // the diamond rooms' clock for the putty (gooClock)
  function makeState(def) {
    // (the guard: the enemy's black putty is slower to grow)
    if (def.goo && hasStatus("guard")) def = { ...def, goo: { ...def.goo, every: (def.goo.every || 2) + 1 }, gooTickSec: def.gooTickSec ? def.gooTickSec * 1.3 : def.gooTickSec };
    lastDef = def;
    return R.createState(def);
  }

  /**
   * Everything new in the level just started that Pablo has not explained
   * yet. Runs after the start function has set the scene (trap, pirates…).
   */
  function startLessons() {
    // (a level set up behind the lobby or the map waits until it is really played)
    pendingHints = [];
    if (!state || state.mode !== "timed" || tutorial.active || !els.lobbyScreen.hidden || !els.mapScreen.hidden) return;
    const d = lastDef;
    const ids = [];
    // the first trap: he introduces himself, then Pablo explains
    if (trapId && !trapChallenge) ids.push("trap");
    if (["monster", "tentacle"].includes(L.parseStop(stopId || "")?.kind)) ids.unshift("monsterSeen");
    if (L.parseStop(stopId)?.kind === "crackBoss") {
      const room = L.parseStop(stopId).room;
      ids.unshift(room === "cx" ? "crackBigMeet" : room === "cm" ? "crackMonsterMeet" : "crackMeet");
    }
    if (stopId === "5:kb") ids.unshift("kingFortress");
    if (pirateId) {
      const p = L.parseStop(pirateId);
      const cfg = p.kind === "pirateBase" ? null : L.piratesFor(p.sector, progress.routes).find((x) => x.id === pirateId);
      // the captain's own ambush has its own scene (his crews' raids had the first one)
      const ambush = cfg && cfg.kind === "ambush" && STORY.SCENES[pirateScene("Ambush")];
      // (our own raids, Kais's trap and a mine's siege have their own words)
      if (!["kaiRaid", "lavaRaid", "pirateSiege", "pirateHeld"].includes(p.kind)) ids.push(pirateScene(p.kind === "pirateBase" ? "Base" : ambush ? "Ambush" : "Attack"));
      // back at their base after losing: they laugh at us and wish us luck (one of three)
      if (p.kind === "pirateBase" && progress.pirateTries[pirateId]) {
        const taunt = pirateScene(`Taunt${1 + Math.floor(Math.random() * 3)}`);
        if (STORY.SCENES[taunt]) playScene(taunt);
      }
    }
    // the stranger rides along to the base that holds his ship
    if (pirateId === STRANGER_BASE && diamondStage() === "ship") ids.unshift("strangerRide");
    // the signal led into the lair: the guard swore there were no pirates here
    if (pirateId && isLairPost(pirateId)) ids.unshift("lairFound");
    // what is new in the room: no Pablo any more, a finger shows it (after "Aiziet!")
    const hints = [];
    if (trapId && !trapChallenge) hints.push("trap");
    if (pirateId) hints.push("pirates");
    if (d.mines) hints.push("mines");
    if (d.mineDrift) hints.push("mineDrift");
    if (d.bomb) hints.push("bomb");
    if (d.ice) hints.push("ice");
    if (d.armored) hints.push("armored");
    if (d.ripen) hints.push("ripen");
    if (d.asteroids) hints.push("asteroids");
    if (d.boss) hints.push(d.boss.kind);
    else if (d.goo) hints.push("goo");
    if (d.locks) hints.push("locks");
    if (d.metal) hints.push("metal");
    if (d.closedFeeds) hints.push("closed");
    if (d.runner) hints.push("runner");
    if (d.relics) hints.push("relics");
    if (anomalyId !== null) hints.push("dark");
    if (!trapId && d.waves > 1) hints.push("waves");
    pendingHints = hints.filter((h) => !progress.seen[`hint:${h}`]);
    // the secret road to a chest: Pablo reads the map at its start and just before the chest
    const stop = stopId ? L.parseStop(stopId) : null;
    if (stop && stop.kind === "secret") {
      const road = L.secretRoad(stop.sector, stop.of, progress.routes);
      if (stop.j === 1) ids.unshift("secretStart");
      else if (road && stop.j === road.levels.length) ids.unshift("secretNear");
    }
    // a trap: its red "SLAZDS!" first, the words after it
    const talk = () => {
      for (const id of ids) if (id && STORY.SCENES[id]) playScene(id, { once: true });
    };
    const alarm = alarmAt + ALARM_MS - performance.now();
    if (alarm > 0 && ids.length) setTimeout(talk, alarm);
    else talk();
  }

  /** Before the second wave, the first time in each kind of room, the others have a word. */
  function waveTalk() {
    const kind = stopId ? L.parseStop(stopId).kind : null;
    // (our own raids, Kais's trap and a mine's siege have no captain to shout)
    const captainless = pirateId && ["kaiRaid", "lavaRaid", "pirateSiege", "pirateHeld"].includes(L.parseStop(pirateId).kind);
    const id = trapId ? "waveTrap" : ambushId ? "waveAmbush" : pirateId ? (captainless ? null : pirateScene("Wave")) : kind === "quest" ? "waveQuest" : kind === "chase" ? (progress.kaiBeaten ? "waveFollow" : "waveChase") : null;
    if (id && !progress.seen[`scene:${id}`]) setTimeout(() => state.status === "playing" && playScene(id, { once: true }), 900);
  }

  // ---------- before a room: what it counts, and a picture tip ----------

  let introTimer = 0;
  /**
   * Before a room of the voyage: a card that says, big and blinking, whether
   * the room counts seconds or moves (and how many), what is to be done in
   * it and what is in the way, and one tip drawn as a picture. It waits for
   * "Aiziet!"; then the counter's icon flies to its place and the room begins.
   */
  /** A room with a devourer's hole (not the mason, not the black putty). */
  const devourerRoom = () => Boolean(state.boss && (state.boss.kind === "devourer" || state.boss.kind === "twin"));
  function showRoomIntro() {
    clearTimeout(introTimer);
    // a devourer is born once the room starts (see view.devourerBirth)
    view.unborn = devourerRoom();
    view.dressBoss(state);
    const intro = els.roomIntro;
    const moves = state.mode === "puzzle" && state.shotsLeft < 999;
    const free = state.mode === "puzzle" && !moves;
    intro.classList.remove("leaving");
    els.roomIntroKind.classList.remove("flying");
    els.roomIntroKind.classList.toggle("moves", moves);
    els.roomIntroKind.classList.toggle("free", free);
    els.roomIntroTitle.textContent = els.levelLabel.textContent;
    // the clock is an hourglass; moves are a ball in motion
    els.roomIntroPic.innerHTML = moves
      ? `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-moves"/></svg>`
      : `<img alt="" src="${CAPSULE_IMG[25]}" />`;
    els.roomIntroWord.textContent = free ? T`BEZ LIMITA` : moves ? T`GĀJIENI` : T`LAIKS`;
    els.roomIntroCount.textContent = state.arena ? T`${L.ARENA.seconds} s` : free ? "∞" : moves ? String(state.shotsLeft) : T`${Math.round(state.time)} s`;
    els.roomIntroGoal.innerHTML = roomGoal();
    els.roomIntroTip.innerHTML = tipPicture();
    intro.hidden = false;
    document.body.classList.add("intro-on");
    requestAnimationFrame(() => els.roomIntroGo.focus({ preventScroll: true }));
  }
  /** "Aiziet!": the icon flies off to the counter it stands for, then the room begins. */
  function startFromIntro() {
    if (els.roomIntro.hidden || els.roomIntro.classList.contains("leaving")) return;
    const moves = els.roomIntroKind.classList.contains("moves");
    const target = moves ? els.shotsStat : els.timebar;
    const from = els.roomIntroKind.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    els.roomIntroKind.style.setProperty("--fly-x", `${to.left + to.width / 2 - (from.left + from.width / 2)}px`);
    els.roomIntroKind.style.setProperty("--fly-y", `${to.top + to.height / 2 - (from.top + from.height / 2)}px`);
    els.roomIntroKind.classList.add("flying");
    els.roomIntro.classList.add("leaving");
    sound.play("ui");
    introTimer = setTimeout(() => {
      els.roomIntro.hidden = true;
      document.body.classList.remove("intro-on");
      bump(target);
      // a devourer room: the devourer is born out of a pile of balls
      if (devourerRoom()) view.devourerBirth(state);
      // the room wakes up: the board gives a jolt as the card leaves
      els.board.classList.remove("shake-s", "shake-m", "shake-l", "punch");
      void els.board.offsetWidth;
      els.board.classList.add("shake-m");
      setTimeout(() => els.board.classList.remove("shake-m"), 400);
      // the new things of this room, one finger at a time (a devourer is born first)
      if (pendingHints.length) setTimeout(runHints, devourerRoom() ? 1900 : 500);
    }, 480);
  }
  els.roomIntroGo.addEventListener("click", startFromIntro);
  $("arenaMeSlot").addEventListener("click", arenaUseSlot);
  $("arenaClose").addEventListener("click", () => {
    els.arenaSheet.hidden = true;
    sound.duck(overlayOpen());
  });
  // (the same, at the top: no scrolling down to the bottom for the way out)
  $("arenaMapTop").addEventListener("click", () => $("arenaClose").click());

  // ---------- the finger: what is new, shown instead of told ----------

  let pendingHints = [];
  let coaching = null; // a finger hint on screen: the clock waits
  const cellsOf = (type) => state.cells.map((c, i) => (c && c.type === type ? i : -1)).filter((i) => i >= 0);
  const firstCell = (test) => state.cells.findIndex((c) => c && test(c));
  /** Where the finger points for each new thing, and its few words. */
  function hintFor(id) {
    const cell = (i, label) => (i >= 0 ? { rect: view.cellRect(i), label } : null);
    const dom = (el, label) => (el && el.offsetParent !== null ? { rect: el.getBoundingClientRect(), label } : null);
    switch (id) {
      case "trap":
        return dom(els.coresLabel, T`Savāc enerģiju!`);
      case "pirates":
        return cell(firstCell((c) => c.core), T`Iznīcini kuģus!`);
      case "mines":
        return cell(state.mines[0] ?? -1, T`Mīna: neapstājies te!`);
      case "mineDrift":
        return cell(state.mines[0] ?? -1, T`Mīnas rāpo!`);
      case "bomb":
        return cell(cellsOf("bomb")[0] ?? -1, T`Spridzini blakus!`);
      case "armored":
        return cell(firstCell((c) => c.core && c.armor > 0), T`Divi sitieni!`);
      case "ice":
        return cell(firstCell((c) => c.ice > 0), T`Ledus! Spridzini blakus!`);
      case "ripen":
        return cell(firstCell((c) => c.type === "normal" && !c.core), T`Kļūs par kodolu!`);
      case "asteroids":
        return cell(firstCell((c) => c.type === "stone" && !c.mason), T`Spridzini blakus!`);
      case "devourer":
      case "twin":
        return cell(cellsOf("hole")[0] ?? -1, T`Spridzini blakus!`);
      case "builder":
        return cell(cellsOf("boss")[0] ?? -1, T`Spridzini blakus!`);
      case "goo":
        return cell(cellsOf("goo")[0] ?? -1, T`Melnums aug! Spridzini blakus!`);
      case "crystal":
        return cell(cellsOf("boss")[0] ?? -1, T`Lauz kristālu, sit briesmonim!`);
      case "eye":
        return cell(cellsOf("boss")[0] ?? -1, T`Spridzini pie acs!`);
      case "locks":
        return cell(cellsOf("lock")[0] ?? -1, T`Spridzini blakus!`);
      case "metal":
        return cell(cellsOf("metal")[0] ?? -1, T`Nesaplīst!`);
      case "closed": {
        const f = state.feeds.findIndex((x) => x.closed);
        return f >= 0 ? dom(els.board.querySelector(`.slot[data-feed="${f}"]`), T`Slēgts!`) : null;
      }
      case "runner":
        return cell(firstCell((c) => c.core), T`Trāpi viņam!`);
      case "relics":
        return cell(cellsOf("relic")[0] ?? -1, T`Daudz sitienu!`);
      case "dark":
        return cell(cellsOf("anomaly")[0] ?? -1, T`Spridzini blakus!`);
      case "waves":
        return dom(document.getElementById("waveBadge"), T`Vēl viļņi!`);
      case "time":
        return dom(els.timebar, T`Laiks!`);
      default:
        return null;
    }
  }
  /** A finger at a spot with a few words; a tap (or a few seconds) moves on. The clock waits. */
  function coachAt({ rect, label }, { hold = 3800, onTap = null } = {}) {
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.className = "coach";
      box.innerHTML = `<div class="coach-spot"></div><div class="coach-hand">${HAND_SVG}</div><div class="coach-label"></div>`;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      box.style.setProperty("--x", `${x}px`);
      box.style.setProperty("--y", `${y}px`);
      box.style.setProperty("--r", `${Math.max(rect.width, rect.height) / 2 + 8}px`);
      box.style.setProperty("--lx", `${Math.min(innerWidth - 110, Math.max(110, x))}px`);
      const lab = box.querySelector(".coach-label");
      lab.textContent = label;
      // the words sit above the spot, or below it near the top of the screen
      if (y < innerHeight * 0.3) box.classList.add("below");
      document.body.appendChild(box);
      // the words never run off the screen: as wide as they are, kept a finger's width inside both edges
      const half = lab.offsetWidth / 2 + 10;
      box.style.setProperty("--lx", `${Math.min(innerWidth - half, Math.max(half, x))}px`);
      coaching = box;
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        box.classList.add("out");
        setTimeout(() => box.remove(), 250);
        if (coaching === box) coaching = null;
        resolve();
      };
      box.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (onTap) onTap();
        end();
      });
      if (hold) setTimeout(end, hold);
    });
  }
  async function runHints() {
    const list = pendingHints;
    pendingHints = [];
    for (const id of list) {
      if (!state || state.status !== "playing") return;
      const h = hintFor(id);
      progress.seen[`hint:${id}`] = true;
      saveProgress();
      if (h) await coachAt(h);
    }
  }

  /** What the room asks for and what stands in the way, as small chips with pictures. */
  function roomGoal() {
    const chip = (icon, text, cls = "") => `<span class="goal-chip ${cls}">${icon}<b>${text}</b></span>`;
    const core = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="#48e8ff"/><circle cx="12" cy="12" r="10" fill="none" stroke="#ffd23f" stroke-width="2.4"/></svg>`;
    const lock = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#ffd23f" stroke-width="2.4"/><rect x="5" y="11" width="14" height="10" rx="2" fill="#ffd23f"/></svg>`;
    const skull = `<img class="chip-pic" alt="" src="${PIRATE_ICON}" />`;
    const out = [];
    const waves = state.lockWaves > 1 ? state.lockWaves : state.waves;
    if (state.arena) return chip(core, T`Vairāk punktu nekā pretiniekam`) + chip(core, T`Gājiens ilgst, kamēr spridzini: ${L.ARENA.misses} garām un beigas`) + chip(core, T`${L.ARENA.seconds} s katram raundā`);
    if (chestId !== null) out.push(chip(lock, T`${state.locks} slēdzenes`));
    else if (pirateId !== null || ambushId !== null) out.push(chip(skull, T`Pirātu kuģi`));
    else if (trapId !== null) out.push(chip(lock, T`Uzlādē slēdzeni`));
    else if (anomalyId !== null) out.push(chip(core, T`${state.anomalies} anomālijas`));
    else if (wreckId !== null) out.push(chip(core, T`${state.relics} senie akmeņi`));
    else if (catchId !== null && state.runner) out.push(chip(core, T`Trāpi Kaisam`));
    else if (state.boss) out.push(chip(core, L.levelShape(stopId).boss.name, "boss"));
    else if (!mineRun) out.push(chip(core, T`${R.coreCount(state)} kodoli`));
    if (waves > 1) out.push(chip(`<i class="goal-waves">${waves}</i>`, T`viļņi`));
    if (state.waveMoves) out.push(chip(`<i class="goal-plus">+${state.waveMoves + (state.sandsMoves || 0)}</i>`, T`gājieni par vilni`));
    // what makes it harder
    if (state.armored) out.push(chip("🛡️", T`bruņas`, "bad"));
    if (state.mines && state.mines.length) out.push(chip("💥", T`mīnas`, "bad"));
    if (state.bombCfg) out.push(chip("⏱️", T`laika bumbas`, "bad"));
    if (state.debris) out.push(chip("🪨", T`atkritumi`, "bad"));
    if (state.ripen) out.push(chip("⚠️", T`drūpošais ceļš`, "bad"));
    if (state.dark) out.push(chip("🌑", T`tumsa`, "bad"));
    if (state.goo && !state.boss) out.push(chip("🖤", T`melnā ķite`, "bad"));
    return out.join("");
  }
  function hideRoomIntro() {
    clearTimeout(introTimer);
    els.roomIntro.hidden = true;
    document.body.classList.remove("intro-on");
  }

  /**
   * The tips, as pictures (players do not read): what makes a rainbow, a
   * Nova, a laser; what the cores are; what the hourglass does. Only tips
   * that fit the ship and what has been found; they take turns.
   */
  // the balls' own pictures (paths written out: the one-file build inlines them)
  const TIP_BALL = { ember: "assets/balls/bomb-red.webp", azure: "assets/balls/bomb-blue.webp", sol: "assets/balls/bomb-yellow.webp" };
  const TIP_FRAME = "assets/balls/core-frame.webp";
  function tipPicture() {
    // a ball is its picture; a core is a smaller ball in the gold frame, as on the board
    const ball = (x, y, color, core = false) =>
      core
        ? `<image href="${TIP_BALL[color]}" x="${x - 11.5}" y="${y - 11.5}" width="23" height="23"/><image href="${TIP_FRAME}" x="${x - 16}" y="${y - 16}" width="32" height="32"/>`
        : `<image href="${TIP_BALL[color]}" x="${x - 13}" y="${y - 13}" width="26" height="26"/>`;
    const arrow = (x) => `<path d="M${x} 32h22m-7-7 7 7-7 7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    const icon = (x, id, size = 40) => `<use href="#${id}" x="${x}" y="${32 - size / 2}" width="${size}" height="${size}"/>`;
    const tips = [];
    // four of a colour: a rainbow
    tips.push({ id: "rainbow", svg: `${ball(14, 22, "ember")}${ball(40, 22, "ember")}${ball(14, 46, "ember")}${ball(40, 46, "ember")}${arrow(72)}${icon(112, "g-rainbow")}`, say: T`4 vienā krāsā` });
    // the cores: the balls with the gold ring are the goal
    tips.push({ id: "cores", svg: `${ball(20, 32, "azure", true)}${ball(56, 32, "sol", true)}${ball(92, 32, "ember", true)}${arrow(124)}<path d="M170 20l20 24M190 20l-20 24" stroke="#ff4d6d" stroke-width="5" stroke-linecap="round"/>`, say: T`Zelta loks = kodols` });
    if (shipMakes("nova")) tips.push({ id: "nova", svg: `${ball(20, 32, "sol", true)}<path d="M38 32h12M44 26v12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>${ball(76, 32, "azure", true)}${arrow(108)}${icon(148, "i-nova")}`, say: T`2 kodoli vienā šāvienā` });
    if (shipMakes("fire")) tips.push({ id: "fire", svg: `${ball(20, 32, "sol", true)}<path d="M38 32h12M44 26v12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>${ball(76, 32, "azure", true)}${arrow(108)}${icon(148, "i-fire")}`, say: T`2 kodoli vienā šāvienā` });
    if (shipMakes("laser")) tips.push({ id: "laser", svg: `${[0, 1, 2, 3].map((k) => ball(14 + k * 26, 32, "azure")).join("")}${arrow(124)}${icon(164, "i-laser")}`, say: T`4 vienā rindā` });
    // what the ship flown now makes from a big group (5 of a colour, or 4 in one straight line)
    const forge = [["blast", "i-blast"], ["chain", "i-chain"], ["tblast", "i-tblast"], ["white", "i-white"]].find(([k]) => shipMakes(k));
    const five = `${[0, 1, 2, 3, 4].map((k) => ball(14 + k * 22, 32, "sol")).join("")}${arrow(126)}`;
    if (forge) {
      tips.push({ id: `forge-${forge[0]}`, svg: `${five}${icon(160, "g-rainbow", 32)}${icon(192, forge[1], 32)}`, say: T`5 vienā krāsā vai 4 rindā` });
      tips.push({ id: `forge-${forge[0]}-2`, svg: `${five}${icon(160, "g-rainbow", 32)}${icon(192, forge[1], 32)}`, say: T`5 vienā krāsā vai 4 rindā` });
    } else if (!shipMakes("laser")) tips.push({ id: "five", svg: `${five}${icon(160, "g-rainbow", 32)}${icon(192, "g-rainbow", 32)}`, say: T`5 vienā krāsā = 2 varavīksnes` });
    // the balls found in a room are ours only when it is won
    tips.push({ id: "keep", svg: `${icon(14, "g-rainbow")}${icon(60, "i-nova")}${arrow(112)}${icon(154, "i-check")}`, say: T`Bumbas paliek tikai uzvarot` });
    // the putty: a shot beside it bites it
    if (state && state.goo) tips.push({ id: "goo", first: true, svg: `<circle cx="40" cy="32" r="20" fill="#14051d" stroke="#a33bff" stroke-width="3"/>${ball(82, 32, "azure")}${ball(108, 32, "azure")}${ball(134, 32, "azure")}${arrow(160)}<path d="M200 20l14 24M214 20l-14 24" stroke="#4cf2a1" stroke-width="5" stroke-linecap="round"/>`, say: T`Sprādziens blakus ķitei to nokož` });
    // (the room's own tip first, if it has one)
    const first = tips.find((t) => t.first);
    if (first) return `<svg viewBox="0 0 230 64" aria-hidden="true">${first.svg}</svg><b>${first.say}</b>`;
    if (artLevel("sands")) tips.push({ id: "sands", svg: `${icon(4, "i-sands")}<path d="M52 32h12M58 26v12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>${ball(100, 32, "sol", true)}${arrow(128)}${icon(168, "i-clock")}`, say: T`Jauns vilnis = vairāk laika` });
    const pick = tips[(progress.tipNo = ((progress.tipNo || 0) + 1)) % tips.length];
    return `<svg viewBox="0 0 230 64" aria-hidden="true">${pick.svg}</svg><b>${pick.say}</b>`;
  }

  // ---------- ads: always the player's choice, always with a prize ----------
  /**
   * A rewarded ad. On the phone with AdMob set up (the AdMob plugin and the
   * app's ids), the real one; until then a stand-in screen marked as a test,
   * so every place that offers an ad can be tried. Resolves true when it was
   * watched to the end (the prize is then given), false when it failed.
   */
  /** The AdMob rewarded ad units: one for the iPhone app, one for Android. */
  const ADMOB_REWARDED_ID =
    window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === "android"
      ? "ca-app-pub-5586419810012164/4289226532"
      : "ca-app-pub-5586419810012164/9935337288";
  /** The phone's own shop, by name. */
  const STORE_NAME = window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === "android" ? "Google Play" : "App Store";
  /** A native plugin of the iPhone app (null in a browser). */
  /** Running inside the iPhone app (not a browser). */
  function isNativeApp() {
    const cap = window.Capacitor;
    return Boolean(cap && cap.getPlatform && cap.getPlatform() !== "web");
  }
  function nativePlugin(name) {
    const cap = window.Capacitor;
    if (!cap || !cap.getPlatform || cap.getPlatform() === "web" || typeof cap.registerPlugin !== "function") return null;
    try {
      return cap.registerPlugin(name);
    } catch (err) {
      return null;
    }
  }
  const AdMob = nativePlugin("AdMob");
  let adsStarted = null;
  let adReady = null;
  let privacyChoices = false; // (Europe: the consent can be changed from the settings)
  /**
   * The ads start once, at the first start of the game: Google's consent form where the law asks for one
   * (and Apple's "Allow tracking" after it), then the SDK, then a reward video loaded in advance.
   */
  function startAds() {
    if (!AdMob) return Promise.resolve(false);
    adsStarted ||= (async () => {
      try {
        let info = await AdMob.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === "REQUIRED") info = await AdMob.showConsentForm();
        privacyChoices = info.privacyOptionsRequirementStatus === "REQUIRED";
        renderPrivacyButtons();
        try {
          const att = await AdMob.trackingAuthorizationStatus();
          if (att && att.status === "notDetermined") await AdMob.requestTrackingAuthorization();
        } catch (err) {
          /* (not an iPhone, or iOS without the tracking question) */
        }
        if (info.canRequestAds === false) return false;
        await AdMob.initialize({});
        preloadAd();
        return true;
      } catch (err) {
        console.error(err);
        return false;
      }
    })();
    return adsStarted;
  }
  function preloadAd() {
    if (!AdMob) return;
    adReady = AdMob.prepareRewardVideoAd({ adId: ADMOB_REWARDED_ID }).then(
      () => true,
      () => false,
    );
  }
  /**
   * Where the game runs. The apps: "ios" / "android". The web builds set
   * window.SS_PORTAL in portal.js: "crazygames", "gamedistribution", "poki",
   * "web" (itch.io, our own page: no ads). Opened from a file or this
   * computer (making the game): "dev", with the test stand-ins.
   */
  const PORTAL = isNativeApp()
    ? window.Capacitor.getPlatform()
    : window.SS_PORTAL || (location.protocol === "file:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "dev" : "web");
  const CG = () => window.CrazyGames && window.CrazyGames.SDK;
  let cgReady = null;
  function startCrazyGames() {
    if (PORTAL !== "crazygames") return Promise.resolve(false);
    cgReady ||= (async () => {
      try {
        if (!CG()) return false;
        await CG().init();
        // the save in the player's CrazyGames account: a browser that has none (or less) takes it and starts again with it
        const data = CG().data;
        if (data) {
          const cloud = data.getItem(STORAGE_KEY);
          const local = localStorage.getItem(STORAGE_KEY);
          const size = (t) => {
            try {
              return Object.keys(JSON.parse(t).done || {}).length + (JSON.parse(t).pathPoints || 0) / 1e6;
            } catch {
              return -1;
            }
          };
          if (cloud && cloud !== local && size(cloud) > size(local) && !sessionStorage.getItem("space-sliders.cgLoaded")) {
            localStorage.setItem(STORAGE_KEY, cloud);
            sessionStorage.setItem("space-sliders.cgLoaded", "1");
            sessionStorage.setItem("space-sliders.skipSplash", "1");
            location.reload();
            return false;
          }
          window.__cgData = data;
          if (local && local !== cloud) data.setItem(STORAGE_KEY, local);
        }
        // the portal's mute button (its own settings): the game's sound follows it
        const mute = (st) => st && typeof st.muteAudio === "boolean" && sound.setMuted?.(st.muteAudio);
        mute(CG().game.settings);
        CG().game.addSettingsChangeListener?.(mute);
        return true;
      } catch (err) {
        console.error(err);
        return false;
      }
    })();
    return cgReady;
  }
  /** CrazyGames: a rewarded video; true only when it ran to the end. */
  async function crazyAd() {
    if (!(await startCrazyGames())) return false;
    return new Promise((done) => {
      CG().ad.requestAd("rewarded", {
        adStarted: () => sound.duck(true),
        adFinished: () => done(true),
        adError: (err) => (console.error(err), done(false)),
      });
    });
  }
  /** GameDistribution: their SDK (main.min.js) answers on its own promise. */
  async function gdAd() {
    const gd = window.gdsdk;
    if (!gd || typeof gd.showAd !== "function") return false;
    try {
      await gd.preloadAd?.("rewarded");
      await gd.showAd("rewarded");
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  }
  /** Poki: a rewarded break. */
  async function pokiAd() {
    const poki = window.PokiSDK;
    if (!poki) return false;
    try {
      return Boolean(await poki.rewardedBreak());
    } catch (err) {
      console.error(err);
      return false;
    }
  }
  /** Can an ad be shown here at all? (itch.io and our own page: never; the ad buttons hide there) */
  // (CrazyGames allows no ads before a game's Full Launch: its build says so with SS_NO_ADS)
  const adsPossible = () => Boolean(AdMob) || (!window.SS_NO_ADS && ["crazygames", "gamedistribution", "poki", "dev"].includes(PORTAL));
  /** The real money shop is the apps' only (the web portals take no payments of ours). */
  const paymentsPossible = () => isNativeApp() || PORTAL === "dev";
  document.body.dataset.portal = PORTAL;
  document.body.classList.toggle("no-ads", !adsPossible());
  document.body.classList.toggle("no-pay", !paymentsPossible());
  // the portals want to know when the game is ready and when someone is playing
  // (CrazyGames measures the loading from its start to its end: the start as soon as the SDK answers, the end
  // once the page and its pictures are in)
  if (PORTAL === "crazygames")
    startCrazyGames().then((ok) => {
      if (!ok) return;
      CG().game.loadingStart?.();
      const done = () => setTimeout(() => CG().game.loadingStop?.(), 300);
      if (document.readyState === "complete") done();
      else addEventListener("load", done, { once: true });
    });
  if (PORTAL === "poki" && window.PokiSDK) window.PokiSDK.init().then(() => window.PokiSDK.gameLoadingFinished()).catch(() => {});
  function gameplayOn(on) {
    try {
      if (PORTAL === "crazygames" && CG()) on ? CG().game.gameplayStart() : CG().game.gameplayStop();
      if (PORTAL === "poki" && window.PokiSDK) on ? window.PokiSDK.gameplayStart() : window.PokiSDK.gameplayStop();
    } catch (err) {
      /* (the portal's SDK missing: nothing to tell) */
    }
  }

  // (a portal is told when the board is being played and when it is not: a menu, the map, a window)
  if (["crazygames", "poki"].includes(PORTAL)) {
    let was = false;
    setInterval(() => {
      const now = Boolean(state && state.status === "playing" && !overlayOpen() && !document.querySelector(".sheet:not([hidden]), .ad-offer"));
      if (now !== was) gameplayOn((was = now));
    }, 1000);
  }

  async function watchAd() {
    sound.duck(true);
    try {
      if (PORTAL === "crazygames") return (await crazyAd()) || adMissing();
      if (PORTAL === "gamedistribution") return (await gdAd()) || adMissing();
      if (PORTAL === "poki") return (await pokiAd()) || adMissing();
      if (PORTAL === "web") return adMissing();
      if (AdMob) {
        if (!(await startAds())) return adMissing();
        if (!adReady || !(await adReady)) {
          preloadAd();
          if (!(await adReady)) return adMissing();
        }
        adReady = null;
        try {
          const reward = await AdMob.showRewardVideoAd();
          return Boolean(reward);
        } finally {
          preloadAd();
        }
      }
      if (isNativeApp()) return adMissing();
      return await standInAd();
    } catch (err) {
      // (closed before the end: no prize)
      console.error(err);
      return false;
    } finally {
      sound.duck(overlayOpen());
    }
  }
  /** No ad to show right now (none to be had, or no network): says so, gives nothing. */
  /** A notice the player sees wherever they are (the board's message bar hides behind the shop). */
  function notice(text, detail) {
    setMessage(text, "bad");
    const box = document.createElement("div");
    box.className = "ad-offer";
    box.innerHTML = `<div class="ad-offer-card"><p class="notice-text"></p><small class="notice-detail"></small><button type="button" class="btn primary ad-yes"></button></div>`;
    box.querySelector(".notice-text").textContent = text;
    const d = box.querySelector(".notice-detail");
    if (detail) d.textContent = detail; else d.remove();
    box.querySelector(".ad-yes").textContent = "OK";
    box.querySelector(".ad-yes").onclick = () => box.remove();
    document.body.appendChild(box);
  }
  function adMissing() {
    notice(T`Reklāma šobrīd nav pieejama. Pamēģini vēlāk.`);
    return false;
  }
  /** The test stand-in: a dark screen, five seconds, then the prize. */
  function standInAd() {
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "ad-standin";
      box.innerHTML = `<p class="ad-tag"></p><b class="ad-count">5</b>`;
      box.querySelector(".ad-tag").textContent = T`TESTA REKLĀMA`;
      document.body.appendChild(box);
      let left = 5;
      const tick = setInterval(() => {
        left -= 1;
        box.querySelector(".ad-count").textContent = String(Math.max(0, left));
        if (left <= 0) {
          clearInterval(tick);
          box.remove();
          done(true);
        }
      }, 1000);
    });
  }
  /** A small offer with an ad: "▶ <label>" or "No". Resolves true when the ad was watched. */
  function adOffer(text, label) {
    if (!adsPossible()) return Promise.resolve(false);
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "ad-offer";
      box.innerHTML = `<div class="ad-offer-card"><p></p><button type="button" class="btn primary ad-yes"></button><button type="button" class="btn secondary ad-no"></button></div>`;
      box.querySelector("p").textContent = text;
      box.querySelector(".ad-yes").textContent = `▶ ${label}`;
      box.querySelector(".ad-no").textContent = T`Nē`;
      document.body.appendChild(box);
      box.querySelector(".ad-no").onclick = () => (box.remove(), done(false));
      box.querySelector(".ad-yes").onclick = async () => {
        box.remove();
        done(await watchAd());
      };
    });
  }

  // ---------- the clock or the moves ran out: more, for diamonds ----------

  const CONTINUE = { seconds: 15, moves: 10, gems: 5, wait: 6 };
  /** Resolves true when the player bought more (and the level goes on). */
  function offerContinue() {
    const moves = state.mode === "puzzle";
    const card = els.continueSheet.querySelector(".continue-card");
    card.classList.toggle("moves", moves);
    els.continueIcon.setAttribute("href", moves ? "#i-moves" : "#i-clock");
    els.continueTitle.textContent = moves ? T`Gājieni beigušies!` : T`Laiks beidzies!`;
    const rich = progress.gems >= CONTINUE.gems;
    els.continueYes.innerHTML = `<span class="gem-cost">${moves ? `+${CONTINUE.moves}` : `+${CONTINUE.seconds} s`} · <svg aria-hidden="true"><use href="#i-gem"/></svg>${CONTINUE.gems}</span>`;
    els.continueYes.disabled = !rich;
    els.continueNo.textContent = T`Padoties`;
    // (or an ad: the whole time bar back, or the moves)
    let adBtn = $("continueAd");
    if (!adBtn) {
      adBtn = document.createElement("button");
      adBtn.id = "continueAd";
      adBtn.type = "button";
      adBtn.className = "btn primary continue-ad";
      els.continueYes.insertAdjacentElement("afterend", adBtn);
    }
    adBtn.textContent = moves ? T`▶ +${CONTINUE.moves} gājieni` : T`▶ Pilna laika josla`;
    els.continueSheet.hidden = false;
    sound.duck(true);
    // the ring runs down (CONTINUE.wait seconds), then the offer gives up by itself
    const ring = $("continueRing");
    const num = $("continueNum");
    const round = 2 * Math.PI * 52;
    ring.style.strokeDasharray = String(round);
    const t0 = performance.now();
    let shown = -1;
    return new Promise((done) => {
      let raf = 0;
      const close = (yes) => {
        cancelAnimationFrame(raf);
        clearTimeout(fallback);
        els.continueYes.onclick = els.continueNo.onclick = null;
        els.continueSheet.hidden = true;
        sound.duck(overlayOpen());
        done(yes);
      };
      const step = () => {
        const left = CONTINUE.wait - (performance.now() - t0) / 1000;
        if (left <= 0) return void close(false);
        ring.style.strokeDashoffset = String(round * (1 - left / CONTINUE.wait));
        const whole = Math.ceil(left);
        if (whole !== shown) {
          shown = whole;
          num.textContent = String(whole);
          num.classList.remove("beat");
          void num.offsetWidth;
          num.classList.add("beat");
          if (whole <= 3) sound.play("tick", true);
        }
        raf = requestAnimationFrame(step);
      };
      // (frames may stop in the background: the offer still ends)
      const fallback = setTimeout(() => close(false), (CONTINUE.wait + 1.5) * 1000);
      step();
      els.continueYes.onclick = () => close(true);
      els.continueNo.onclick = () => close(false);
      $("continueAd").onclick = async () => {
        // (the ring stops while the ad runs)
        cancelAnimationFrame(raf);
        clearTimeout(fallback);
        const ok = await watchAd();
        close(ok ? "ad" : false);
      };
    });
  }
  /** Can this level be bought more time or moves? (not traps, mines, puzzles, the endless ambush) */
  const continuable = () =>
    mode === "timed" && trapId === null && !mineRun && ambushId === null && ["time", "shots"].includes(state.endReason) && !(state.mode === "puzzle" && state.shotsLeft > 999);

  /**
   * The gift chest (sector 1): the digging is heard. A badge shows how many
   * pirate ships are coming, and jumps when more set off; Pablo warns once
   * for each step. They attack on the flight after the chest.
   */
  let greedShown = -1;
  function greedOn() {
    return chestId !== null && L.parseStop(chestId).sector === 0 && L.parseStop(chestId).of === "secret" && L.piratesFor(0).some((x) => x.kind === "chest" && !progress.pirates[x.id]);
  }
  function showGreed() {
    const tier = L.greedTier(state.coins);
    if (state.coins <= 0 || tier === greedShown) return;
    const first = greedShown < 0;
    greedShown = tier;
    els.greedBadge.hidden = false;
    els.greedCount.textContent = `×${L.GREED_SHIPS[tier]}`;
    els.greedBadge.classList.remove("jump");
    void els.greedBadge.offsetWidth;
    els.greedBadge.classList.add("jump");
    // the finger on the badge: without it nobody notices the pirates gathering
    const point = (label) => setTimeout(() => !els.greedBadge.hidden && coachAt({ rect: els.greedBadge.getBoundingClientRect(), label }, { hold: 2200 }), 400);
    if (first && tier === 0) {
      view.callout(T`PIRĀTI SADZIRDĒJA!`, "lose");
      playScene("chestGreed1", { once: true }).then(() => point(T`Pirāti nāk!`));
      return;
    }
    if (tier >= 1) view.callout(tier >= 2 ? T`PIRĀTU FLOTE CEĻĀ!` : T`PIRĀTI SADZIRDĒJA!`, "lose");
    if (tier >= 1 && !progress.seen["scene:chestGreed1"]) playScene("chestGreed1", { once: true });
    if (tier === 1) point(T`Vairāk pirātu!`);
    if (tier >= 2) playScene("chestGreed2", { once: true });
  }
  /** Close to the whole fleet (350): Pablo warns while there is still time to stop. */
  function greedNear() {
    if (greedShown !== 1 || progress.seen["scene:chestGreedNear"] || state.coins < L.GREED[1] - 60) return;
    view.callout(T`FLOTE TUVOJAS!`, "lose");
    playScene("chestGreedNear", { once: true }).then(() => !els.greedBadge.hidden && coachAt({ rect: els.greedBadge.getBoundingClientRect(), label: T`Vēl mazliet, un visa flote!` }, { hold: 2600 }));
  }

  /** Moves added in a moves room (a new wave): a "+5" rises from the counter. */
  function movesGain(n) {
    const box = els.shotsStat.getBoundingClientRect();
    const tag = document.createElement("b");
    tag.className = "moves-gain";
    tag.textContent = `+${n}`;
    tag.style.left = `${box.left + box.width / 2}px`;
    tag.style.top = `${box.top + box.height / 2}px`;
    document.body.appendChild(tag);
    setTimeout(() => tag.remove(), 1300);
    els.shotsStat.classList.remove("gain");
    void els.shotsStat.offsetWidth;
    els.shotsStat.classList.add("gain");
    updateHud();
  }

  function begin(newState) {
    // (a friend's help left half done by a level left: gone)
    heroBusy = false;
    finaleStop();
    document.body.classList.remove("hero-dread");
    document.querySelector(".hero-help")?.remove();
    view.showHand(null);
    gooClockT = 0;
    if (arena && !newState.arena) leaveArena();
    capsuleSlotOn = false; // a level that takes a capsule turns it on (showCapsuleSlot)
    if (state && state.status === "playing" && state.armed) R.disarmBank(state);
    if (state && state.status === "playing") {
      // leaving a level early: rainbows taken out stay spent, unspent ones go back
      syncBank();
    }
    if (!newState.anomalies) restoreAnomalyHold();
    idleReset();
    state = newState;
    // the pool's share taken for this level belongs to it
    if (lent && !lent.state) lent.state = newState;
    inFlight = 0;
    shotGen += 1;
    keyAim = null;
    shownWave = 0;
    queueMicrotask(startLessons);
    els.board.classList.remove("pirate-fight", "dark", "dark-room", "bright", "trap-room");
    greedShown = -1;
    els.greedBadge.hidden = true;
    document.body.classList.remove("light-level");
    clearTimeout(darkTimer);
    clearInterval(litTimer);
    lit = new Map();
    document.body.classList.remove("free-room");
    els.board.querySelector(".trap-ring")?.remove();
    enterLevel();
    closeSheets();
    closeLobby();
    updateCapsuleSlot();
    els.board.classList.remove("ended");
    // (a room on the screen: the map, out of sight, lets go of its pictures; the phone's memory is small)
    if (els.mapScreen.hidden) starMap.release();
    // the last boss: its eyes in the putty, the clock and the points hidden
    if (state.finale) {
      if (finaleResumeNext && finaleSave) finaleResume();
      else {
        finaleSave = null;
        finaleBegin();
      }
    }
    finaleResumeNext = false;
    view.setSize(state.size);
    view.reset();
    view.sync(state);
    document.body.dataset.mode = state.mode;
    // (a puzzle: every shot can be taken back)
    undoStack = [];
    updateUndo();
    if (state.boss) document.body.dataset.boss = state.boss.kind;
    else delete document.body.dataset.boss;
    // the monster's eye and the black hole wear their own face on the devourer's 2×2
    const face = L.parseStop(stopId || "")?.kind === "monster" ? "monster" : stopId === "9:boss" ? "blackhole" : L.parseStop(stopId)?.kind === "crackBoss" ? "crack" : null;
    if (face) document.body.dataset.face = face;
    else delete document.body.dataset.face;
    // the black putty's rooms: the field breathes with a black-violet glow
    document.body.classList.toggle("goo-room", Boolean(state.goo));
    buildCoreDots();
    shownScore = coinTile() ? state.coins : state.score;
    els.score.textContent = String(shownScore);
    els.board.classList.remove("armed");
    els.multBadge.hidden = true;
    els.multBadge.classList.remove("broken");
    updateWallet();
    updateBank();
    updateHud();
    // every room of the voyage opens with what it counts and a picture tip
    // (the arena has its own start: face to face, then 3-2-1)
    if (mode === "timed" && progress.tutorialDone && !state.arena) showRoomIntro();
    else hideRoomIntro();
  }

  function restart() {
    // in an arena match: no starting over (that would dodge the loss), only giving up
    if (arena && !arena.over && !arena.duel) return void arenaGiveUp();
    // a road duel: back to the map (a lost duel costs nothing); flown in again, the room starts from its beginning
    if (arena && arena.duel) return void duelBack();
    if (mineRun && state.status === "playing") {
      setMessage(T`Raktuvēs katrā punktā ir viens gājiens. Rok, kamēr laiks!`, "bad");
      return;
    }
    // once the first shot is fired there is no running away (before it, the fight just waits)
    if ((ambushId || pirateId) && state.status === "playing" && state.shotsUsed > 0) {
      setMessage(T`No pirātiem nevar aizbēgt!`, "bad");
      return;
    }
    // (a room already being played: ask first; a mistap would throw it away)
    // (a puzzle starts over at once: trying again is the whole game there)
    if (state && state.status === "playing" && (state.shotsUsed || 0) > 0 && !restartAsked && mode !== "puzzle") return void askRestart();
    restartAsked = false;
    // (the last boss lost with old Brūss: again from there)
    finaleResumeNext = Boolean(state && state.finale && state.status === "lost" && finaleSave);
    // (an anomaly room is not a stop of the road: it starts over as itself)
    if (mode === "timed" && anomalyId && stopId === anomalyId) return void startAnomaly(anomalyId);
    if (mode === "timed") startStop(stopId, levelStartScore, { quiet: true });
    else startPuzzle(levelNo);
  }
  let restartAsked = false;
  /** "Start over?" — two picture-buttons, no reading. */
  function askRestart() {
    if (document.querySelector(".restart-ask")) return;
    const box = document.createElement("div");
    box.className = "restart-ask";
    box.innerHTML = `<div class="ra-card"><b></b><div class="ra-row"><button type="button" class="ra-yes"><img alt="" src="assets/ui/btn-restart.webp" /></button><button type="button" class="ra-no">✕</button></div></div>`;
    box.querySelector("b").textContent = T`Sākt no jauna?`;
    const close = () => box.remove();
    box.querySelector(".ra-no").addEventListener("click", close);
    box.addEventListener("click", (e) => e.target === box && close());
    box.querySelector(".ra-yes").addEventListener("click", () => {
      close();
      restartAsked = true;
      restart();
    });
    document.body.appendChild(box);
  }

  function aimHint() {
    return coarsePointer
      ? T`Turi pirkstu uz malas bumbas, lai redzētu, kur tā nonāks. Atlaid, lai šautu.`
      : T`Novieto kursoru uz malas bumbas, lai redzētu, kur tā nonāks. Klikšķis šauj.`;
  }

  // ---------- time bar loop ----------

  const BIG_CALLOUTS = ".callout.joke, .callout.tier-2, .callout.tier-3";
  const BRAKE = 0.25; // the clock runs at a quarter while one is up
  let lastFrame = performance.now();
  /**
   * A few seconds without a shot: the cores blink, and so do the launchers
   * whose shot would blow something up (otherwise a last core is easy to miss).
   */
  const IDLE_HINT_MS = 3500;
  let idleSince = 0;
  let idleShown = false;
  let idleBalls = []; // the launchers' balls marked by the hint
  function idleReset() {
    idleSince = performance.now();
    if (!idleShown) return;
    idleShown = false;
    view.hintCores(false);
    for (const el of els.board.querySelectorAll(".slot.feed.hint-shot")) el.classList.remove("hint-shot");
    for (const el of idleBalls) el.classList.remove("hint-shot");
    idleBalls = [];
  }
  function idleCheck(now, paused) {
    const quiet = !paused && state && state.status === "playing" && !inFlight && !tutorial.active && !arena;
    if (!quiet) {
      idleSince = now;
      return;
    }
    if (idleShown || now - idleSince < IDLE_HINT_MS) return;
    idleShown = true;
    view.hintCores(true);
    // the best shots: ones that blow something up; if none does, ones that land beside their own colour
    const n = state.size;
    const best = [];
    state.feeds.forEach((_, i) => {
      const plan = R.planShot(state, i);
      if (!plan.ok) return;
      let value = plan.outcome.clear.length * 10;
      if (!value && plan.after && plan.landing !== null && plan.landing !== undefined) {
        const r = Math.floor(plan.landing / n);
        const c = plan.landing % n;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const nb = plan.after[rr * n + cc];
          if (nb && nb.color && nb.color === plan.ball.color) value += 1;
        }
      }
      if (value) best.push([value, i]);
    });
    best.sort((x, y) => y[0] - x[0]);
    const bar = best.length && best[0][0] >= 10 ? 10 : best.length ? best[0][0] : Infinity;
    for (const [, i] of best.filter(([v]) => v >= bar).slice(0, 4)) {
      view.feedSlots[i]?.classList.add("hint-shot");
      const front = state.feeds[i].queue[0];
      const el = front && view.balls.get(front.id);
      if (el) {
        el.classList.add("hint-shot");
        idleBalls.push(el);
      }
    }
  }

  function frame(now) {
    // (frames come ~10 a second now, not 60: the clock takes the real time between them)
    let dt = Math.min(0.3, (now - lastFrame) / 1000);
    lastFrame = now;
    const paused = document.hidden || !els.comic.hidden || !els.menuSheet.hidden || !els.resultSheet.hidden || !els.mapScreen.hidden || !els.lobbyScreen.hidden || !els.realmScreen.hidden || !els.roomIntro.hidden || !els.continueSheet.hidden || !els.storySheet.hidden || Boolean(coaching) || Boolean(specialCoach) || now < timerStart;
    // a big word on the screen (a joke, MEGA, HIPER...): the clock brakes so it can be read
    const braked = !paused && !!view.popupLayer.querySelector(BIG_CALLOUTS);
    els.timebar.classList.toggle("braked", braked && !!state && state.status === "playing");
    if (braked) dt *= BRAKE;
    if (arena && !arena.over && !arena.busy && state && state.status === "playing" && !paused) {
      // the shooter's own clock for this turn (it brakes for the big words, like any clock)
      arena.clock -= dt;
      updateArena();
      if (arena.clock <= 0 && !inFlight) {
        if (arena.chaos) arenaEnd();
        else arenaEndTurn();
      }
    }
    // (the arena has only its turn clocks: the level's own clock never runs there)
    if (state && state.mode === "timed" && state.status === "playing" && !paused && !arena) {
      if (R.tick(state, dt) && !inFlight) {
        // held out to the end: the diamond lights up
        if (state.guard && state.guard.held) els.board.querySelector(".ball.blk-diamond")?.classList.add("lit");
        endLevel();
      }
      if ((state.guard || (lastDef?.gooTickSec && state.goo)) && state.status === "playing" && (!inFlight || heroFight)) gooClock(dt);
      // the mason on the clock: his stones come by the second (not while a ball is in the air)
      if (state.boss && state.boss.everySec && state.status === "playing" && !inFlight) masonTick(dt);
      checkCapsule();
      updateTimebar();
      const whole = Math.ceil(state.time);
      if (state.time <= LOW_TIME && whole !== lastTick && state.status === "playing") sound.play("tick", whole <= 5);
      lastTick = whole;
    }
    // the watchdog: a level that is over, and nothing is playing its end (a ball's animation never
    // came back, say): after a few seconds its end is started here, so the game never stands dead
    if (state && state.status !== "playing" && endingState !== state && !arena && !paused && (mode === "timed" || mode === "puzzle")) {
      endStuck += dt;
      if (endStuck > 4) {
        console.warn("watchdog: the level's end had not started", state.status, state.endReason, inFlight);
        inFlight = 0;
        endLevel();
      }
    } else endStuck = 0;
    if (state) sound.setIntensity(musicEnergy());
    sound.setScene(musicScene());
    idleCheck(now, paused);
    if (now - calmAt > 1000) (calmAt = now), calmLoops();
    // the king's base: darker and darker as its time runs out
    if (state && mode === "timed" && state.status === "playing" && L.parseStop(stopId)?.kind === "kingBase" && els.mapScreen.hidden) {
      const dusk = kingDusk(true);
      const dark = Math.round(Math.min(0.88, Math.pow(1 - state.time / state.timeMax, 1.4) * 0.95) * 50) / 50;
      if (dusk.style.opacity !== String(dark)) dusk.style.opacity = String(dark);
    }
    // (a full screen over the game: what is behind it is not painted at all, the phone stays cool)
    const covered = !els.mapScreen.hidden || !els.lobbyScreen.hidden || !els.realmScreen.hidden;
    // (the map's loops stop while it is put away)
    if (mapAwake !== !els.mapScreen.hidden) {
      mapAwake = !els.mapScreen.hidden;
      starMap?.setAwake?.(mapAwake);
    }
    if (document.body.classList.contains("covered") !== covered) {
      document.body.classList.toggle("covered", covered);
      // (uncovered: the field, asleep behind the map, is drawn again)
      if (!covered) view.canvas?.kick();
    }
    const lobbyUp = !els.lobbyScreen.hidden;
    if (document.body.classList.contains("lobby-up") !== lobbyUp) document.body.classList.toggle("lobby-up", lobbyUp);
    // the game's clock does not need 60 wake-ups a second (the balls and blasts keep their own smooth frames):
    // ~10 a second while a level runs, 4 when nothing does, so the phone sleeps in between
    const busy = state && state.status === "playing" && !paused;
    setTimeout(() => requestAnimationFrame(frame), busy ? 90 : 240);
  }
  requestAnimationFrame(frame);

  /** Which music loop: the lobby's, the map's, a fight's (bosses, traps, pirates) or the ordinary rooms'. */
  function musicScene() {
    if (!els.lobbyScreen.hidden) return "lobby";
    if (!els.mapScreen.hidden || !els.realmScreen.hidden) return "map";
    if (!state) return "map";
    const kind = stopId ? L.parseStop(stopId)?.kind : null;
    const fight = state.boss || ambushId !== null || pirateId !== null || trapId !== null || ["fakeShop", "kingBase", "monster", "crackBoss"].includes(kind);
    return fight ? "boss" : "play";
  }
  /** How driving the music is: calm early, urgent near a boss or when time runs low. */
  function musicEnergy() {
    if (state.status !== "playing") return 0.3;
    if (mode === "puzzle") return 0.25;
    const low = state.time <= LOW_TIME ? 1 - state.time / (LOW_TIME * 2) : 0;
    if (mineRun) return 0.45;
    const kind = L.parseStop(stopId).kind;
    const base = state.boss || kind === "ambush" ? 0.75 : 0.3 + (kind === "trap" ? 4 : L.stepOf(stopId)) * 0.04;
    return Math.max(base, low);
  }

  /** The mason boss on the clock: walls (and guard stones) as his seconds run out; the marks count down. */
  let masonShown = 0;
  // ---------- the last sector's tentacles: a friend comes to help ----------

  /**
   * One friend for each of the five tentacles out of the black hole, with
   * the specials of their own ship. The tentacle grows back whole a few times;
   * the last time it goes wild, faster than anyone could shoot, and when it
   * has all but filled the field, the friend flies in and shoots it to pieces.
   */
  const HERO_HELP = [
    // (the pirates: a different captain each time they come)
    { name: "Pirāti", img: "assets/cast/bzz-sly.webp", ball: "nova", shots: 8, say: "Vai te kāds sauca pēc palīdzības? Hahaa!", again: ["Atkal? Kā jūs norēķināsieties?", "Viss, pēdējā reize!"], faces: [["Kapteinis Bzz", "assets/cast/bzz-sly.webp"], ["Kapteinis Lūrs", "assets/cast/lizard-sly.webp"], ["Kapteinis Āmurs", "assets/cast/shark-laugh.webp"]] },
    { name: "Kais", img: "assets/cast/kaija-laugh.webp", img2: "assets/cast/stranger-happy.webp", ball: "fire", shots: 7, say: "Mūs laikam jūs negaidījāt, ha haaa!", again: ["Jūs nopietni? Labi, vēl viena uguns porcija.", "Es sāku domāt, ka jums tas patīk."] },
    { name: "Vanillo un Bullis", img: "assets/cast/parrot-badge.webp", img2: "assets/cast/guard-angry.webp", ball: "laser", shots: 9, say: "Policija! Sabiedrotie nonākuši nelaimē?!", again: ["Atkārtots pārkāpums! Neitralizēt!", "Trīskāršs pārkāpums, trīskāršs sods."] },
    { name: "Bea", img: "assets/cast/bea-point.webp", ball: "blast", shots: 8, say: "Neviens… manus draugus… neēdīs!!!", again: ["Kas tev nav skaidrs, tu pretīgais… melnais… melnamefupeed...", "Nē nu viss, tu mani esi nokaitināāāāāāāājis!"] },
    { name: "Vecais Brūss", img: "assets/cast/oldbruss-threat.webp", ball: "chain", shots: 8, say: "Saņemies, runci, treniņi ir beigušies.", again: ["Es nevarēšu tev palīdzēt mūžīgi.", "Eu, nu nopietni? Varbūt jūs arī šausiet?!"] },
  ];
  const heroSleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let heroBusy = false;
  // (the friend is shooting: the tentacle fights back meanwhile, it does not wait)
  let heroFight = false;
  /** The tentacle grew back for the last time: now it goes wild. */
  function heroRampage() {
    if (!state.heroTentacle || state.heroCame || state.rampage || !state.goo || state.goo.regrow > 0) return;
    state.rampage = true;
    state.goo.every = 1;
    state.goo.takes = 4;
    setTimeout(() => state.rampage && view.callout(T`TAS KĻŪST TRAKS!`, "lose", 0), 900);
    document.body.classList.add("hero-dread");
  }
  /** Gone wild and all but filling the field: the friend comes. */
  function heroWatch() {
    if (!state.heroTentacle || heroBusy || state.status !== "playing") return;
    const left = state.cells.filter((c) => c && c.type === "goo").length;
    if (state.rampage && !state.heroCame && left >= state.goo.max * 0.7) heroRescue();
    // (helped, and it got away from us again: the friend comes back)
    else if (state.heroCame && left >= state.goo.max * 0.6 && (state.heroVisits || 0) < 4) heroRescue();
  }
  const settle = async () => {
    for (let t = 0; t < 60 && (inFlight || !els.comic.hidden); t++) await heroSleep(100);
    await heroSleep(250);
  };
  async function heroRescue() {
    const hero = HERO_HELP[(state.heroTentacle - 1) % HERO_HELP.length];
    heroBusy = true;
    state.heroCame = true;
    state.rampage = false;
    state.heroVisits = (state.heroVisits || 0) + 1;
    const line = state.heroVisits === 1 ? hero.say : hero.again[(state.heroVisits - 2) % hero.again.length];
    await settle();
    // the friend flies in with a word
    const box = document.createElement("div");
    box.className = "hero-help";
    // (Kais comes with the lava man, in one ship: both of them)
    const face = hero.faces ? hero.faces[(state.heroVisits - 1) % hero.faces.length] : [hero.name, hero.img];
    box.innerHTML = `<img alt="" src="${face[1]}" />${hero.img2 ? `<img class="second" alt="" src="${hero.img2}" />` : ""}<div class="hero-say"><b></b><p></p></div>`;
    box.querySelector("b").textContent = T(face[0]);
    box.querySelector("p").textContent = T(line);
    document.body.appendChild(box);
    helpAboveBoard(box);
    sound.play("levelUp");
    await heroSleep(3400);
    // from here it fights back while they shoot: it grows wild, they fire fast
    heroFight = true;
    gooClockT = 0;
    if (state.goo) {
      state.goo.every = 1;
      state.goo.takes = 6;
    }
    // their specials, one after another, each where it cuts away the most of it
    const ours = { armed: state.armed, stock: state.stock };
    // (at least their own count of shots, and on until only a little of it is left to finish)
    const gooLeft = () => state.cells.filter((c) => c && c.type === "goo").length;
    for (let k = 0; k < Math.max(9, hero.shots) && state.status === "playing" && gooLeft() > 5; k++) {
      state.armed = null;
      // (every friend fights the way Bea did: their own ball, and big blasts between)
      const ball = k % 2 ? "blast" : hero.ball;
      const stock = { ...NO_STOCK, blast: 0, chain: 0, [ball]: 1 };
      let best = null;
      for (let i = 0; i < state.feeds.length; i++) {
        state.stock = { ...stock };
        const t = trialShot(state, i, ball);
        if (!t) continue;
        const left = t.after.cells.filter((c) => c && c.type === "goo").length;
        // (never the shot that would finish it: the last of it is ours)
        if (left < 6 || t.after.status !== "playing") continue;
        if (!best || left < best.left) best = { i, left };
      }
      if (!best) break;
      state.stock = { ...stock };
      if (!R.armBank(state, ball)) break;
      view.callout(`${STOCK_NAME[ball].toUpperCase()}!`, "combo", 0);
      box.classList.remove("fire");
      void box.offsetWidth;
      box.classList.add("fire");
      await handleFire(best.i, { bot: true });
      await settle();
      // (a short breath between: the friend is seen to fight, and it is seen to fight back)
      await heroSleep(450);
    }
    heroFight = false;
    // and what their balls left over, they blow away all at once: a little is left for us to finish
    if (state.status === "playing" && gooLeft() > 5) {
      const n = state.size;
      const cells = state.cells.map((c, i) => (c && c.type === "goo" ? i : -1)).filter((i) => i >= 0);
      const cx = cells.reduce((a, i) => a + (i % n), 0) / cells.length;
      const cy = cells.reduce((a, i) => a + Math.floor(i / n), 0) / cells.length;
      const keep = new Set(cells.slice().sort((a, b) => Math.hypot((a % n) - cx, Math.floor(a / n) - cy) - Math.hypot((b % n) - cx, Math.floor(b / n) - cy)).slice(0, 5));
      const vanished = [];
      for (const i of cells) {
        if (keep.has(i)) continue;
        vanished.push({ index: i, cell: state.cells[i] });
        state.cells[i] = null;
      }
      state.goo.next = [];
      if (state.boss && state.boss.kind === "goo") state.boss.hp = keep.size;
      sound.play("nova");
      view.callout(`${T(hero.name).toUpperCase()}!`, "combo", 0);
      await view.playGoo({ bitten: [], vanished, regrown: [], spread: [] }).catch(() => {});
      view.sync(state);
    }
    state.armed = ours.armed;
    state.stock = ours.stock;
    afterArm();
    box.classList.add("fade");
    setTimeout(() => box.remove(), 1800);
    document.body.classList.remove("hero-dread");
    // no more growing back now: it calms down, slow, but it still fights to the end
    if (state.goo) {
      state.goo.regrow = 0;
      state.goo.every = 2;
      state.goo.takes = 1;
    }
    gooClockT = 0;
    heroBusy = false;
    if (state.status === "playing") view.callout(T`TAS ATKĀPJAS… PIEBEIDZ VIŅU!`, "combo", 0);
    else endLevel();
  }

  // ---------- the last boss: everyone, then no one, then the light ----------

  /**
   * The thing out of the black hole. We fight it; it grows back. Everyone we
   * met on the way comes and fires at once: almost. It grows back bigger, every
   * ball in the hold turns black, the friends fire those and it only feeds it;
   * they give up. Old Brūss stays and fires beside us, and still it wins, slowly.
   * Then the light girl comes: every ball round the field turns into a nova.
   */
  const FINALE_ALLIES = [
    ...HERO_HELP,
    { name: "Rex", img: "assets/cast/rex-laugh.webp", ball: "tblast", shots: 1, say: "Arēnas čempions ir klāt! Ha-ha!" },
  ];
  // (the friends' balls run out: they go, one word each)
  const FINALE_DRY = [
    { name: "Pirāti", img: "assets/cast/bzz-cry.webp", say: "Bzz… tukšs! Pēdējā bumba..." },
    { name: "Kais", img: "assets/cast/kaija-tear.webp", img2: "assets/cast/stranger-scared.webp", say: "Viss ir beidzies. Pat lavas vīrs ir tukšs…" },
    { name: "Vanillo un Bullis", img: "assets/cast/parrot-fine.webp", img2: "assets/cast/guard-explain.webp", say: "Munīcija beigusies. Vairs nevarēsim jums palīdzēt. Gods kalpot." },
    { name: "Rex", img: "assets/cast/rex-angry.webp", say: "Nav vairs ar ko šaut. Gladiatori, turieties!!" },
    { name: "Bea", img: "assets/cast/bea-cry.webp", say: "Lādiņi beigušies… Piedodiet, draugi." },
  ];
  const OLD_BRUSS = { name: "Vecais Brūss", img: "assets/cast/oldbruss-threat.webp" };
  const FINALE_TOGETHER = { ...OLD_BRUSS, say: "Kopā līdz galam, draugs. Mēs cīnīsimies kopā līdz galam." };
  const FINALE_DARK = { name: "Vecais Brūss", img: "assets/cast/oldbruss-nervous.webp", say: "Tās ir beigas, draugs. Tumsa pārņem mūsu kuģus." };
  const FINALE_LIGHT = { name: "Gaismas meitene", img: "assets/cast/goddess-warm.webp", say: "Nekas, kas reiz mirdzējis, neizdziest līdz galam. Tas tikai gaida, kad kāds atcerēsies… Es atcerējos jūs." };
  // how long each part lasts (seconds of play)
  const FINALE_FIGHT_S = 70; // (a longer fight alone before everyone comes)
  const FINALE_ALLY_EVERY_S = 4;
  const FINALE_ALLIES_HOLD_S = 22;
  const FINALE_ALONE_S = 28;
  const FINALE_DARK_S = 12;
  let finalePhase = null;
  let finaleRegrows = 0;
  let finaleTimer = 0;
  let finaleT = 0; // seconds of play in the current part
  let finaleEyeT = 0;
  // in the light: how many of its eyes we put out (it is beaten only after FINALE_LIGHT_KILLS)
  const FINALE_LIGHT_KILLS = 4; // (the novas' part was too long)
  let finaleKills = 0;
  let finaleEyesSeen = 0;
  let alliesJoined = 0;
  let alliesTimer = 0;
  let alliesShooter = 0;
  function finaleStop() {
    finalePhase = null;
    clearTimeout(alliesTimer);
    clearTimeout(finaleTimer);
    finaleRegrows = 0;
    finaleT = 0;
    finaleEyeT = 0;
    document.querySelectorAll(".hero-help, .finale-row, .finale-beam").forEach((x) => x.remove());
    document.body.classList.remove("finale-shake", "finale-light", "finale-chaos", "finale-grey", "finale-dark", "finale-on");
  }
  const gooCount = () => state.cells.filter((c) => c && c.type === "goo").length;
  /** On our own (the first fight, and with old Brūss) it can have us: the putty over its mark and the room is lost. */
  function finaleLost() {
    if (!state.finale || state.status !== "playing" || !["fight", "alone"].includes(finalePhase)) return;
    const mark = finalePhase === "fight" ? state.goo.max : state.finaleCap || Math.round(state.size * state.size * 0.8);
    if (gooCount() < mark) return;
    state.status = "lost";
    state.endReason = "devoured";
    finaleStop();
  }
  // (lost with old Brūss: "again" starts there, where the two of us were left, not from the very beginning)
  let finaleSave = null;
  let finaleResumeNext = false;
  function finaleResume() {
    const saved = structuredClone(finaleSave);
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, saved);
    finalePhase = "alone";
    finaleT = 0;
    gooClockT = 0;
    document.body.classList.add("finale-on", "finale-grey");
    const brus = document.createElement("div");
    brus.className = "finale-row solo";
    brus.innerHTML = `<span class="ally"><img alt="" src="${OLD_BRUSS.img}" /></span>`;
    document.body.appendChild(brus);
    setTimeout(() => brus.isConnected && helpAboveBoard(brus), 300);
    view.callout(T`DIVATĀ!`, "combo", 0);
    finaleTimer = setTimeout(() => oldBrussShoots(brus.firstChild), 1500);
  }
  /** The last boss opens: two eyes in its putty, the clock and the points hidden (the fight is the clock). */
  function finaleBegin() {
    finalePhase = "fight";
    finaleT = 0;
    document.body.classList.add("finale-on");
    R.addGooEye(state, 2);
  }
  /** In a room: a friend's word sits right over the balls (not up at the top). */
  function helpAboveBoard(box) {
    const r = els.board.getBoundingClientRect();
    if (!els.mapScreen.hidden || !r.height) return;
    box.classList.add("over-board");
    box.style.bottom = `${Math.max(0, innerHeight - r.top + 2)}px`;
  }
  /** A friend's word (gone again after `ms`): over the balls in a room; at the bottom, the usual size, on the map; it fades away slowly. */
  async function finaleSay(who, ms = 2200) {
    const box = document.createElement("div");
    box.className = `hero-help${els.mapScreen.hidden ? "" : " low"}`;
    box.innerHTML = `<img alt="" src="${who.img}" />${who.img2 ? `<img class="second" alt="" src="${who.img2}" />` : ""}<div class="hero-say"><b></b><p></p></div>`;
    box.querySelector("b").textContent = T(who.name);
    box.querySelector("p").textContent = T(who.say);
    document.body.appendChild(box);
    helpAboveBoard(box);
    // (old Brūss big above the field speaking: his face there steps back while the box shows him)
    // (and in the fight, the row of faces over the balls steps back while someone speaks there: no doubles, no crowd)
    document.querySelectorAll(".finale-row").forEach((r) => r.classList.add("hushed"));
    await heroSleep(Math.round(ms * 1.3));
    box.classList.add("fade");
    setTimeout(() => box.remove(), 1800);
    document.querySelectorAll(".finale-row").forEach((r) => r.classList.remove("hushed"));
    await heroSleep(600);
  }
  /** A shot seen to come from a face at the top: it flashes, a line of fire runs down to the launcher. */
  function beamFrom(face, feedIndex) {
    const slot = view.feedSlots?.[feedIndex];
    if (!face || !slot || !face.isConnected) return;
    face.classList.remove("fire");
    void face.offsetWidth;
    face.classList.add("fire");
    const a = face.getBoundingClientRect();
    const b = slot.getBoundingClientRect();
    const x0 = a.left + a.width / 2;
    const y0 = a.top + a.height * 0.7;
    const x1 = b.left + b.width / 2;
    const y1 = b.top + b.height / 2;
    const beam = document.createElement("div");
    beam.className = "finale-beam";
    beam.style.left = `${x0}px`;
    beam.style.top = `${y0}px`;
    beam.style.width = `${Math.hypot(x1 - x0, y1 - y0)}px`;
    beam.style.transform = `rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)`;
    document.body.appendChild(beam);
    setTimeout(() => beam.remove(), 600);
  }
  /** One shot by someone else: a special (or a plain ball), where it cuts away the most of the putty. */
  async function finaleShot(ball = null, face = null, { now = false } = {}) {
    if (state.status !== "playing") return;
    if (!now) {
      await settle();
      if (state.status !== "playing") return;
    }
    const ours = { armed: state.armed, stock: state.stock };
    state.armed = null;
    const stock = { ...NO_STOCK, blast: 0, chain: 0, ...(ball ? { [ball]: 1 } : {}) };
    let best = null;
    for (let i = 0; i < state.feeds.length; i++) {
      state.stock = { ...stock };
      const t = trialShot(state, i, ball);
      if (!t) continue;
      const after = t.after.cells;
      // (the eyes count the most: a hurt eye is worth three cells of putty)
      const score = after.filter((c) => c && c.type === "goo").length + after.reduce((a, c) => a + (c && c.eye ? c.hp * 3 : 0), 0);
      if (!best || score < best.score) best = { i, score };
    }
    state.stock = { ...stock };
    // (`now`: the friends' volley – the ball is off at once (the field is changed before the next one aims), not waiting for any other ball to land)
    if (now) {
      let flight = null;
      if (best && (!ball || R.armBank(state, ball))) {
        if (ball) view.callout(`${STOCK_NAME[ball].toUpperCase()}!`, ball === "black" ? "lose" : "combo", 0);
        beamFrom(face, best.i);
        finaleBotFlying += 1;
        flight = handleFire(best.i, { bot: true });
      }
      state.armed = ours.armed;
      state.stock = ours.stock;
      afterArm();
      if (flight) await flight.finally(() => (finaleBotFlying = Math.max(0, finaleBotFlying - 1)));
      return;
    }
    if (best && (!ball || R.armBank(state, ball))) {
      if (ball) view.callout(`${STOCK_NAME[ball].toUpperCase()}!`, ball === "black" ? "lose" : "combo", 0);
      beamFrom(face, best.i);
      await handleFire(best.i, { bot: true });
      await settle();
    }
    state.armed = ours.armed;
    state.stock = ours.stock;
    afterArm();
  }
  let finaleBotFlying = 0;
  /** The last boss's field blocked (no shot left anywhere): the putty nearest the edges burns off until one goes. */
  function finaleUnblock() {
    if (!state.finale || state.status !== "playing" || R.hasValidShot(state)) return;
    // (on our own it is a real fight: a field shut tight is lost)
    if (["fight", "alone"].includes(finalePhase)) {
      state.goo.next = [];
      state.status = "lost";
      state.endReason = "devoured";
      finaleStop();
      return void endLevel();
    }
    const n = state.size;
    const edge = (i) => Math.min(i % n, n - 1 - (i % n), Math.floor(i / n), n - 1 - Math.floor(i / n));
    const cells = state.cells.map((c, i) => (c && c.type === "goo" && !c.eye ? i : -1)).filter((i) => i >= 0).sort((a, b) => edge(a) - edge(b));
    const vanished = [];
    for (const i of cells) {
      vanished.push({ index: i, cell: state.cells[i] });
      state.cells[i] = null;
      if (vanished.length >= 3 && R.hasValidShot(state)) break;
    }
    state.goo.next = [];
    view.playGoo({ bitten: [], vanished, regrown: [], spread: [] }).catch(() => {}).then(() => !inFlight && view.sync(state));
  }
  /** It grew back: a new eye with it (up to the part's count); the second time in the first fight, everyone comes. */
  function finaleRegrew() {
    if (!state.finale) return;
    finaleRegrows += 1;
    const want = finalePhase === "fight" ? 2 : finalePhase === "light" ? 4 : 3;
    if (R.eyeCount(state) < want) {
      R.addGooEye(state, 1);
      view.sync(state);
    }
    if (finalePhase === "fight") {
      view.callout(T`TAS ATAUG!`, "lose", 0);
      if (finaleRegrows >= 3) finaleAllies();
    }
  }
  /** The parts of the fight go by on the clock of play (and the light comes when it all but has us, alone). */
  function finaleWatch(dt = 0) {
    if (!state.finale || state.status !== "playing") return;
    if (!finalePhase) finaleBegin();
    finaleT += dt;
    finaleEyeT += dt;
    if (heroBusy) return;
    if (finalePhase === "fight" && finaleT >= FINALE_FIGHT_S) finaleAllies();
    else if (finalePhase === "alone" && (finaleT >= FINALE_ALONE_S || (finaleT >= 14 && gooCount() <= 4))) finaleReborn();
    else if (finalePhase === "dark" && (finaleT >= FINALE_DARK_S || gooCount() >= state.goo.max * 0.7)) finaleLight();
    // (in the light it lives: an eye put out while another still looks, and a new one opens at once)
    if (finalePhase === "light") {
      const eyes = R.eyeCount(state);
      if (eyes < finaleEyesSeen) finaleKills += finaleEyesSeen - eyes;
      // (a long, long fight in the light: at last it tires, whatever is left of its eyes)
      if (finaleT > 55) finaleKills = Math.max(finaleKills, FINALE_LIGHT_KILLS);
      finaleEyesSeen = eyes;
      if (finaleKills < FINALE_LIGHT_KILLS && eyes < Math.min(3, FINALE_LIGHT_KILLS - finaleKills) && (eyes > 0 || gooCount() > 0) && !inFlight) {
        R.addGooEye(state, 1);
        finaleEyesSeen = R.eyeCount(state);
        view.sync(state);
        view.callout(T`JAUNA ACS!`, "lose", 0);
      }
      // (enough eyes put out: it cannot grow back any more, finish it)
      if (finaleKills >= FINALE_LIGHT_KILLS && state.goo.regrow) {
        state.goo.regrow = 0;
        view.callout(T`TAS VĀJINĀS!`, "combo", 0);
      }
      return;
    }
    // (with the friends: it never stops changing, a new eye every few seconds)
    if (finalePhase === "allies" && finaleEyeT >= 6 && R.eyeCount(state) < 3) {
      finaleEyeT = 0;
      R.addGooEye(state, 1);
      view.sync(state);
      view.callout(T`JAUNA ACS!`, "lose", 0);
    }
  }
  /**
   * Everyone we met comes to fight it: one after another they fly in (a face
   * more in the row at the top, big, a word), and from then on fire their own
   * balls beside us, fast, while it grows back and back, three eyes now. A long
   * real fight, the whole screen in it; at last their balls run out.
   */
  async function finaleAllies() {
    if (heroBusy || finalePhase !== "fight") return;
    heroBusy = true;
    finalePhase = "allies";
    finaleT = 0;
    // (from here it cannot have us any more: it holds before the whole field is taken)
    state.finaleCap = state.goo.max;
    // (out of reach: even the whole field taken is not the end while they fight; alone again, finaleLost watches finaleCap)
    state.goo.max = state.size * state.size + 1;
    if (state.boss) state.boss.max = state.finaleCap;
    await settle();
    const row = document.createElement("div");
    row.className = "finale-row";
    document.body.appendChild(row);
    view.callout(T`PALĪGI NĀK!`, "combo", 0);
    sound.play("levelUp");
    document.body.classList.add("finale-chaos");
    // a third eye
    R.addGooEye(state, Math.max(0, 3 - R.eyeCount(state)));
    if (state.goo) {
      state.goo.every = 1;
      state.goo.takes = 10;
    }
    view.sync(state);
    await heroSleep(1200);
    heroBusy = false;
    gooClockT = 0;
    alliesJoined = 0;
    const join = () => {
      if (finalePhase !== "allies" || state.status !== "playing") return;
      const h = FINALE_ALLIES[alliesJoined];
      // (one place each; Kais with the lava man, Vanillo with Bullis: two faces in it)
      const ally = document.createElement("span");
      ally.className = `ally${h.img2 ? " pair" : ""}`;
      ally.innerHTML = `<img alt="" src="${h.img}" />${h.img2 ? `<img class="second" alt="" src="${h.img2}" />` : ""}`;
      row.appendChild(ally);
      helpAboveBoard(row);
      view.callout(`${T(h.name).toUpperCase()}!`, "combo", 0);
      sound.play("artifact");
      alliesJoined += 1;
      if (alliesJoined < FINALE_ALLIES.length) alliesTimer = setTimeout(join, FINALE_ALLY_EVERY_S * 1000);
      else alliesTimer = setTimeout(() => finaleDry(row), FINALE_ALLIES_HOLD_S * 1000);
    };
    join();
    allyShoots(row);
  }
  /** The friends who have come fire, one after another, fast, beside us. */
  async function allyShoots(row) {
    if (finalePhase !== "allies" || state.status !== "playing") return;
    const live = [...Array(alliesJoined).keys()].filter((k) => !alliesGone.has(k));
    // (all of them, hard: one after another, and every third time all at once – a volley; nobody waits for a ball to land)
    // (all the time, one after another, their plain balls; and when it has grown, a volley: all of them at once, each their special)
    const frac = gooCount() / (state.size * state.size);
    if (!heroBusy && live.length && finaleBotFlying < 6) {
      allyVolley += 1;
      const volley = frac > 0.3 && allyVolley % (frac > 0.5 ? 3 : 5) === 0;
      const count = volley ? Math.min(live.length, 4) : 1;
      for (let j = 0; j < count && state.status === "playing"; j++) {
        const k = live[alliesShooter++ % live.length];
        finaleShot(volley ? FINALE_ALLIES[k].ball : null, row.children[k], { now: true });
        if (j < count - 1) await heroSleep(110);
      }
    }
    finaleTimer = setTimeout(() => allyShoots(row), 480);
  }
  let allyVolley = 0;
  const alliesGone = new Set();
  /**
   * Their balls run out: one after another, every ten seconds, a friend says
   * a word and goes, slowly, with dignity; the others fight on meanwhile.
   * Old Brūss stays: together to the end.
   */
  async function finaleDry(row) {
    if (finalePhase !== "allies") return;
    alliesGone.clear();
    for (let q = 0; q < FINALE_DRY.length; q++) {
      if (state.status !== "playing" || finalePhase !== "allies") return;
      const who = FINALE_DRY[q];
      const k = FINALE_ALLIES.findIndex((x) => x.name === who.name);
      alliesGone.add(k);
      if (q === 0) view.callout(T`BUMBAS BEIGUŠĀS!`, "lose", 0);
      await finaleSay(who, 2600);
      row.children[k]?.classList.add("leaving");
      if (q < FINALE_DRY.length - 1) await heroSleep(7000 - 2900);
    }
    await heroSleep(2600);
    heroBusy = true;
    finalePhase = "dry";
    clearTimeout(finaleTimer);
    await settle();
    row.classList.add("out");
    await heroSleep(500);
    row.remove();
    document.body.classList.remove("finale-chaos");
    // old Brūss alone at the top, big
    const brus = document.createElement("div");
    brus.className = "finale-row solo";
    brus.innerHTML = `<span class="ally"><img alt="" src="${OLD_BRUSS.img}" /></span>`;
    document.body.appendChild(brus);
    helpAboveBoard(brus);
    await finaleSay(FINALE_TOGETHER, 3600);
    // the world goes grey, slowly
    document.body.classList.add("finale-grey");
    finalePhase = "alone";
    finaleT = 0;
    if (state.goo) {
      state.goo.every = 1;
      state.goo.takes = 2;
    }
    gooClockT = 0;
    heroBusy = false;
    // (the two of us start fair: whatever the friends left of it over a third of the field burns away first)
    {
      const n = state.size;
      const keep = Math.round(n * n * 0.3);
      const edge = (i) => Math.min(i % n, n - 1 - (i % n), Math.floor(i / n), n - 1 - Math.floor(i / n));
      const cells = state.cells.map((c, i) => (c && c.type === "goo" && !c.eye ? i : -1)).filter((i) => i >= 0).sort((a, b) => edge(a) - edge(b));
      const vanished = [];
      while (gooCount() > keep && cells.length) {
        const i = cells.shift();
        vanished.push({ index: i, cell: state.cells[i] });
        state.cells[i] = null;
      }
      if (vanished.length) {
        state.goo.next = [];
        view.playGoo({ bitten: [], vanished, regrown: [], spread: [] }).catch(() => {}).then(() => !inFlight && view.sync(state));
      }
    }
    try {
      finaleSave = structuredClone(state);
    } catch (err) {
      finaleSave = null;
    }
    if (state.status !== "playing") return void endLevel();
    finaleTimer = setTimeout(() => oldBrussShoots(brus.firstChild), 900);
  }
  /** Old Brūss fires beside us, every second or two, where it cuts the most: seen, a line of fire from him. */
  async function oldBrussShoots(face) {
    if (!["alone", "dark", "light"].includes(finalePhase) || state.status !== "playing") return;
    if (!heroBusy && !inFlight) {
      const ball = finalePhase === "light" ? "nova" : finalePhase === "dark" ? "black" : null;
      await finaleShot(ball, face);
      // (in the light, the last scraps of it burn away on their own: it never hides in a corner for ever)
      if (finalePhase === "light" && finaleKills >= FINALE_LIGHT_KILLS && state.status === "playing" && !inFlight && gooCount() <= 8) await finaleBurn(2);
    }
    finaleTimer = setTimeout(() => oldBrussShoots(face), finalePhase === "light" ? 1000 : 1900);
  }
  /**
   * Almost gone: it comes back, small, and every ball we have turns black.
   * Old Brūss says it: the end, the darkness took our ships. All goes grey.
   */
  async function finaleReborn() {
    if (heroBusy || finalePhase !== "alone") return;
    heroBusy = true;
    finalePhase = "dark";
    finaleT = 0;
    await settle();
    // what is left of it goes; it comes back small, one eye in it
    const vanished = state.cells.map((c, i) => (c && c.type === "goo" ? { index: i, cell: c } : null)).filter(Boolean);
    for (const v of vanished) state.cells[v.index] = null;
    if (vanished.length) await view.playGoo({ bitten: [], vanished, regrown: [], spread: [] }).catch(() => {});
    await heroSleep(1100);
    document.body.classList.add("finale-shake");
    sound.play("bossWall");
    const added = R.placeGooAt(state, "small").map((index) => ({ index, cell: state.cells[index] }));
    R.addGooEye(state, 1);
    await view.playGoo({ bitten: [], vanished: [], regrown: [], spread: [], added }).catch(() => {});
    view.sync(state);
    await heroSleep(800);
    document.body.classList.remove("finale-shake");
    // every ball of ours: black
    state.armed = null;
    const total = Object.values(state.stock).reduce((a, b) => a + (b || 0), 0);
    state.stock = { ...NO_STOCK, blast: 0, chain: 0, black: Math.max(3, total) };
    state.feedType = "black";
    for (const f of state.feeds) f.queue = f.queue.map((b) => ({ ...b, type: "black", id: state.nextId++ }));
    afterArm();
    view.sync(state);
    view.callout(T`VISAS BUMBAS KĻŪST MELNAS!`, "lose", 0);
    document.body.classList.add("finale-dark");
    await finaleSay(FINALE_DARK, 3400);
    if (state.goo) {
      state.goo.every = 1;
      state.goo.takes = 2;
    }
    gooClockT = 0;
    heroBusy = false;
    if (state.status !== "playing") endLevel();
  }
  /** When it seems all over: the light. Novas for us and for old Brūss; it fights on, wilder, changing. */
  async function finaleLight() {
    if (heroBusy || finalePhase !== "dark") return;
    heroBusy = true;
    finalePhase = "light";
    finaleT = 0;
    finaleEyeT = 0;
    await settle();
    document.body.classList.remove("finale-grey", "finale-dark");
    document.body.classList.add("finale-light");
    sound.play("levelUp");
    await finaleSay(FINALE_LIGHT, 5200);
    // every ball round the field, and every ball in the hold: a nova
    state.feedType = "nova";
    for (const f of state.feeds) f.queue = f.queue.map((b) => ({ ...b, type: "nova", id: state.nextId++ }));
    state.armed = null;
    state.stock = { ...NO_STOCK, blast: 0, chain: 0, nova: 4 };
    afterArm();
    // it grows back while it still has eyes to open: aggressive while small, slower once it fills the field
    finaleKills = 0;
    R.addGooEye(state, Math.max(0, 2 - R.eyeCount(state)));
    finaleEyesSeen = R.eyeCount(state);
    if (state.goo) {
      state.goo.regrow = 99;
      state.goo.every = 1;
      state.goo.takes = 2;
    }
    view.sync(state);
    sound.play("nova");
    view.callout(T`SPRIDZINI!`, "combo", 0);
    await heroSleep(800);
    document.body.classList.remove("finale-light");
    gooClockT = 0;
    heroBusy = false;
  }
  /** In the light: a few cells of it burn away (the eyes last); the last cell gone, it is beaten. */
  async function finaleBurn(k) {
    const cells = state.cells.map((c, i) => (c && c.type === "goo" ? i : -1)).filter((i) => i >= 0).sort((a, b) => Number(!!state.cells[a].eye) - Number(!!state.cells[b].eye));
    const eyeless = cells.filter((i) => !state.cells[i].eye);
    // (an eye goes whole, both halves)
    const pick = eyeless.length ? eyeless.slice(0, k) : cells.filter((i) => state.cells[i].pair === state.cells[cells[0]].pair);
    const vanished = pick.map((i) => ({ index: i, cell: state.cells[i] }));
    for (const v of vanished) state.cells[v.index] = null;
    if (!vanished.length) return;
    state.goo.next = [];
    sound.play("bossHit");
    await view.playGoo({ bitten: [], vanished, regrown: [], spread: [] }).catch(() => {});
    if (!inFlight) view.sync(state);
    if (!gooCount() && state.status === "playing") {
      if (state.boss) {
        state.boss.hp = 0;
        state.boss.defeated = true;
      }
      state.status = "won";
      endLevel();
    }
  }
  /**
   * Won: what is left of our balls goes up in a salute, two or three at a
   * time, from one side and the other, bursting high over the field.
   */
  /**
   * The last boss beaten: in the middle what is left of it – its eye, half gone,
   * in a cloud of blackness. Our spare novas fall in one by one: where each lands
   * the black splashes up and is blown away, the screen shakes, the cloud shrinks;
   * at the end the eye bursts and everything shakes for real.
   */
  let finaleEyeEl = null;
  let finaleEyeLeft = 1;
  function finaleEyeOpen() {
    const board = els.board.getBoundingClientRect();
    const eye = document.createElement("div");
    eye.className = "finale-bigeye";
    eye.innerHTML = `<i class="eye-cloud"></i><img alt="" src="assets/balls/rift-eye-3.webp" />`;
    eye.style.left = `${board.left + board.width / 2}px`;
    eye.style.top = `${board.top + board.height / 2}px`;
    document.body.appendChild(eye);
    finaleEyeEl = eye;
    finaleEyeLeft = 1;
    sound.play("bossWall");
  }
  function quakeBody(cls, ms) {
    document.body.classList.remove(cls);
    void document.body.offsetWidth;
    document.body.classList.add(cls);
    setTimeout(() => document.body.classList.remove(cls), ms);
  }
  /** One nova into the blackness (at `at`, a screen rect): a black splash there, blown away; the cloud shrinks. */
  function finaleEyeHit(at, k, total) {
    const eye = finaleEyeEl;
    if (!eye) return;
    const x = at.left + at.width / 2;
    const y = at.top + at.height / 2;
    const splash = document.createElement("i");
    splash.className = "eye-splash";
    splash.style.left = `${x}px`;
    splash.style.top = `${y}px`;
    document.body.appendChild(splash);
    setTimeout(() => splash.remove(), 900);
    // (a nova always leaves something: never all of it before the last)
    finaleEyeLeft = Math.max(0.15, 1 - k / Math.max(total, 4));
    eye.style.setProperty("--left", finaleEyeLeft.toFixed(2));
    eye.classList.remove("hurt");
    void eye.offsetWidth;
    eye.classList.add("hurt");
    sound.play("bossHit");
    quakeBody("finale-quake", 420);
  }
  async function finaleEyeFinish() {
    const eye = finaleEyeEl;
    if (!eye) return;
    // what the spare balls did not finish, novas from our launchers do (four hits at the least)
    const board = els.board.getBoundingClientRect();
    const ex = board.left + board.width / 2;
    const ey = board.top + board.height / 2;
    const needed = Math.max(0, Math.ceil(finaleEyeLeft / 0.25) - 1);
    const launchers = [...document.querySelectorAll(".feed-front, .feed .ball")].slice(0, 12);
    for (let k = 0; k < needed; k++) {
      const src = launchers[k % Math.max(1, launchers.length)]?.getBoundingClientRect();
      const fx = src ? src.left + src.width / 2 : k % 2 ? innerWidth - 20 : 20;
      const fy = src ? src.top + src.height / 2 : innerHeight * 0.8;
      const fw = document.createElement("div");
      fw.className = "firework into-eye c-sol";
      fw.style.left = `${fx}px`;
      fw.style.top = `${fy}px`;
      const tx = ex + (Math.random() - 0.5) * 60;
      const ty = ey + (Math.random() - 0.5) * 30;
      fw.style.setProperty("--dx", `${tx - fx}px`);
      fw.style.setProperty("--dy", `${ty - fy}px`);
      for (let q = 0; q < 16; q++) {
        const spark = document.createElement("i");
        spark.style.setProperty("--a", `${q * 22.5}deg`);
        fw.appendChild(spark);
      }
      document.body.appendChild(fw);
      setTimeout(() => fw.remove(), 2600);
      sound.play("nova");
      await heroSleep(850);
      finaleEyeHit({ left: tx - 10, top: ty - 10, width: 20, height: 20 }, k + 1, needed + 1);
      finaleEyeLeft = Math.max(0.1, finaleEyeLeft - 0.25);
      eye.style.setProperty("--left", finaleEyeLeft.toFixed(2));
      await heroSleep(300);
    }
    // the last one: it bursts, and everything shakes for real
    eye.classList.add("burst");
    sound.play("screenCrack");
    flashScreen(3);
    quakeBody("finale-quake-big", 1700);
    await heroSleep(1300);
    eye.remove();
    finaleEyeEl = null;
    await heroSleep(900);
  }
  async function finaleFireworks() {
    // our balls: the ones waiting in the launchers round the field (novas by now), and what is left on it
    const from = [];
    view.feedSlots?.forEach((slot, i) => {
      if (!slot || !state.feeds[i]) return;
      const r = slot.getBoundingClientRect();
      if (r.width) from.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, color: state.feeds[i].queue[0]?.color || null });
    });
    const board = els.board.getBoundingClientRect();
    const n = state.size;
    const cell = board.width / n;
    state.cells.forEach((c, i) => {
      if (c && !R.isBlocker(c)) from.push({ x: board.left + ((i % n) + 0.5) * cell, y: board.top + (Math.floor(i / n) + 0.5) * cell, color: c.color, i });
    });
    const left = from.filter((f) => f.x < innerWidth / 2).sort(() => Math.random() - 0.5);
    const right = from.filter((f) => f.x >= innerWidth / 2).sort(() => Math.random() - 0.5);
    const palette = ["ember", "azure", "sol", "nebula", "aurora"];
    document.body.classList.add("salute");
    // in the middle, over the field: its last eye, big and black; our novas fall into it from every side
    const eye = document.createElement("div");
    eye.className = "finale-bigeye";
    eye.innerHTML = `<img alt="" src="assets/balls/rift-eye-1.webp" />`;
    document.body.appendChild(eye);
    const ex = board.left + board.width / 2;
    const ey = board.top + board.height / 2;
    eye.style.left = `${ex}px`;
    eye.style.top = `${ey}px`;
    sound.play("bossWall");
    await heroSleep(700);
    const groups = Math.min(9, Math.ceil((left.length + right.length) / 2)) || 3;
    const quake = (cls, ms) => {
      document.body.classList.remove(cls);
      void document.body.offsetWidth;
      document.body.classList.add(cls);
      setTimeout(() => document.body.classList.remove(cls), ms);
    };
    for (let g = 0; g < groups; g++) {
      const side = g % 2 ? right : left;
      const group = side.splice(0, 2 + (g % 3 === 2 ? 1 : 0));
      if (!group.length) group.push({ x: g % 2 ? innerWidth - 20 : 20, y: innerHeight * 0.85, color: null });
      for (const f of group) {
        const fw = document.createElement("div");
        fw.className = `firework into-eye c-${f.color || palette[(g + group.indexOf(f)) % palette.length]}`;
        fw.style.left = `${f.x}px`;
        fw.style.top = `${f.y}px`;
        fw.style.setProperty("--dx", `${ex - f.x + (Math.random() - 0.5) * 30}px`);
        fw.style.setProperty("--dy", `${ey - f.y + (Math.random() - 0.5) * 20}px`);
        for (let k = 0; k < 16; k++) {
          const spark = document.createElement("i");
          spark.style.setProperty("--a", `${k * 22.5}deg`);
          fw.appendChild(spark);
        }
        document.body.appendChild(fw);
        setTimeout(() => fw.remove(), 2600);
        const el = f.i !== undefined ? view.balls?.get(state.cells[f.i]?.id) : null;
        if (el) el.style.visibility = "hidden";
      }
      sound.play("nova");
      await heroSleep(850);
      // the hit: the screen shakes; a third of the way it narrows, two thirds narrower still
      sound.play("bossHit");
      quake("finale-quake", 360);
      eye.classList.remove("hurt");
      void eye.offsetWidth;
      eye.classList.add("hurt");
      const stage = g + 1 >= groups ? 4 : (g + 1) / groups >= 2 / 3 ? 3 : (g + 1) / groups >= 1 / 3 ? 2 : 1;
      if (stage <= 3) eye.querySelector("img").src = `assets/balls/rift-eye-${stage}.webp`;
      if (stage === 4) break;
      await heroSleep(250);
    }
    // the last one: it bursts, and everything shakes for real
    eye.classList.add("burst");
    sound.play("screenCrack");
    flashScreen(3);
    quake("finale-quake-big", 1500);
    await heroSleep(1200);
    eye.remove();
    await heroSleep(1800);
    document.body.classList.remove("salute");
  }


  /** The diamond rooms: the putty grows by the clock too (not only with the moves), so waiting is no way out. */
  function gooClock(dt) {
    // (the last boss: no clock to lose to, the fight is the clock)
    if (state.finale) state.time = state.timeMax;
    if (state.finale && !heroBusy) finaleWatch(dt);
    if (heroBusy && !heroFight) return;
    // (the friend shooting: it grows wild meanwhile, but it cannot have us while they fight)
    if (heroFight && state.goo && gooCount() >= state.goo.max * 0.85) return;
    gooClockT += dt;
    let every = lastDef?.gooTickSec || 3;
    // the monster: the less of it is left, the faster it grows (and the more its eye is hurt, faster still)
    if ((state.monster || state.tentacle) && state.goo) {
      const left = state.cells.filter((c) => c && (c.type === "goo" || (c.type === "lit" && c.thaw > 0))).length;
      const frac = state.goo.peak ? Math.min(1, left / state.goo.peak) : 1;
      // (almost gone, it spreads in a rush: a fifth of its calm pace)
      every *= 0.2 + 0.8 * frac;
      const maxHp = lastDef?.boss?.hp;
      if (state.boss && state.boss.kind === "eye" && maxHp) every *= 0.45 + 0.55 * Math.max(0, state.boss.hp / maxHp);
    }
    // (the last sector's tentacle gone wild: no one could keep up; after the hero's help, calmer)
    if (state.rampage) every = 0.32;
    else if (heroFight) every = 0.25;
    else if (state.heroCame) every *= 1.15;
    // (the last boss: faster with every part; with the friends all of it is wild)
    if (state.finale) every = { fight: 0.85, allies: 0.2, alone: 0.45, dark: 0.6 }[finalePhase] || every;
    if (state.finale && finalePhase === "light") every = 0.45 + 1.4 * (gooCount() / (state.size * state.size));
    // (after the first fight it cannot have us: it holds at the edge)
    // (with the friends it may come right up close – nearly the whole field – before it holds)
    // (alone, though – at the first and with old Brūss – it can have us: there it does not hold)
    if (state.finale && !["fight", "alone"].includes(finalePhase) && gooCount() >= (finalePhase === "allies" ? state.size * state.size * 0.8 : (state.finaleCap || state.goo.max) * 0.85)) return;
    if (gooClockT < every) return;
    gooClockT = 0;
    const ev = R.gooTick(state);
    if (!ev) return;
    if (ev.regrewAll) {
      sound.play("bossWall");
      if (!state.finale) view.callout(T`TAUSTEKLIS ATAUG!`, "lose", 0);
      heroRampage();
      finaleRegrew();
    }
    if (ev.spread.length) sound.play("bossGrow");
    // (not if a ball took off meanwhile: a full sync would snap away what it is about to break)
    view.playGoo(ev).catch(() => {}).then(() => !inFlight && view.sync(state));
    finaleLost();
    if (state.status !== "playing") endLevel();
    else {
      heroWatch();
      finaleUnblock();
    }
  }
  function masonTick(dt) {
    const ev = R.bossTick(state, dt);
    const shown = state.boss.countdown + state.boss.crews.reduce((n, c) => n * 10 + (c.countdown || 0), 0);
    if (!ev && shown === masonShown) return;
    masonShown = shown;
    if (!ev) return view.showBossTarget(state);
    view.sync(state);
    sound.play("bossWall");
    // four of his stones in a square: another mason gets out and builds too
    if (ev.newCrews) {
      view.callout(T`VĒL VIENS MŪRNIEKS!`, "lose", 200);
    }
    if (state.status !== "playing") endLevel();
  }

  /**
   * The time bar. (The phone's battery: it is written only when it would look
   * different, in steps of a quarter percent, not 60 times a second.)
   */
  const timebarShown = { w: -1, text: "", over: null, low: null, lamp: null };
  function updateTimebar() {
    if (state.mode !== "timed") return;
    const ratio = state.time / state.timeMax;
    const w = Math.round(Math.min(1, ratio) * 400) / 4;
    if (w !== timebarShown.w) {
      timebarShown.w = w;
      els.timeFill.style.transform = `scaleX(${(w / 100).toFixed(4)})`;
      // (the wide screen's tube stands upright: it reads the same share as a variable)
      els.timeFill.style.setProperty("--t", (w / 100).toFixed(4));
      // (and the console's clock hand turns by it: the whole round is the level's time)
      document.body.style.setProperty("--t", (w / 100).toFixed(4));
      els.timebar.style.setProperty("--ratio", ratio.toFixed(2));
    }
    const text = String(Math.ceil(state.time));
    if (text !== timebarShown.text) els.timeText.textContent = timebarShown.text = text;
    const over = ratio > 1;
    if (over !== timebarShown.over) els.timebar.classList.toggle("over", (timebarShown.over = over));
    // the console's red lamp: a dim blink from half a minute left, brighter as the end nears, wild at the last seconds
    const lamp = state.status !== "playing" ? 0 : state.time <= 5 ? 3 : state.time <= 15 ? 2 : state.time <= 30 ? 1 : 0;
    if (lamp !== timebarShown.lamp) els.timebar.dataset.lamp = timebarShown.lamp = lamp;
    const low = state.status === "playing" && state.time <= LOW_TIME;
    if (low !== timebarShown.low) els.timebar.classList.toggle("low", (timebarShown.low = low));
  }

  function timeGainPopup(seconds) {
    if (seconds < 0.05) return;
    const tag = document.createElement("span");
    tag.className = "time-gain";
    tag.textContent = `+${seconds.toFixed(1)}s`;
    els.timebar.appendChild(tag);
    els.timebar.classList.remove("gain");
    void els.timebar.offsetWidth;
    els.timebar.classList.add("gain");
    setTimeout(() => tag.remove(), 1000);
  }

  // ---------- aiming & firing ----------

  function handleAim(feedIndex, source, { quiet = false } = {}) {
    if (!quiet) idleReset();
    if (state.status !== "playing" || feedIndex === null) {
      view.clearPreview();
      return;
    }
    // (keyAim is the keyboard's aim only: a finger's tap must not leave the preview standing after the shot)
    const plan = R.planShot(state, feedIndex);
    const assist = assistLevel();
    view.showPreview(state, plan, assist);
    // right after a shot the result message stays; the preview speaks on the next aim
    if (quiet) return;
    if (assist === "full") setMessage(describePlan(plan), plan.ok ? "info" : "bad");
    else if (!plan.ok) setMessage(T`Šī ieeja ir aizsprostota.`, "bad");
    if (plan.ok && plan.mine) setMessage(T`Mīna! Bumba tur apstāsies un uzsprāgs: −${R.TIME.mine} s.`, "bad");
  }

  /**
   * How much the aim preview shows. "auto": full while learning (timed levels
   * 1–3) and in puzzles, where there is time to think; light later on.
   */
  function assistLevel() {
    if (progress.assist !== "auto") return progress.assist;
    if (mode === "puzzle") return "full";
    return mode === "timed" && levelNo <= 3 && !trapId ? "full" : "light";
  }

  const ASSIST_NOTE = {
    auto: T`Pilns pirmajos 3 līmeņos un puzlēs, pēc tam viegls.`,
    full: T`Vienmēr rāda trajektoriju, nolaišanās vietu un to, kas uzsprāgs.`,
    light: T`Rāda tikai izvēlēto palaidēju un bumbas, kas uzsprāgs.`,
    off: T`Rāda tikai izvēlēto palaidēju.`,
  };

  function renderAssistPicker() {
    for (const btn of els.assistPicker.children) {
      const on = btn.dataset.assist === progress.assist;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-checked", String(on));
    }
    els.assistNote.textContent = ASSIST_NOTE[progress.assist];
  }

  function describePlan(plan) {
    if (!plan.ok) return plan.reason === "closed" ? T`Šis palaidējs šajā līmenī ir slēgts.` : T`Šī ieeja ir aizsprostota: bumba nevar ieiet.`;
    const { clear, groups } = plan.outcome;
    if (plan.ball.type === "nova") {
      return clear.length > 1 ? T`Nova uzsprāgs un iznīcinās ${clear.length - 1}.` : T`Nova uzsprāgs, bet tuvumā nav zvaigžņu.`;
    }
    const impact = plan.impact || { holes: [], stones: [], hits: 0 };
    const bites = impact.holes.length + impact.hits;
    const bossText = bites ? T` Bosam −${bites}.` : impact.stones.length ? T` Akmens saplīsīs.` : "";
    if (clear.length) {
      const biggest = groups.reduce((m, g) => Math.max(m, g.cells.length), 0);
      const reward = R.rewardFor(biggest);
      let text = T`Iznīcinās ${clear.length}`;
      if (plan.ball.type === R.RAINBOW) {
        const both = groups.reduce((m, g) => Math.max(m, g.colors || 1), 1);
        text = both > 1 ? T`Varavīksne savienos ${both} krāsas un iznīcinās ${clear.length}` : T`Varavīksne savienosies un iznīcinās ${clear.length}`;
      }
      if (mode === "timed") text += ` (+${R.timeGainFor(plan.outcome, state.combo + 1).toFixed(1)}s)`;
      if (reward) text += T`, palaidējā ielādēsies ${SPECIAL_NAME[reward]}`;
      return `${text}.${bossText}`;
    }
    if (plan.ball.type === R.RAINBOW) return T`Varavīksne apstāsies šeit un gaidīs savu grupu.`;
    return T`Zvaigzne apstāsies iezīmētajā vietā.`;
  }

  /**
   * A puzzle's last shot taken back: the ball rolls back the way it came,
   * into its launcher, and the field is as it was before it was fired.
   */
  let undoStack = [];
  let undoing = false;
  function updateUndo() {
    const btn = $("undoBtn");
    btn.hidden = mode !== "puzzle" || Boolean(arena);
    btn.disabled = !undoStack.length || undoing;
    $("undoLabel").textContent = T`Atpakaļ`;
  }
  async function undoShot() {
    if (mode !== "puzzle" || undoing || inFlight || !undoStack.length) return;
    if (state.status !== "playing" && state.status !== "lost") return;
    const last = undoStack.pop();
    undoing = true;
    updateUndo();
    sound.play("shot");
    // the ball, back along its path (from where it ended to the launcher)
    try {
      const slot = view.feedSlots?.[last.feed]?.getBoundingClientRect();
      const pts = last.path
        .slice()
        .reverse()
        .map((i) => view.cellRect(i))
        .filter(Boolean)
        .map((r) => [r.left + r.width / 2, r.top + r.height / 2]);
      if (slot) pts.push([slot.left + slot.width / 2, slot.top + slot.height / 2]);
      const size = view.cellRect(last.path[0])?.width || 40;
      if (pts.length > 1) {
        const orb = document.createElement("i");
        orb.className = `undo-orb ${last.type === R.RAINBOW ? "rainbow" : ""}`;
        orb.style.setProperty("--c", FX_COLOR[last.color] || "#fff");
        orb.style.width = orb.style.height = `${size * 0.82}px`;
        document.body.appendChild(orb);
        const frames = pts.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }));
        await orb.animate(frames, { duration: Math.min(900, 120 + pts.length * 55), easing: "ease-in-out", fill: "forwards" }).finished.catch(() => null);
        orb.remove();
      }
    } catch (err) {
      console.error(err);
    }
    // the field as it was
    state = last.state;
    els.resultSheet.hidden = true;
    els.board.classList.remove("ended");
    view.reset();
    view.sync(state, { instant: true });
    els.board.classList.add("undo-flash");
    setTimeout(() => els.board.classList.remove("undo-flash"), 450);
    shownScore = state.score;
    els.score.textContent = String(shownScore);
    updateHud();
    undoing = false;
    updateUndo();
  }

  async function handleFire(feedIndex, { bot = false } = {}) {
    if (state.status !== "playing" || !els.roomIntro.hidden) return;
    // the arena: only whoever's turn it is fires
    if (arena && arena.chaos) {
      // (the chaos: anyone fires at any time, while balls fly)
      if (arena.over || arena.busy) return;
    } else if (arena && (arena.over || arena.busy || (arena.turn === "bot") !== bot || inFlight)) return;
    if (specialCoach) {
      if (specialCoach.stage !== "feed" || feedIndex !== specialCoach.feed) {
        sound.play("refuse");
        if (specialCoach.stage === "chip") bump(holdChip(specialCoach.type));
        return;
      }
      endCoach();
    }
    // one more ball may follow the one in the air, not a whole volley
    // (the last boss: the friends' balls do not count against ours, and theirs fly all at once)
    const friends = state.finale && bot;
    const mine = state.finale ? Math.max(0, inFlight - finaleBotFlying) : inFlight;
    if (!friends && (mine >= MAX_IN_FLIGHT || (mine && performance.now() < nextShotAt))) return;
    idleReset();
    // a fire ball in hand: first the field catches fire, then it flies
    // (one tap at a time while it burns: a second tap meanwhile used to take the ball and leave the first with none)
    if (igniting) return;
    if (state.armed && state.armed.type === "fire" && !state.armed.lit && R.canFire(state, feedIndex)) {
      igniting = true;
      try {
        await igniteField();
      } finally {
        igniting = false;
      }
      if (state.status !== "playing" || !state.armed) return;
      state.armed.lit = true;
    }
    const plan = R.planShot(state, feedIndex);
    if (!plan.ok) {
      sound.play("refuse");
      view.refuse(feedIndex);
      setMessage(plan.reason === "closed" ? T`Šis palaidējs šajā līmenī ir slēgts.` : T`Šī ieeja ir aizsprostota: bumba nevar ieiet.`, "bad");
      return;
    }

    // (a puzzle: the field as it was, so the shot can be taken back)
    if (mode === "puzzle" && !arena) {
      try {
        undoStack.push({ state: structuredClone(state), feed: feedIndex, path: plan.path.slice(), color: plan.ball.color, type: plan.ball.type });
        if (undoStack.length > 40) undoStack.shift();
      } catch (err) {
        undoStack = [];
      }
    }
    inFlight += 1;
    if (!friends) nextShotAt = performance.now() + view.travelTime(plan.path.length) / 2;
    const gen = shotGen;
    const scoreBefore = state.score;
    // the field's things (stones, keys, prizes, locks…) a shot takes away: seen until its blast is over, not gone at the tap
    const thingsBefore = new Map();
    // (the black putty too: it fades away in its own little burst, after the blast that killed it)
    state.cells.forEach((c) => c && c.type !== "normal" && thingsBefore.set(c.id, true));
    const result = R.fire(state, feedIndex);
    const thingsGone = [...thingsBefore.keys()].filter((id) => !state.cells.some((c) => c && c.id === id));
    view.lock(thingsGone, 1);
    // (what this shot scored, before another ball lands meanwhile)
    const shotGain = state.score - scoreBefore;
    sound.play(result.plan && (result.plan.laser || result.plan.tblast) ? "laser" : "shot");
    if (result.plan && result.plan.wide) sound.play("nova");
    // felt: the ball rolls cell by cell and lands with its colour's own touch
    if (result.plan && result.plan.ok)
      feel.play("roll", {
        cells: result.plan.path.length,
        ms: view.travelTime(result.plan.path.length),
        color: result.plan.ball.color,
        type: result.plan.laser ? "laser" : result.plan.ball.type,
        chain: result.plan.chain ? result.plan.chain.length : 0,
        cleared: result.cleared.length > 0,
      });
    // a new wave (of cores, locks, ore) shows only once this ball has done its work,
    // not while another shot's animation syncs the board
    const waiting = [
      ...(result.wave ? result.wave.cells.map((c) => c.ball.id) : []),
      ...(result.lockWave ? result.lockWave.cells.map((i) => state.cells[i] && state.cells[i].id).filter(Boolean) : []),
      ...(result.ore?.fresh ? result.ore.fresh.map((c) => c.ball && c.ball.id).filter(Boolean) : []),
    ];
    view.lock(waiting, 1);
    checkCapsule();
    // the launcher is loaded again at once: it may fire while this ball flies
    if (state.status === "playing") view.syncFeed(state, feedIndex);
    if (result.fromBank) {
      els.board.classList.remove("armed");
      els.board.dataset.armed = "";
      syncBank();
      updateBank();
    }
    if (result.timeGained) {
      updateTimebar();
      timeGainPopup(result.timeGained);
    }
    try {
      await view.playShot(state, result, (color) => FX_COLOR[color]);
      if (result.boss.holes.length || result.boss.hits || result.boss.stones.length) sound.play("bossHit");
      if (result.boss.action || result.boss.walls?.length) sound.play(result.boss.action?.action === "grow" ? "bossGrow" : "bossWall");
      await view.playBoss(result.boss, "#ff2ed6");
      if (result.goo) {
        const g = result.goo;
        if (g.bitten.length || g.vanished.length) sound.play("bossHit");
        else if (g.spread.length) sound.play("bossGrow");
        await view.playGoo(g);
        if (g.regrewAll) {
          sound.play("bossWall");
          if (!state.finale) view.callout(T`TAUSTEKLIS ATAUG!`, "lose", 0);
          heroRampage();
          finaleRegrew();
        }
        // the merchant's next black ball lands
        if (g.blackShot && state.blackShots) {
          sound.play("bossWall");
          view.playGoo({ bitten: [], vanished: [], regrown: [], spread: g.added.map((x) => ({ ...x, from: null })) });
          view.callout(state.blackShots.left ? T`MELNĀ BUMBA! VĒL ${state.blackShots.left}` : T`PĒDĒJĀ MELNĀ BUMBA!`, "lose", 0);
        }
      }
    } catch (err) {
      // an animation must never freeze the game: show the true state and go on
      console.error(err);
    }
    view.lock(waiting, -1);
    view.lock(thingsGone, -1);
    if (gen !== shotGen) return; // the level was left while this ball flew
    inFlight -= 1;
    showFeedback(result);
    showHazards(result);
    if (mode === "puzzle") updateUndo();
    merchantBark();
    updateMult(result);
    view.sync(state);
    finaleUnblock();
    if (state.dark) view.setLit(state, litLevels());
    if (result.finished?.length) {
      view.callout(T`${result.finished.map((c) => CORE_NAME[c] || c.toUpperCase()).join(" UN ")} IZNĪCINĀTI!`, "combo");
    }
    // (sector 7 on) the cores are all gone but the putty is not: the room is not done yet
    if (state.gooMustDie && state.status === "playing" && state.wave >= state.waves && (state.boss ? state.boss.defeated : R.coreCount(state) === 0)) {
      const left = state.cells.filter((c) => c && c.type === "goo").length;
      if (left && !state.gooTold) {
        state.gooTold = true;
        view.callout(T`VĒL MELNĀ ĶITE!`, "lose", 200);
        // (the putty left blinks: this is what still has to go)
        els.board.classList.remove("goo-blink");
        void els.board.offsetWidth;
        els.board.classList.add("goo-blink");
        setTimeout(() => els.board.classList.remove("goo-blink"), 2200);
        setMessage(T`Kodolu vairs nav. Iznīcini visu melno ķiti, tad istaba ir izieta.`, "bad");
      }
    }
    if (result.wave) {
      view.warpIn(result.wave.cells, (color) => FX_COLOR[color]);
      // the crack: new putty oozes in with the cores
      if (result.wave.goo?.length) view.playGoo({ bitten: [], vanished: [], regrown: [], spread: result.wave.goo.map((x) => ({ ...x, from: null })) });
      sound.play("wave");
      if (ambushId && result.wave.number > 3) {
        view.callout(T`PASTIPRINĀJUMS!`, "lose", 300);
      }
      // nobody has ever got this far: Kais panics
      if (ambushId && result.wave.number === 10) playScene("kaijaShock", { once: true });
      view.callout(T`VILNIS ${result.wave.number}/${result.wave.of}`, "level");
      if (result.wave.number === 2) waveTalk();
      buildCoreDots();
      if (result.wave.moves) movesGain(result.wave.moves);
      else if (state.mode === "timed") setMessage(T`${result.wave.number}. vilnis: ${result.wave.cells.length} jauni kodoli (+${Math.round(R.TIME.wave + result.wave.cells.length * R.TIME.waveCore)} s).`, "good");
    }
    if (greedOn()) {
      showGreed();
      greedNear();
    }
    if (result.ore && result.ore.broken.length) {
      view.coreBurst(result.ore.broken, Math.min(4, result.ore.broken.length + 1));
      sound.play("coin");
    }
    if (result.locksBroken?.length) {
      view.coreBurst(result.locksBroken, 4);
      sound.play("defuse");
      const left = state.cells.filter((c) => c && c.type === "lock").length;
      if (result.lockWave) {
        // the next wave of locks clamps on
        view.callout(T`VILNIS ${result.lockWave.number}/${state.lockWaves}`, "gold");
        if (result.lockWave.moves) movesGain(result.lockWave.moves);
        view.warpIn(result.lockWave.cells.map((index) => ({ index, ball: state.cells[index] })), () => "#ffd23f");
        sound.play("wave");
      } else {
        view.callout(left ? T`SLĒDZENE! ${state.locks - left}/${state.locks}` : T`VISAS SLĒDZENES!`, "gold");
        if (!left) sound.play("chest");
      }
    }
    if (result.ore?.fresh?.length) view.warpIn(result.ore.fresh, () => "#ffd23f");
    if (result.plan.swallow !== null && result.plan.swallow !== undefined) {
      // a black anomaly swallowed the ball
      view.blastAt(result.plan.swallow, "#7a2cff", 1);
      sound.play("bossWall");
      setMessage(T`Anomālija aprija bumbu! Tikai sprādziens blakus tai to vājina.`, "bad");
    }
    if (state.dark) lightUp(result);
    if (result.boss?.chipped?.length && (wreckId !== null || anomalyId !== null)) {
      view.coreBurst(result.boss.chipped.map((c) => c.index), 2);
      sound.play("bossHit");
    }
    if (wreckId !== null && result.boss?.stones?.some((st) => st.cell.type === "relic")) {
      const left = state.cells.filter((c) => c && c.type === "relic").length;
      view.callout(left ? T`AKMENS SALŪZA! ${state.relics - left}/${state.relics}` : T`VISI AKMEŅI!`, "gold");
    }
    if (result.boss?.newCrews) {
      // the tower weakens: another crew of masons starts building
      view.callout(T`VĒL VIENS MŪRNIEKS!`, "lose");
      sound.play("bossWall");
    }
    if (result.runner) {
      const r = result.runner;
      if (r.caught !== undefined) {
        view.coreBurst([r.caught], 4);
        sound.play("defuse");
        view.callout(r.left ? T`TRĀPĪJUMS! VĒL ${r.left}` : T`NOĶERTS!`, "gold");
        if (r.to !== null) view.warpIn([{ index: r.to, ball: state.cells[r.to] }], (color) => FX_COLOR[color]);
      } else if (r.to !== null && r.to !== r.from) {
        view.hop(r.from, r.to, state.cells[r.to]);
        sound.play("wave");
        setMessage(T`Viņš pārlēca citur, citā krāsā!`, "bad");
      }
    }
    if (result.debris?.length) {
      view.warpIn(result.debris, () => "#8d97ad");
      sound.play("bossWall");
      if (!result.cleared.length) setMessage(T`Pirāti met laukumā atkritumus!`, "bad");
    }
    if (result.ripened?.length) {
      view.ripenIn(result.ripened);
      sound.play("ripen");
      buildCoreDots();
      const n = result.ripened.length;
      view.callout(n > 1 ? `+${n} KODOLI` : "+1 KODOLS", "lose", 120);
      setMessage(n > 1 ? T`${n} atlūzas pārvērtās par kodoliem!` : T`Atlūza pārvērtās par kodolu!`, "bad");
      feel.play("ripen");
    }
    for (const f of result.forged) view.charge(f.ball.id, f.feedIndex, state.feeds[f.feedIndex]);
    if (result.stored?.length) {
      // room in the hold: the won special flies into the ship
      result.stored.forEach((sp, k) =>
        view.fly("special", sp.index, holdChip(sp.type), 250 + k * 160, () => {
          sound.play("armed");
          updateBank();
          bump(holdChip(sp.type));
        }),
      );
      syncBank();
      const kinds = new Set(result.stored.map((x) => x.type));
      const n = result.stored.length;
      const what = n === 1 ? `${STOCK_NAME[result.stored[0].type]} aizlidoja` : kinds.size === 1 ? `${n} ${STOCK_PLURAL[result.stored[0].type]} aizlidoja` : T`Speciālās bumbas aizlidoja`;
      setMessage(T`${what} uz kuģa krātuvi.`, "good");
      // the first of each kind: the finger shows how to use it (the clock waits)
      // (only on the very first level: later the forced finger would just send the shot
      // where nothing is; the message under the field says what the ball does)
      const fresh = result.stored.map((x) => x.type).find((t) => !progress.seen[`coach:${t}`]);
      const firstLevel = Object.keys(progress.done).length <= 1;
      if (fresh && firstLevel) setTimeout(() => state.status === "playing" && !specialCoach && coachChip(fresh), 900);
    }
    if (result.forged.length) sound.play("forge");
    if (tutorial.active) {
      tutorial.shots += 1;
      if (tutorial.shots >= TUTORIAL_SHOTS || state.status !== "playing") endTutorial();
      else pointNext();
    } else if (state.status === "playing") {
      view.showHand(null);
      firstTimeHints(result);
    }
    if (result.forged.some((f) => f.streak)) view.callout(T`SĒRIJAS VARAVĪKSNE`, "rainbow", 320);
    if ((result.coins || result.gems) && !arena) flyLoot(result);
    updateHud();
    if (arena) {
      // the arena ends only when its five rounds are played (arenaEndTurn): nothing on the field ends it
      if (state.status !== "playing" && !arena.over) {
        console.warn("arena: the field tried to end the match", state.status, state.endReason);
        state.status = "playing";
        state.endReason = null;
      }
      arenaAfterShot(result, arena.chaos ? shotGain : state.score - scoreBefore, bot ? 1 : 0);
      return;
    }

    if (state.status !== "playing") {
      // the level ends once the last ball in the air has landed
      if (!inFlight) endLevel();
      return;
    }
    // keep the preview live for whatever is aimed now (mouse hover / keyboard)
    const aimed = view.aimed ?? keyAim;
    if (aimed !== null && (view.aimed !== null || document.activeElement === els.board)) handleAim(aimed, null, { quiet: true });
  }

  /** An animation that never ends must not hold the game: whatever it is, go on after `ms`. */
  const atMost = (promise, ms) => Promise.race([Promise.resolve(promise).catch((err) => console.error(err)), wait(ms)]);
  // the level whose end is being played (the watchdog in frame() starts it itself if nothing else did)
  let endingState = null;
  let endStuck = 0;
  async function endLevel() {
    mark(`end ${state.status}`);
    // (the arena is ended by its rounds alone)
    if (arena) return;
    endingState = state;
    endStuck = 0;
    try {
      await endLevelSteps();
    } catch (err) {
      // whatever broke on the way out, the result must still come up (never a dead screen)
      console.error(err);
      try {
        showResult();
      } catch (err2) {
        console.error(err2);
        openMap();
      }
    }
  }
  async function endLevelSteps() {
    // the king's base: no tally, night falls
    if (mode === "timed" && L.parseStop(stopId)?.kind === "kingBase" && !progress.done[stopId]) return void kingNight();
    // sector 6's captains: two waves of the usual fight, then the third is a duel, face to face, like the arena
    if (state.status === "won" && pirateId !== null && isDuel(pirateId)) return void toDuel(pirateId);
    if (state.status === "won") {
      if (state.perfect && !state.boss) {
        // the whole field is empty: a light sweeps it, then the prize
        await atMost(view.sweep(), 4000);
        view.callout(T`TĪRS LAUKUMS!`, "tier-3");
        joke(3);
        flashScreen(2);
      } else {
        view.callout(chestId !== null ? (L.parseStop(chestId).of === "heist" ? T`UZLAUZTS!` : T`LĀDE ATVĒRTA!`) : wreckId !== null ? T`VRAKS ATKLĀTS!` : anomalyId !== null ? T`ANOMĀLIJA IZZUDA!` : catchId !== null ? T`NOĶERTS!` : trapId !== null ? T`SLAZDS UZLAUZTS!` : state.boss ? (state.boss.kind === "goo" ? T`MELNAIS TUKŠUMS UZVARĒTS!` : T`BOSS UZVARĒTS!`) : mode === "timed" ? T`LĪMENIS IZIETS!` : T`UZVARA!`, "win");
      }
      if (state.boss) flashScreen();
      // (a boss beaten: Brūss eats well tonight)
      if (state.boss && mode === "timed") treatBruss();
      sound.play("win");
      view.celebrate(CELEBRATE);
      space.flare(1.2);
      // (the last boss: what is left of our balls goes up in a salute)
      if (state.finale) {
        finaleStop();
        finaleEyeOpen();
      }
      await atMost(spareSpecials(), 15000);
      // (its last blackness: whatever the spare balls left of it, novas from our launchers finish it)
      if (state.finale) await atMost(finaleEyeFinish(), 16000);
      await atMost(leftoverBonus(), 15000);
      const relics = chestId !== null ? chestArtifacts(chestId) : [];
      for (const [relic, lv] of relics) await artifactReveal(relic, lv);
      // a chest with no artifact in it: its gold rises instead
      if (chestId !== null && !relics.length && chestReward(chestId).coins) await lootReveal(chestReward(chestId).coins);
      // a hidden room with an artifact in it: it rises out of the last stone
      const hidden = wreckId !== null ? L.wreckFor(L.wreckTrap(wreckId)) : null;
      if (hidden && hidden.artifact && !progress.artifacts[hidden.artifact]) await artifactReveal(hidden.artifact);
      // a black diamond rises out of the anomaly
      if (anomalyId !== null && L.anomalyFor(L.parseStop(anomalyId).sector).find.diamond) await artifactReveal("blackDiamond", (progress.diamonds.found || 0) + 1);
      // a pirate base fell: its black skull rises like an artifact
      if (pirateId !== null && baseFalls(pirateId)) await artifactReveal("blackSkull");
      // a skull room won: the altar rises in the middle, our black skull is set on it, the room burns
      if (mode === "timed" && L.parseStop(stopId || "")?.kind === "skullRoom") await atMost(skullAltar(), 6000);
      await wait(1100);
    } else {
      // out of time or moves: a few more, for diamonds
      const more = continuable() ? await offerContinue() : false;
      if (more) {
        if (more !== "ad") progress.gems -= CONTINUE.gems;
        saveProgress();
        updateWallet();
        state.status = "playing";
        state.endReason = null;
        endingState = null;
        if (state.mode === "puzzle") state.shotsLeft += CONTINUE.moves;
        else state.time = more === "ad" ? state.timeMax : CONTINUE.seconds;
        sound.play("forge");
        updateHud();
        updateTimebar();
        return;
      }
      els.board.classList.add("ended");
      sound.play(mineRun ? "win" : "lose");
      if (state.endReason === "time") view.callout(mineRun ? T`MAIŅA BEIGUSIES!` : T`LAIKS!`, mineRun ? "win" : "lose");
      if (state.endReason === "dug") view.callout(T`VISS IZRAKTS!`, "win");
      // now and then a shift turns up something extra: a heap, a bag or a chest of coins
      if (mineRun) {
        state.mineFind = mineFind(mineRun.sector);
        if (state.mineFind) {
          await wait(500);
          await lootReveal(state.mineFind);
        }
      }
      if (state.endReason === "shots" && (chestId !== null || catchId !== null)) view.callout(T`GĀJIENI BEIGUŠIES!`, "lose");
      if (state.endReason === "devoured") view.callout(T`APRIJA!`, "lose");
      if (ambushId) view.callout(T`APLAUPĪTS!`, "lose", 500);
      await wait(900);
      if (ambushId) {
        await playScene("kaijaRobbery", { once: true });
        progress.kaiAwayDue = true;
      }
      // robbed (Kais, or pirates on the road): the coins and the hold are seen leaving
      // (not the armada: it takes the diamonds, never a coin; nor a duel, which costs nothing)
      const own = pirateId !== null && L.parseStop(pirateId).pirate ? L.pirateCfg(L.parseStop(pirateId).pirate) : null;
      const pirateRobbery = pirateId !== null && L.parseStop(pirateId).kind === "pirate" && !(own && (own.kind === "raid" || own.kind === "duel"));
      if (ambushId || pirateRobbery) {
        const purse = progress.coins + (ambushId ? state.coins : 0);
        const held = ambushId ? stockTotal(state.stock) + (state.armed ? 1 : 0) : 0;
        await atMost(stealFx(purse - Math.floor(purse * artPower("pocket")), held), 6000);
      }
      // lost again and again: the stranger has words for it (3 in a row, then 5)
      // (showResult counts this loss in; here we look one ahead)
      if (mode === "timed" && !arena && !mineRun && !ambushId) {
        const streak = (progress.loseStreak || 0) + 1;
        if (streak === 3) await playScene(progress.seen["scene:unmask"] ? "loseStreak3Old" : "loseStreak3");
        else if (streak === 5) {
          await playScene(progress.seen["scene:unmask"] ? "loseStreak5Old" : "loseStreak5");
          // wake him up (an ad), and he leaves a Nova
          if (await adOffer(T`Pamodināt viņu? Viņš atstās vienu novu.`, T`Pamodināt`)) {
            progress.stock.nova = (progress.stock.nova || 0) + 1;
            saveProgress();
            updateBank();
            setMessage(T`+1 nova krātuvē.`, "good");
          }
        }
      }
    }
    showResult();
  }



  /**
   * Specials still in the launchers when a level is won, that the hold has
   * no room for: one by one they leave their launcher, land on the field and
   * blow up, for points and coins (better than "the ship is full").
   */
  // bonuses are paid in points, never coins (coins came far too easily)
  const SPARE = { rainbow: { points: 100, coins: 0, color: "#ff7ae0" }, nova: { points: 200, coins: 0, color: "#ffb02e" }, laser: { points: 150, coins: 0, color: "#48e8ff" }, fire: { points: 150, coins: 0, color: "#ff5a2e" }, tblast: { points: 150, coins: 0, color: "#ffd23f" }, white: { points: 200, coins: 0, color: "#fff6c2" }, black: { points: 200, coins: 0, color: "#b14dff" }, blast: { points: 300, coins: 0, color: "#ff8a3d" }, chain: { points: 300, coins: 0, color: "#5ce1ff" } };
  /**
   * A room won with moves or seconds to spare: they count down into points
   * (40 a move, 20 a second), before the result. Not in traps, mines, the
   * free gift room or the puzzles.
   */
  const LEFT_POINTS = { move: 40, second: 20 };
  async function leftoverBonus() {
    if (mode !== "timed" || trapId !== null || mineRun || state.free) return;
    const moves = state.mode === "puzzle";
    let left = moves ? state.shotsLeft : Math.floor(state.time);
    if (!(left > 0)) return;
    const rate = moves ? LEFT_POINTS.move : LEFT_POINTS.second;
    const total = left * rate;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    view.callout(moves ? T`BONUSS PAR GĀJIENIEM!` : T`BONUSS PAR LAIKU!`, "gold");
    (moves ? els.shotsStat : els.timebar).classList.add("tallying");
    // about a second and a half however much is left
    const steps = reduce ? 1 : Math.min(left, 30);
    const per = Math.ceil(left / steps);
    while (left > 0) {
      const n = Math.min(per, left);
      left -= n;
      if (moves) state.shotsLeft -= n;
      else state.time = Math.max(0, state.time - n);
      state.score += n * rate;
      updateHud();
      tweenScore(shownScoreValue());
      sound.play("tick");
      await wait(reduce ? 0 : 50);
    }
    sound.play("tick");
    view.callout(T`+${total} PUNKTI`, "gold");
    (moves ? els.shotsStat : els.timebar).classList.remove("tallying");
    await wait(reduce ? 200 : 600);
  }

  async function spareSpecials() {
    state.spareBonus = null;
    const gain = state.stockGain;
    if (!gain) return; // (rooms of moves too: their leftovers fly in and blow up just the same)
    const hold = carry();
    const held = { ...state.stock };
    if (state.armed) held[state.armed.type] += 1;
    // the specials to blow up, and where each one is now (a launcher's front ball, or a rainbow on the field)
    const spare = [];
    for (const t of STOCK_TYPES) {
      let over = Math.max(0, (gain[t] || 0) - Math.max(0, hold[t] - held[t]));
      if (!over) continue;
      state.feeds.forEach((f, i) => {
        if (over > 0 && f.queue[0].type === t) spare.push({ t, ball: f.queue[0] }), over--;
      });
      state.cells.forEach((c) => {
        if (over > 0 && c && c.type === t) spare.push({ t, ball: c }), over--;
      });
    }
    if (!spare.length) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const n = state.size;
    // landing spots spread over the field, middle first
    const spots = Array.from({ length: n * n }, (_, i) => i).sort((a, b) => {
      const d = (i) => Math.abs((i % n) - (n - 1) / 2) + Math.abs(Math.floor(i / n) - (n - 1) / 2);
      return d(a) - d(b) + (Math.random() - 0.5) * 3;
    });
    let points = 0;
    let coins = 0;
    view.callout(T`LIEKĀS BUMBAS!`, "gold");
    await wait(reduce ? 0 : 450);
    const BLOWN = new Set(["normal", "rainbow", "nova", "laser", "fire"]);
    for (const [k, sp] of spare.entries()) {
      const prize = SPARE[sp.t];
      // each one lands on balls still left on the field (nearest the middle first)
      const target = spots.find((i) => state.cells[i] && BLOWN.has(state.cells[i].type) && state.cells[i] !== sp.ball) ?? spots[k % spots.length];
      const el = view.balls.get(sp.ball.id);
      if (el?.isSprite) await view.dropSpare(el, target);
      else if (el && !reduce && el.animate) {
        // it leaves its launcher and drops onto the field
        const from = el.getBoundingClientRect();
        const to = view.cellRect(target);
        const token = el.cloneNode(true);
        token.classList.add("spare-token");
        Object.assign(token.style, { position: "fixed", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, margin: 0, transform: "none", zIndex: 30 });
        document.body.appendChild(token);
        el.style.visibility = "hidden";
        await token.animate(
          [
            { transform: "translate(0,0) scale(1)" },
            { transform: `translate(${(to.left - from.left) / 2}px, ${(to.top - from.top) / 2 - 40}px) scale(1.4)`, offset: 0.55 },
            { transform: `translate(${to.left - from.left + (to.width - from.width) / 2}px, ${to.top - from.top + (to.height - from.height) / 2}px) scale(1.1)` },
          ],
          { duration: 360, easing: "cubic-bezier(.4,0,.3,1)" },
        ).finished;
        token.remove();
      } else if (el) el.style.visibility = "hidden";
      // all of them blow up the same way: the balls around the landing spot go
      view.blastAt(target, prize.color, 1.4);
      const r0 = Math.floor(target / n);
      const c0 = target % n;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= n || c >= n) continue;
          const cell = state.cells[r * n + c];
          if (cell && BLOWN.has(cell.type)) state.cells[r * n + c] = null;
        }
      }
      view.sync(state);
      sound.play(sp.t === "nova" ? "nova" : "rainbowCombo");
      // (the last boss: each one lands in what is left of its blackness)
      if (finaleEyeEl) finaleEyeHit(view.cellRect(target), k + 1, spare.length);
      view.popup(`+${prize.points}`, target, "big");
      points += prize.points;
      coins += prize.coins;
      gain[sp.t] -= 1;
      state.score += prize.points;
      state.coins += prize.coins;
      tweenScore(shownScoreValue());
      await wait(reduce ? 0 : 220);
    }
    state.spareBonus = { points, coins, count: spare.length };
    await wait(reduce ? 0 : 350);
  }


  function showFeedback(result) {
    if (result.mine) {
      setMessage(T`Mīna! Bumba zaudēta, −${result.mine.penalty} s. Mīna pārvietojās.`, "bad");
      return;
    }
    const act = result.boss?.action;
    if (act && !result.cleared.length) {
      const name = L.levelShape(stopId).boss?.name || T`Boss`;
      setMessage(act.action === "ring" ? T`Kristāls izauga!` : act.action === "grow" ? T`${name} aprija vēl vienu šūnu!` : T`${name} aizmūrēja ieeju!`, "bad");
      return;
    }
    // good shots speak with pop-ups on the board; the line below stays for warnings only
    if (result.cracked.length && !result.cleared.length) {
      setMessage("", "");
      return;
    }
    if (!result.cleared.length) {
      // few moves left: the counter blinks (no text)
      setMessage("", "");
      return;
    }
    const anchor = result.plan.outcome.groups[0]?.origin ?? result.cleared[0].index;
    view.popup(`+${result.gained}`, anchor, result.gained >= 200 ? "big" : "");
    // a puzzle: a big shot (a rainbow snake, a Nova chain) is counted; the most balls in one shot ever is the record
    if (mode === "puzzle" && !arena && result.cleared.length >= PUZZLE_BIG_SHOT) {
      const n = result.cleared.length;
      if (n > (progress.puzzleRecord || 0)) {
        progress.puzzleRecord = n;
        saveProgress();
        setTimeout(() => view.callout(T`JAUNS REKORDS! ${n} BUMBAS`, "gold", 0), 450);
        sound.play("artifact");
      } else setTimeout(() => view.callout(T`${n} BUMBAS VIENĀ ŠĀVIENĀ!`, "combo", 0), 450);
    }

    setMessage("", "");
  }

  /** Trap events: a mine under the ball, the time bomb ticking, defused or going off. */
  function showHazards(result) {
    if (result.mine) {
      view.mineBlast(result.mine.index);
      view.callout(T`MĪNA! −${result.mine.penalty} S`, "lose");
      sound.play("mine");
      flashScreen(2);
      updateTimebar();
    }
    const bomb = result.bomb;
    if (!bomb) return;
    if (bomb.placed !== undefined) {
      sound.play("bombPlaced");
      setMessage(T`Laika bumba! Uzspridzini bumbas tai blakus ${bomb.fuse} gājienu laikā, citādi −${R.TIME.bomb} s.`, "bad");
    } else if (bomb.ticking !== undefined) {
      sound.play("bombTick");
      if (!result.cleared.length) setMessage(T`Laika bumba: vēl ${bomb.fuse} ${bomb.fuse === 1 ? T`gājiens` : T`gājieni`}!`, bomb.fuse <= 2 ? "bad" : "info");
    } else if (bomb.defused !== undefined) {
      view.bombBlast(bomb.defused, true);
      view.callout(bomb.time ? T`ATMĪNĒTS! +${Math.round(bomb.time)} S` : T`ATMĪNĒTS! +${bomb.bonus}`, "gold", 200);
      sound.play("defuse");
      if (bomb.time) updateTimebar();
    } else if (bomb.exploded !== undefined) {
      view.bombBlast(bomb.exploded, false);
      view.callout(T`BUMBA! −${bomb.penalty} S`, "lose");
      sound.play("bombGone");
      flashScreen(3);
      setMessage(T`Laika bumba uzsprāga: −${bomb.penalty} s.`, "bad");
      updateTimebar();
    }
  }

  /** The streak multiplier on the score tile; it breaks when a shot clears nothing. */
  function updateMult(result) {
    const badge = els.multBadge;
    if (result.cleared.length || result.cracked.length) {
      const streak = result.mult.streak;
      if (streak >= 2) {
        badge.hidden = false;
        badge.classList.remove("broken");
        badge.textContent = `×${streak}`;
        badge.classList.remove("bump");
        void badge.offsetWidth;
        badge.classList.add("bump");
      }
    } else if (!badge.hidden && !badge.classList.contains("broken")) {
      badge.classList.add("broken");
      sound.play("streakBreak");
      setTimeout(() => {
        if (badge.classList.contains("broken")) badge.hidden = true;
      }, 520);
    }
  }

  // ---------- arcade feedback ----------

  const CRACK_FULL_MS = 320; // the small crack, then the full one
  const CRACK_MS = 3800; // how long the cracked glass stays
  const recentJokes = [];
  let lastJokeAt = 0;
  /** Maybe shout a joke for a blast of this level (never twice at once, never one just heard). */
  function joke(level, delay = 0) {
    const now = performance.now();
    if (!level || now - lastJokeAt < 4200 || Math.random() >= JOKE_CHANCE[level]) return;
    const pool = JOKES[level];
    const fresh = pool.filter((j) => !recentJokes.includes(j));
    const line = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
    recentJokes.push(line);
    if (recentJokes.length > 5) recentJokes.shift();
    lastJokeAt = now;
    // the biggest ones stay longer: they must be read
    view.callout(line, level === 3 ? "joke joke-x" : "joke", delay + 380);
    if (line === PHONE_SWEATS) setTimeout(crackScreen, delay + 380);
  }

  /**
   * "The phone is sweating": the screen glass cracks, in two stages (the
   * user's pictures). First a small crack, a moment later the full break;
   * it stays long enough to be seen, then fades. Now and then mirrored.
   */
  function crackScreen() {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const glass = document.createElement("div");
    glass.className = `screen-crack${Math.random() < 0.5 ? " flip" : ""}`;
    glass.innerHTML = '<div class="crack-stage s1"></div><div class="crack-stage s2"></div>';
    document.body.appendChild(glass);
    sound.play("screenCrack");
    // the second, full break follows right after
    setTimeout(() => {
      sound.play("screenCrack");
    }, CRACK_FULL_MS);
    setTimeout(() => glass.remove(), CRACK_MS);
  }

  /** SIGMA: more than `balls` lit balls going off in one shot. */
  const SIGMA = { balls: 10, white: 3, points: 3000, coins: 300 };
  /** Called by the view the moment stars start exploding. */
  function celebrateClear(result) {
    const size = result.cleared.length;
    const nova = result.triggered.length > 0;
    // the spring ball (the Dutchman's): its cores go off one after another, so the
    // big words wait for the last one (and the screen does not white out at the start)
    const spring = result.triggered.find((t) => t.type === "chain");
    const springMs = spring ? ((spring.links || []).length + 1) * 260 : 0;
    // escalation: 4 SUPER, 5 MEGA, 6 HIPER, 8+ ULTRA; each step louder
    const tier = size >= 6 ? 3 : size === 5 ? 2 : size === 4 ? 1 : 0;
    let word = null;
    // SIGMA: the light going off all at once, more than ten balls of it in one go:
    // three white balls into the hold, points and coins
    const litGone = result.cleared.filter((c) => c.ball.type === "lit" || c.ball.color === "lit").length;
    if (litGone > SIGMA.balls) {
      state.stock.white = (state.stock.white || 0) + SIGMA.white;
      state.score += SIGMA.points;
      state.coins = (state.coins || 0) + SIGMA.coins;
      tweenScore(shownScoreValue());
      updateBank();
      setTimeout(() => {
        view.callout(T`SIGMA!`, "tier-3 sigma");
        view.callout(T`+${SIGMA.white} gaismas bumbas · +${SIGMA.points} · +${SIGMA.coins} monētas`, "gold", 420);
        flashScreen(3);
        sound.play("perfect");
      }, springMs + 450);
    }
    if (spring) word = T`ATSPERE!`;
    else if (nova) word = T`NOVA!`;
    else if (size >= 8) word = T`ULTRA!`;
    else if (tier) word = ["", T`SUPER!`, T`MEGA!`, T`HIPER!`][tier];
    if (word) view.callout(word, `tier-${nova ? 3 : tier}`);
    let delay = (word ? 160 : 0) + springMs;
    // how many different colours went up in this shot
    const colours = new Set(result.cleared.map((c) => c.ball.color).filter((c) => c && c !== R.RAINBOW)).size;
    if (colours >= 3) {
      // three or four colours in one shot: a super bonus, in points (never coins)
      const bonus = MULTI_BONUS[Math.min(4, colours)];
      state.score += bonus;
      tweenScore(shownScoreValue());
      view.callout(colours >= 4 ? T`ČETRAS KRĀSAS! +${bonus}` : T`TRĪS KRĀSAS! +${bonus}`, "rainbow", delay);
      delay += 160;
    } else if (result.multiColor >= 2) {
      view.callout(T`VARAVĪKSNES KOMBO!`, "rainbow", delay);
      delay += 160;
    }
    if (nova) sound.play("nova");
    else sound.play("clear", tier);
    // (each core the spring reaches booms in its turn)
    if (spring) (spring.links || []).forEach((_, k) => setTimeout(() => sound.play("nova"), (k + 1) * 260));
    if (result.multiColor >= 2) sound.play("rainbowCombo");
    if (result.cracked?.length) sound.play("crack");
    const cores = result.coresHit;
    if (cores >= 2) {
      sound.play("multiCore", cores);
      view.callout(cores >= 4 ? T`KODOLU LIETUS!` : MULTI_CORE_WORD[cores], "gold", delay);
      delay += 160;
      view.coreBurst(result.cleared.filter((c) => c.ball.core).map((c) => c.index), cores);
    }
    if (result.combo >= 2) {
      view.callout(T`SĒRIJA ×${result.combo}`, "combo", delay);
      sound.play("streak", result.combo);
    }
    // and now and then a joke: the bigger the blast, the likelier
    const extreme = cores >= 4 || (nova && size >= 8) || result.combo >= 5 || colours >= 4;
    const big = size >= 8 || nova || cores === 3 || result.combo >= 3 || colours >= 3;
    const medium = tier >= 2 || cores === 2;
    joke(extreme ? 3 : big ? 2 : medium ? 1 : 0, delay);
    const loud = nova ? 3 : Math.max(tier, result.multiColor >= 2 ? 2 : 0, cores >= 4 ? 3 : cores >= 2 ? cores - 1 : 0);
    if (loud >= 1) flashScreen(spring ? 1 : loud);
    space.flare(Math.min(1.6, 0.3 + loud * 0.4 + size / 14));
    // felt: a ripple through the group, then a thump (a nova has its own blow)
    if (!nova) feel.play("burst", { size, streak: Math.max(1, result.combo || 1), tier: loud });
  }

  /** Whole-screen flash: 1 a quick white blink … 3 a full blast. */
  function flashScreen(strength = 3) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const flash = document.createElement("div");
    flash.className = `screen-flash f${strength}`;
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 520);
  }


  // ---------- wallet & bank ----------

  function updateWallet(extra = { coins: 0, gems: 0 }) {
    // (the most ever held at one time: the rich one's status counts it)
    if (progress.coins > (progress.richest || 0)) progress.richest = progress.coins;
    els.coinCount.textContent = String(progress.coins + extra.coins);
    els.gemCount.textContent = String(progress.gems + extra.gems);
    // the map's own purse too (a purchase made over the map shows at once)
    if (els.mapCoin) els.mapCoin.textContent = String(progress.coins);
    if (els.mapGem) els.mapGem.textContent = String(progress.gems);
  }

  /**
   * Robbed: coins (and the hold's specials) pour out of the wallet on screen
   * and fly off into the dark while its number counts down.
   */
  function stealFx(coins, specials = 0) {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || (!coins && !specials)) return Promise.resolve();
    const chip = [els.mapCoin, els.coinCount].find((el) => el && el.offsetParent) || els.coinCount;
    const start = Number(chip.textContent) || coins;
    // our purse pops up big in the middle of the screen (the corner chip may be covered
    // by a scene), and the coins pour out of it while its number drains
    const purse = document.createElement("div");
    purse.className = "steal-wallet";
    purse.innerHTML = `<svg aria-hidden="true"><use href="#i-coin"/></svg><b>${start}</b>`;
    document.body.appendChild(purse);
    const purseNum = purse.querySelector("b");
    const from = purse.getBoundingClientRect();
    sound.play("lose");
    const pieces = Math.min(24, 6 + Math.round(coins / 60)) + Math.min(6, specials);
    for (let k = 0; k < pieces; k++) {
      const special = k >= pieces - Math.min(6, specials);
      const p = document.createElement("div");
      p.className = `steal-piece${special ? " special" : ""}`;
      p.innerHTML = `<svg aria-hidden="true"><use href="#${special ? "g-rainbow" : "i-coin"}"/></svg>`;
      p.style.left = `${from.left + from.width / 2}px`;
      p.style.top = `${from.top + from.height / 2}px`;
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const dist = 280 + Math.random() * 260;
      p.style.setProperty("--dx", `${Math.cos(ang) * dist - 120}px`);
      p.style.setProperty("--dy", `${Math.sin(ang) * dist + 520}px`);
      p.style.setProperty("--spin", `${(Math.random() - 0.5) * 900}deg`);
      p.style.animationDelay = `${k * 45}ms`;
      document.body.appendChild(p);
      p.addEventListener("animationend", () => p.remove());
    }
    // the number drains
    const t0 = performance.now();
    return new Promise((done) => {
      const step = (now) => {
        const t = Math.min(1, (now - t0) / 1400);
        chip.textContent = String(Math.round(start - coins * t));
        purseNum.textContent = chip.textContent;
        if (t < 1) requestAnimationFrame(step);
        else {
          purse.classList.add("gone");
          setTimeout(() => purse.remove(), 400);
          setTimeout(done, 300);
        }
      };
      requestAnimationFrame(step);
    });
  }

  /** Coins and gems fly from the exploding cores to the wallet. */
  function flyLoot(result) {
    const level = state;
    // until the level is settled, the wallet shows what this level has earned on top
    const live = () => {
      if (level !== state || !els.resultSheet.hidden) return;
      updateWallet({ coins: level.coins, gems: level.gems });
    };
    const sources = [...result.cleared.filter((c) => c.ball.core).map((c) => c.index), ...(result.ore ? result.ore.broken : [])];
    if (!sources.length) sources.push(result.plan.landing);
    const coinFlights = Math.min(10, result.coins);
    const gemFlights = Math.min(4, result.gems);
    let landed = 0;
    const total = coinFlights + gemFlights;
    const arrive = (chip) => {
      sound.play(chip === els.gemChip ? "gem" : "coin");
      chip.classList.remove("bump");
      void chip.offsetWidth;
      chip.classList.add("bump");
      landed++;
      if (landed === total) live();
    };
    for (let k = 0; k < coinFlights; k++) view.fly("coin", sources[k % sources.length], els.coinChip, k * 55, () => arrive(els.coinChip));
    for (let k = 0; k < gemFlights; k++) view.fly("gem", sources[k % sources.length], els.gemChip, 250 + k * 120, () => arrive(els.gemChip));
    // mines: a charged vein sends its special to the hold button
    (result.ore?.specials || []).forEach((sp, k) =>
      view.fly("special", sp.index, holdChip(sp.kind), 350 + k * 150, () => {
        sound.play("armed");
        bump(holdChip(sp.kind));
      }),
    );
    if (result.ore?.specials?.length) view.callout(result.ore.specials.length > 1 ? T`SPECIĀLĀS BUMBAS!` : `${STOCK_NAME[result.ore.specials[0].kind].toUpperCase()}!`, "gold", 300);
    if (!total) live();
  }

  /**
   * Put specials into the hold, as far as the ship can carry each kind.
   * Returns a short text of what was kept ("" if nothing).
   */
  let lastStored = { kept: {}, lost: {} }; // the last storeSpecials(): what went in, what did not fit
  function storeSpecials(gain) {
    const hold = poolCap();
    const parts = [];
    lastStored = { kept: {}, lost: {} };
    for (const t of STOCK_TYPES) {
      const want = gain[t] || 0;
      if (!want) continue;
      const kept = Math.max(0, Math.min(want, hold[t] - progress.stock[t]));
      progress.stock[t] += kept;
      lastStored.kept[t] = kept;
      lastStored.lost[t] = want - kept;
      if (kept) parts.push(`+${kept} ${kept > 1 ? STOCK_PLURAL[t] : STOCK_NAME[t]}`);
    }
    // what did not fit is not shown at all: "the hold is full" tells the player nothing
    lastStored.lost = {};
    return parts.join(", ");
  }

  // the wide screen's layout (the console, the sideways map): the same query as the stylesheet's
  const WIDE_Q = window.matchMedia("(min-width: 640px) and (min-aspect-ratio: 5/4)");
  let holdPage = 0;
  WIDE_Q.addEventListener?.("change", () => state && updateBank());

  function stockTotal(stock) {
    return STOCK_TYPES.reduce((n, t) => n + (stock[t] || 0), 0);
  }

  /** The hold under the board: one ball per kind the ship carries, with how many are aboard. */
  function updateBank() {
    // the anomaly has emptied the hold: no tray in the dark room
    const timed = mode === "timed" && anomalyId === null;
    els.holdTray.hidden = !timed;
    if (!timed) return;
    const hold = carry();
    const all = STOCK_TYPES.filter((t) => hold[t] > 0);
    // a wide screen: the console has three portholes; more kinds than that, and the third turns the page
    const paged = WIDE_Q.matches && all.length > 3;
    if (!paged) holdPage = 0;
    const start = paged ? (holdPage * 2) % all.length : 0;
    const kinds = paged ? [all[start], all[(start + 1) % all.length]] : all;
    const key = kinds.join() + (paged ? `+${all.length - 2}` : "");
    // rebuild only when the kinds change, so a chip keeps its animations
    if (els.holdTray.dataset.kinds !== key) {
      els.holdTray.dataset.kinds = key;
      els.holdTray.innerHTML = "";
      if (paged) {
        const more = document.createElement("button");
        more.type = "button";
        more.className = "hold-more";
        more.textContent = `+${all.length - 2}`;
        more.setAttribute("aria-label", T`Citas bumbas`);
        more.addEventListener("click", () => {
          holdPage++;
          sound.play("tick");
          updateBank();
        });
        els.holdTray.appendChild(more);
      }
      for (const t of kinds) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `hold-chip kind-${t}`;
        btn.dataset.kind = t;
        btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${BAY_ICON[t]}"/></svg><b></b>`;
        btn.addEventListener("click", () => tapHold(t));
        els.holdTray.appendChild(btn);
      }
    }
    for (const btn of els.holdTray.querySelectorAll(".hold-chip")) {
      const t = btn.dataset.kind;
      const n = state.stock[t] + (state.armed && state.armed.type === t ? 1 : 0);
      btn.querySelector("b").textContent = String(n);
      const armed = Boolean(state.armed && state.armed.type === t);
      btn.classList.toggle("armed", armed);
      btn.classList.toggle("lit", armed && Boolean(state.armed.lit));
      btn.classList.toggle("empty", n === 0);
      btn.disabled = n === 0 && !armed;
      btn.setAttribute("aria-pressed", String(armed));
      btn.setAttribute("aria-label", `${STOCK_NAME[t]}: ${n} no ${hold[t]}`);
    }
  }

  // (the pointing hand: the user's picture)
  const HAND_SVG = '<img class="hand-pic" alt="" src="assets/ui/hand.webp" />';
  /** After Pablo explains a special in the hold: a finger on its chip until it is tapped. */
  function pointAtChip(type) {
    const chip = els.holdTray.querySelector(`[data-kind="${type}"]`);
    if (!chip || !state || state.status !== "playing") return;
    chip.classList.add("teach");
    if (!chip.querySelector(".chip-hand")) chip.insertAdjacentHTML("beforeend", `<span class="chip-hand">${HAND_SVG}</span>`);
  }
  function clearChipHands() {
    for (const c of els.holdTray.children) c.classList.remove("teach");
    for (const h of els.holdTray.querySelectorAll(".chip-hand")) h.remove();
  }

  /** The hold's chip for a kind (where won specials fly to). */
  function holdChip(type) {
    return els.holdTray.querySelector(`[data-kind="${type}"]`) || els.holdTray;
  }

  function bump(el) {
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
  }

  /** Tap a ball in the hold: take it in hand, or put it back. */
  function tapHold(type) {
    if (mode !== "timed" || state.status !== "playing") return;
    if (specialCoach && (specialCoach.stage !== "chip" || type !== specialCoach.type)) return;
    clearChipHands();
    // a fire ball whose fire is already burning cannot go back into the hold
    if (state.armed && state.armed.lit) return;
    if (state.armed) {
      const t = state.armed.type;
      R.disarmBank(state);
      if (t === type) {
        setMessage(T`${STOCK_NAME[t]} atpakaļ krātuvē.`, "info");
        afterArm();
        return;
      }
    }
    armKind(type);
  }

  const STOCK_HINT = {
    rainbow: T`izvēlies palaidēju, tā bumba pārvērtīsies par Varavīksni un izšausies.`,
    nova: T`izvēlies palaidēju: Nova uzsprāgs tur, kur nolaidīsies, un iznīcinās visu apkārt.`,
    laser: T`izvēlies palaidēju: lāzers izšaus cauri visai līnijai un iznīcinās visu tās ceļā.`,
    tblast: T`izvēlies palaidēju: T-sprādziens lidos kā bumba un, kur atsitīsies, iznīcinās visu šķērslīniju.`,
    white: T`izvēlies palaidēju: kur gaismas bumba apstāsies, viss apkārt kļūs par gaismu. Varavīksne to uzspridzinās.`,
    blast: T`izvēlies palaidēju: sprādzienbumba izšaujas cauri visai rindai un uzspridzina arī abas blakus rindas.`,
    chain: T`izvēlies palaidēju: kur atsperes bumba apstāsies, tā uzsprāgs, un atspere aizlēks līdz pieciem tuvākajiem kodoliem, vienam pēc otra.`,
    black: T`izvēlies palaidēju: kur melnā bumba apstāsies, bumbas apkārt kļūs par melno ķiti, un tā strauji augs. Melnajā anomālijā tā aprij anomālijas.`,
    fire: T`izvēlies palaidēju: uguns pārkrāsos sarkanas trešdaļu laukuma bumbu, tad izšausies sarkana bumba.`,
  };

  /** Key B: take the first kind in the hold, or put the one in hand back. */
  function toggleBank() {
    if (mode !== "timed" || state.status !== "playing") return;
    if (state.armed) return tapHold(state.armed.type);
    const kind = STOCK_TYPES.find((t) => state.stock[t] > 0);
    if (kind) tapHold(kind);
    else setMessage(T`Krātuve ir tukša. Speciālās bumbas, ko iegūsti, aizlido uz krātuvi, kamēr tajā ir vieta; vēl tās dod raktuves.`, "info");
  }

  function armKind(type) {
    if (!R.armBank(state, type)) return;
    sound.play("armed");
    setMessage(T`${STOCK_NAME[type]} rokā: ${STOCK_HINT[type]}`, "good");
    afterArm();
    // the hand moves on from the hold to the launcher to fire it from
    if (specialCoach && specialCoach.stage === "chip") {
      clearChipHands();
      coachFeed(coachTarget());
    }
  }

  /**
   * The Fire Spear's fire ball: a red flash, then a third of the field's
   * ordinary balls turn red one after another (two at a time when there are
   * many), quickly; no shot meanwhile.
   */
  async function igniteField() {
    inFlight += 1;
    try {
      const flash = document.createElement("div");
      flash.className = "screen-flash fire-flash";
      document.body.appendChild(flash);
      setTimeout(() => flash.remove(), 650);
      sound.play("ignite");
      const pick = R.ignitePick(state);
      const per = pick.length > 12 ? 2 : 1;
      await wait(180);
      for (let k = 0; k < pick.length; k += per) {
        for (const i of pick.slice(k, k + per)) R.burnCell(state, i);
        sound.play("burn");
        view.sync(state);
        sound.play("tick");
        await wait(45);
      }
    } finally {
      inFlight -= 1;
    }
  }

  let igniting = false;
  /** A special in hand: the launchers blink with it twice a second (until it is fired or put back). */
  let armBlink = 0;
  function startArmBlink() {
    clearInterval(armBlink);
    els.board.dataset.armedOn = "1";
    armBlink = setInterval(() => {
      if (!state || !state.armed || state.status !== "playing") {
        clearInterval(armBlink);
        armBlink = 0;
        els.board.dataset.armedOn = "";
        els.board.dataset.armed = "";
        els.board.classList.remove("armed");
        return;
      }
      els.board.dataset.armedOn = els.board.dataset.armedOn === "1" ? "" : "1";
    }, 520);
  }

  function afterArm() {
    els.board.classList.toggle("armed", Boolean(state.armed));
    els.board.dataset.armed = state.armed ? state.armed.type : "";
    if (state.armed) startArmBlink();
    updateBank();
    // re-aim so the preview shows the special
    const aimed = view.aimed ?? keyAim;
    if (aimed !== null) handleAim(aimed, null, { quiet: true });
  }

  // ---------- ships ----------

  function openShop() {
    closeSheets();
    renderShop();
    els.garagePanel.hidden = true;
    els.shopSheet.hidden = false;
    sound.duck(true);
  }

  /** The garage's two doors: the arsenal (what the ship carries) and the artifacts (what we found). */
  function openGaragePanel(which) {
    els.garagePanel.hidden = false;
    els.garagePanel.dataset.show = which;
    $("garagePanelTitle").textContent = which === "arsenal" ? T`Arsenāls` : T`Artefakti`;
    els.garagePanel.scrollTop = 0;
    sound.play("tap");
  }
  // (no new window: press a tile and what is in it shows in a small window; let go, and it is gone)
  const peek = (which) => (e) => {
    e.preventDefault();
    openGaragePanel(which);
    els.garagePanel.classList.add("peek");
    const shut = () => {
      els.garagePanel.hidden = true;
      els.garagePanel.classList.remove("peek");
      removeEventListener("pointerup", shut);
      removeEventListener("pointercancel", shut);
    };
    addEventListener("pointerup", shut);
    addEventListener("pointercancel", shut);
  };
  $("garageArsenalBtn").addEventListener("pointerdown", peek("arsenal"));
  $("garageArtBtn").addEventListener("pointerdown", peek("art"));
  for (const id of ["garageArsenalBtn", "garageArtBtn"]) $(id).addEventListener("contextmenu", (e) => e.preventDefault());
  /**
   * The ship's log: empty at first, it fills as we go – every talk (once, the
   * first time it is heard), every new ship, every status. Kept in the save as
   * ids only; read back in the garage, sector by sector.
   */
  const LOG_MAX = 800;
  function logEntry(kind, id) {
    progress.log = progress.log || [];
    if (progress.log.some((e) => e[0] === kind && e[1] === id)) return;
    const sector = Number(String(nextStop() || "0").split(":")[0]);
    progress.log.push([kind, id, Number.isFinite(sector) ? sector : 0]);
    if (progress.log.length > LOG_MAX) progress.log.splice(0, progress.log.length - LOG_MAX);
  }
  /** The journal's talks: "a talk with …" (Latvian wants the name in its own case after "ar"). */
  const LOG_WITH = { pablo: T`Pablo`, kaija: T`Kaisu`, merchant: T`Tirgotāju`, unknown: T`Nezināmo`, bzz: T`kapteini Bzz`, lurs: T`kapteini Lūru`, amurs: T`kapteini Āmuru`, goddess: T`Gaismas meiteni`, rex: T`Rex`, bartender: T`Bārmeni`, stranger: T`Svešzemnieku`, guard: T`Sektora sargu`, agent: T`aģentu Bulli`, parrot: T`inspektoru Vanillo`, keeper: T`Raktuvju sargu`, king: T`Pirātu karali`, bea: T`Bea`, oldBruss: T`Šīs dimensijas Brūsu` };
  /** How each special is won in a level (the journal's new ships). */
  const STOCK_HOW = {
    rainbow: T`4 bumbas vienā šāvienā. 5 bumbas – divas.`,
    nova: T`Divi kodoli vienā šāvienā.`,
    laser: T`5 bumbas vai 4 vienā rindā.`,
    fire: T`Divi kodoli vienā šāvienā vai 5 bumbas.`,
    tblast: T`5 bumbas vai 4 vienā rindā.`,
    white: T`Divi kodoli vienā šāvienā, 5 bumbas vai 4 vienā rindā.`,
    black: T`4 bumbas vienā šāvienā.`,
    blast: T`5 bumbas vai 4 vienā rindā.`,
    chain: T`5 bumbas vai 4 vienā rindā.`,
  };
  /** Talks that leave it unclear what to do: the journal says it plainly. */
  const LOG_HINT = {
    kaijaGivesMap: T`Karte ved pie lādes šī sektora sākumā. Meklē to kartē.`,
    guardMeet: T`Samaksā sargam 300 monētu, un ceļš ir vaļā.`,
    guardShip: T`Garāžā nomaini kuģi pret labāku, tad sargs ielaidīs.`,
    policeStop: T`Savāc 10 000 monētu un samaksā sodu pie sektora izejas.`,
    policeMaps: T`Naudu var dabūt lādēs un arēnā. Sods gaida pie sektora izejas.`,
    policeShort: T`Naudu var dabūt lādēs un arēnā. Sods gaida pie sektora izejas.`,
    precinctFineFirst: T`Vispirms sods pie sektora izejas, tad atpakaļ uz iecirkni.`,
    precinctAsk: T`Iecirknī samaksā 10 000, un lieta slēgta.`,
    sharkCall: T`Rex noliktava ir kartē. Uzlauz to, un 10 000 ir tavi.`,
    sharkCallAgain: T`Rex noliktava ir kartē. Uzlauz to, un 10 000 ir tavi.`,
    rexHeistReminder: T`Rex noliktava ir kartē. Uzlauz to, un 10 000 ir tavi.`,
    rexBypassReminder: T`Kartē mirgo Rex apvedceļš. Pa to var aizlidot garām policijai.`,
    rexChallenge: T`Uzvari Rex arēnā, un tu būsi gladiators.`,
    rexBanned: T`Atgriezies arēnā, kad būsi izgājis 6. sektoru.`,
    merchantJob: T`Vajag trīs melnos dimantus. Sāc ar bāru “Violetā Varde” 3. sektorā.`,
    merchantJobWhere: T`Lido uz bāru “Violetā Varde” 3. sektorā un parunā ar aplaupīto tirgoni.`,
    barMeet: T`Seko svešzemnieka kuģa signālam kartē: tas ved pie pirātiem.`,
    lairFound: T`Izej piecus sardzes posteņus, tad piestātne.`,
    portalMeet: T`Aktivizē visus trīs melnos dimantus.`,
    newSignal: T`Kartē parādījies jauns signāls. Lido tam pakaļ.`,
    kaiJail: T`Atbrīvo Kaisu: viņam ir karte uz kristālu alu.`,
    caveFirst: T`Alā briesmoņi sargā raktuvju kristālus. Uzvari tos.`,
    keeperEmpty: T`Jaunu raktuvju kristālu var dabūt tikai kristālu alā 5. sektorā.`,
    mineSieged: T`Iznīcini pirātu bāzes, citādi viņi nāks atkal.`,
    mapRemind: T`Tirgotāja veikalā kartē nopērc dārgumu karti.`,
    goddessCall: T`Kartē meklē baltu, spīdošu ceļu sānos un seko tam.`,
    whiteBeam: T`Kartē meklē baltu, spīdošu ceļu sānos un seko tam.`,
    goddessHintFirst: T`Uzlauz slazdu ar pirmo mēģinājumu, un tā dzīlēs kaut kas atvērsies. Priekšpostenī var mēģināt vēlreiz.`,
    goddessHint: T`Uzlauz slazdu ar pirmo mēģinājumu, un tā dzīlēs kaut kas atvērsies. Priekšpostenī var mēģināt vēlreiz.`,
    trainAsk: T`Arēnas treniņš ir bez maksas: pieskaries robotam augšējā stūrī.`,
  };
  function renderLog() {
    const box = $("garageBook");
    const log = progress.log || [];
    if (!log.length) {
      box.innerHTML = `<p class="log-empty">${T`Žurnāls vēl tukšs. Tas pildīsies pats, kad sāksim ceļot.`}</p>`;
      return;
    }
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    let html = "";
    let cur = -1;
    for (const [kind, id, sector] of log) {
      if (sector !== cur) {
        if (cur !== -1) html += "</ul>";
        cur = sector;
        html += `<h4>${esc(T`${sector + 1}. sektors · ${SECTORS.sectorFor(sector).name}`)}</h4><ul class="log-list">`;
      }
      if (kind === "scene") {
        const lines = STORY.SCENES[id];
        if (!lines) continue;
        const faces = [];
        const withWho = [];
        const rows = lines
          .map((l, k) => {
            if (l.dark) return "";
            const who = STORY.CAST[progress.brussGone && l.who === "bruss" ? "oldBruss" : l.who];
            if (!who) return "";
            const pose = who.poses[l.pose] || Object.values(who.poses)[0];
            if (l.who !== "bruss" && !withWho.includes(l.who)) {
              withWho.push(l.who);
              faces.push(pose);
            }
            return `<div class="log-line"><img loading="lazy" alt="" src="${pose}" /><p><b>${esc(T(who.name))}</b> ${esc(I18N.sceneLine(id, k, l.text))}</p></div>`;
          })
          .join("");
        if (!rows) continue;
        const names = withWho.map((w) => LOG_WITH[w] || T(STORY.CAST[w].name));
        const title = !names.length ? T`Brūsa domas` : names.length === 1 ? T`Dialogs ar ${names[0]}` : T`Dialogs ar ${T`${names.slice(0, -1).join(", ")} un ${names[names.length - 1]}`}`;
        const pics = (faces.length ? faces : [Object.values(STORY.CAST.bruss.poses)[0]]).slice(0, 3).map((src) => `<img loading="lazy" alt="" src="${src}" />`).join("");
        const hint = LOG_HINT[id] ? `<p class="log-hint">${esc(LOG_HINT[id])}</p>` : "";
        html += `<li class="log-talk"><details><summary><span class="log-faces">${pics}</span><span class="log-title">${esc(title)}</span></summary>${rows}</details>${hint}</li>`;
      } else if (kind === "ship") {
        const sh = SHIPS.find((x) => x.id === id);
        if (!sh) continue;
        const bays = STOCK_TYPES.filter((t) => sh.hold[t] > 0)
          .map((t) => `<div class="log-bay"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${BAY_ICON[t]}"/></svg><p><b>${esc(STOCK_PLURAL[t])} ×${sh.hold[t]}</b> ${esc(STOCK_HOW[t])}</p></div>`)
          .join("");
        html += `<li class="log-event log-ship"><details><summary><img loading="lazy" alt="" src="${shipArt(id)}" /><p><b>${esc(T`Jauns kuģis`)}</b> ${esc(sh.name)}</p></summary><p class="log-blurb">${esc(sh.blurb)}</p>${bays}</details></li>`;
      } else if (kind === "status") {
        const st = STATUSES.find((x) => x.id === id);
        if (st) html += `<li class="log-event"><svg aria-hidden="true"><use href="#${st.icon}"/></svg><p><b>${esc(T`Statuss`)}</b> ${esc(st.name)}</p></li>`;
      }
    }
    box.innerHTML = html + "</ul>";
  }
  $("garageBookBtn").addEventListener("click", () => {
    renderLog();
    openGaragePanel("book");
    $("garagePanelTitle").textContent = T`Kuģa žurnāls`;
    // (the newest at the bottom: it opens there)
    requestAnimationFrame(() => {
      const panel = $("garagePanel");
      panel.scrollTop = panel.scrollHeight;
    });
  });
  $("garagePanelBack").addEventListener("click", (e) => {
    e.stopPropagation();
    els.garagePanel.hidden = true;
    sound.play("tap");
  });

  window.addEventListener("resize", () => {
    for (const sheet of [els.stationSheet]) if (!sheet.hidden) fitSheet(sheet);
  });

  /**
   * A page that must not scroll (the garage, the shops on the map): when its
   * card is taller than the screen, the whole card is scaled down to fit.
   */
  function fitSheet(sheet) {
    const card = sheet.querySelector(".sheet-card");
    card.style.zoom = "";
    requestAnimationFrame(() => {
      const room = sheet.clientHeight - 24;
      const tall = card.scrollHeight;
      card.style.zoom = tall > room ? String(Math.max(0.6, room / tall)) : "";
    });
  }

  /** Our own ships as small pictures at the top: a tap flies that one. */
  function renderShipStrip() {
    const owned = SHIPS.filter((sh) => progress.ships.includes(sh.id));
    els.shipStrip.innerHTML = "";
    els.shipStrip.hidden = owned.length < 2;
    for (const sh of owned) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `strip-ship${progress.ship === sh.id ? " current" : ""}`;
      b.innerHTML = `<img alt="" src="${shipArt(sh.id)}" /><span></span>`;
      b.querySelector("span").textContent = sh.name;
      b.setAttribute("aria-label", sh.name);
      b.addEventListener("click", () => {
        if (progress.ship === sh.id) return;
        const ids = owned.map((o) => o.id);
        slideShipTo(sh.id, ids.indexOf(sh.id) > ids.indexOf(progress.ship) ? 1 : -1);
      });
      els.shipStrip.appendChild(b);
    }
    // more ships than fit: the row scrolls, and the one we fly is brought to its middle
    requestAnimationFrame(() => {
      const cur = els.shipStrip.querySelector(".current");
      if (cur) els.shipStrip.scrollLeft = cur.offsetLeft - (els.shipStrip.clientWidth - cur.offsetWidth) / 2;
    });
  }

  /** A swipe across the ship in the bay turns to the next (or the previous) own ship. */
  // the ship slides off to the side, shrinking; the next one comes in small from the other edge and grows to the middle
  let bayEnter = 0;
  let baySliding = false;
  const SHIP_SLIDE_MS = 260;
  function slideShipTo(id, dir) {
    if (baySliding || id === progress.ship) return;
    const craft = els.shipBay.querySelector(".bay-craft");
    baySliding = true;
    sound.play("tap");
    if (craft) {
      craft.style.transition = `transform ${SHIP_SLIDE_MS}ms ease-in, opacity ${SHIP_SLIDE_MS}ms ease-in`;
      craft.style.transform = `translateX(${-dir * 110}vw) scale(0.25)`;
      craft.style.opacity = "0";
    }
    setTimeout(() => {
      baySliding = false;
      bayEnter = dir;
      chooseShip(id);
    }, craft ? SHIP_SLIDE_MS : 0);
  }
  function swipeShip(dir) {
    const owned = SHIPS.filter((sh) => progress.ships.includes(sh.id)).map((sh) => sh.id);
    if (owned.length < 2) return;
    const at = owned.indexOf(progress.ship);
    slideShipTo(owned[(at + dir + owned.length) % owned.length], dir);
  }

  /**
   * The ship's lobby at the top of the garage: the ship flown now and a place
   * for everything it can carry (specials in its hold, time capsules up to
   * what the ship takes, mine crystals). A full place shows what is there; an
   * empty one asks to be filled and leads straight to that item in the big shop.
   */
  const BAY_ICON = { rainbow: "g-rainbow", nova: "i-nova", laser: "i-laser", fire: "i-fire", tblast: "i-tblast", white: "i-white", black: "i-black", blast: "i-blast", chain: "i-chain" };
  function renderShipBay() {
    const sh = ship();
    const hold = carry();
    const bay = els.shipBay;
    bay.innerHTML = "";
    const head = document.createElement("div");
    head.className = "bay-ship";
    // the ship on its pedestal in the hangar, its name and words under it
    head.innerHTML = `<div class="bay-stand"><img class="bay-pedestal" alt="" src="assets/ui/garage-pedestal.webp" /><img class="bay-craft" alt="" src="${shipArt(sh.id)}" /></div><div class="bay-words"><h3></h3><p></p><p class="bay-blurb"></p></div>`;
    head.querySelector("h3").textContent = sh.name;
    const lv = isLightShip(sh.id) ? artLevel("lightCore") : 0;
    // (on the garage's own screen: the ship and its name only; what it does is told on the arsenal's page)
    head.querySelector("p").textContent = lv ? T`Uzlabojums · ${lv}. līm.` : "";
    head.querySelector("p").hidden = !lv;
    head.querySelector(".bay-blurb").remove();
    // the ship follows the finger sideways, shrinking as it goes; let go far enough and the next one comes in
    const craft = head.querySelector(".bay-craft");
    const many = progress.ships.length > 1;
    let x0 = null;
    let xNow = 0;
    // (a picture must not be picked up by the browser's own drag: that cancels the finger)
    head.querySelectorAll("img").forEach((im) => (im.draggable = false));
    const drag = (dx) => {
      const k = Math.min(1, Math.abs(dx) / Math.max(200, innerWidth * 0.6));
      craft.style.transform = `translateX(${dx}px) scale(${1 - 0.6 * k})`;
      craft.style.opacity = String(1 - 0.5 * k);
    };
    head.addEventListener("pointerdown", (e) => {
      if (!many || baySliding) return;
      x0 = xNow = e.clientX;
      e.preventDefault();
      craft.style.transition = "none";
      head.setPointerCapture?.(e.pointerId);
    });
    head.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      xNow = e.clientX;
      drag(xNow - x0);
    });
    const release = (e) => {
      if (x0 === null) return;
      // (a cancelled touch has no place of its own: where the finger last was)
      const dx = (e.type === "pointercancel" ? xNow : e.clientX) - x0;
      x0 = null;
      if (Math.abs(dx) > 60) return void swipeShip(dx < 0 ? 1 : -1);
      // not far enough: it springs back
      craft.style.transition = "transform 200ms ease-out, opacity 200ms ease-out";
      craft.style.transform = "";
      craft.style.opacity = "";
    };
    head.addEventListener("pointerup", release);
    head.addEventListener("pointercancel", release);
    bay.appendChild(head);
    if (bayEnter) {
      // the new one: from the far edge, small, growing into the middle
      const dir = bayEnter;
      bayEnter = 0;
      craft.style.transition = "none";
      craft.style.transform = `translateX(${dir * 110}vw) scale(0.25)`;
      craft.style.opacity = "0";
      requestAnimationFrame(() => requestAnimationFrame(() => {
        craft.style.transition = `transform ${SHIP_SLIDE_MS + 120}ms cubic-bezier(0.2, 0.9, 0.3, 1.1), opacity ${SHIP_SLIDE_MS}ms ease-out`;
        craft.style.transform = "";
        craft.style.opacity = "";
      }));
    }
    const arsenal = els.garageArsenal;
    arsenal.innerHTML = "";
    const about = document.createElement("p");
    about.className = "arsenal-about";
    about.textContent = sh.blurb;
    arsenal.appendChild(about);
    let have = 0;
    let room = 0;
    const row = (title, cells) => {
      const box = document.createElement("div");
      box.className = "bay-row";
      box.innerHTML = `<p class="bay-title"></p><div class="bay-slots"></div>`;
      box.querySelector(".bay-title").textContent = title;
      for (const c of cells) box.querySelector(".bay-slots").appendChild(c);
      arsenal.appendChild(box);
    };
    const slot = ({ icon, img = null, full, label = "", locked = false, shopItem = null, tip }) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `bay-slot${full ? " full" : " empty"}${locked ? " locked" : ""}`;
      b.innerHTML = img ? `<img alt="" src="${img}" /><b></b>` : `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${icon}"/></svg><b></b>`;
      b.querySelector("b").textContent = label;
      b.setAttribute("aria-label", tip);
      b.title = tip;
      b.addEventListener("click", () => {
        if (locked) return setMessage(T`Šai vietai vajag gaismas kuģa uzlabojumu.`, "info"), sound.play("refuse");
        if (!full && shopItem) openGemShop(shopItem);
      });
      return b;
    };
    for (const t of STOCK_TYPES) {
      if (!hold[t]) continue;
      const n = progress.stock[t] || 0;
      have += Math.min(n, hold[t]);
      room += hold[t];
      row(STOCK_PLURAL[t], Array.from({ length: hold[t] }, (_, k) => slot({ icon: BAY_ICON[t], full: k < n, shopItem: t === "black" || t === "chain" ? null : t, tip: k < n ? STOCK_NAME[t] : T`Tukša vieta: ${STOCK_NAME[t]}` })));
    }
    // the door shows the ship's own bombs and how full the hold is
    const kinds = STOCK_TYPES.filter((t) => hold[t]);
    $("garageArsenalPic").innerHTML = kinds.slice(0, 3).map((t) => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${BAY_ICON[t]}"/></svg>`).join("");
    $("garageArsenalSum").textContent = T`${have}/${room} bumbas`;
    // a time capsule of every size; the sizes above the ship's limit stay locked
    row(T`Laika kapsulas`, CAPSULE_SIZES.slice().reverse().map((pct) => {
      const n = progress.capsules[pct] || 0;
      const locked = pct > capsuleCap();
      const item = GEM_SHOP.find((it) => it.kind === "capsule" && it.pct === pct);
      return slot({ icon: "i-capsule", img: CAPSULE_IMG[pct], full: n > 0, label: n > 1 ? `+${pct}% ×${n}` : `+${pct}%`, locked, shopItem: item.id, tip: T`Laika kapsula +${pct}%` });
    }));
    row(T`Raktuvju kristāli`, [slot({ icon: "i-crystal", full: progress.crystals > 0, label: progress.crystals > 1 ? `×${progress.crystals}` : "", tip: T`Raktuvju kristāls` })]);
  }

  function renderShop() {
    els.shopCoins.textContent = String(progress.coins);
    els.shopGems.textContent = String(progress.gems);
    renderShipStrip();
    renderShipBay();
    els.shipList.innerHTML = "";
    // the statuses: one button (its icons and a count); held down, the whole list –
    // what we are now, and what we once were (struck through)
    const statusBox = $("garageStatus");
    statusBox.innerHTML = "";
    const now = [];
    if (progress.pirateOrder) now.push({ icon: "i-jolly", name: T`Pirātu kārtā`, bonus: "" });
    else if (progress.pirateStatus || pirateHunter())
      now.push({
        icon: "i-jolly",
        name: progress.pirateStatus ? T`Pirāts` : T`Pirātu mednieks`,
        bonus: progress.pirateStatus ? T`+30% no dārgumu istabām. Pirāti mūs neaplaupa, bet arī mēs viņus ne.` : T`+25% no pirātu laupījuma. Labs vārds pie godīgajiem.`,
      });
    if (progress.gladiator) now.push({ icon: "i-tblast", name: T`Gladiators`, bonus: T`Uzvarēja arēnas saimnieku Rex. Viņa kuģis Maximus ir mūsu.` });
    for (const st of STATUSES) if (st.has()) now.push({ icon: st.icon, name: st.name, bonus: st.bonus });
    const past = STATUSES.filter((st) => progress.statusSeen?.[st.id] && !st.has()).map((st) => ({ icon: st.icon, name: st.name, bonus: st.bonus }));
    if (progress.wasPirate && !progress.pirateStatus && !progress.pirateOrder) past.push({ icon: "i-jolly", name: T`Pirāts`, bonus: "" });
    if (now.length || past.length) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "status-peek";
      btn.innerHTML = `<span class="sp-icons">${now.slice(0, 5).map((x) => `<svg aria-hidden="true"><use href="#${x.icon}"/></svg>`).join("")}</span><b></b>`;
      btn.querySelector("b").textContent = T`Statusi · ${now.length}`;
      const pop = document.createElement("div");
      pop.className = "status-pop";
      pop.hidden = true;
      const row = (x, old) => `<li class="${old ? "old" : ""}"><svg aria-hidden="true"><use href="#${x.icon}"/></svg><div><b>${x.name}</b>${x.bonus ? `<small>${x.bonus}</small>` : ""}</div></li>`;
      pop.innerHTML = `<h4>${T`Tagad esam`}</h4><ul>${now.map((x) => row(x, false)).join("") || `<li class="none">${T`Vēl nekas`}</li>`}</ul>${past.length ? `<h4>${T`Bijām`}</h4><ul>${past.map((x) => row(x, true)).join("")}</ul>` : ""}`;
      const show = (on) => (pop.hidden = !on);
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        show(true);
      });
      for (const ev of ["pointerup", "pointercancel", "pointerleave"]) btn.addEventListener(ev, () => show(false));
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
      statusBox.append(btn, pop);
    }
    statusBox.hidden = !statusBox.children.length;
    // the artifacts found so far: small pictures; held down, one says what it does
    const head = document.createElement("p");
    head.className = "bay-title";
    head.textContent = T`Artefakti`;
    els.shipList.appendChild(head);
    const row = document.createElement("div");
    row.className = "art-slots";
    els.shipList.appendChild(row);
    // the black skulls from the pirate bases: just counted for now
    const skulls = progress.skulls || 0;
    const tip = document.createElement("p");
    tip.className = "art-tip";
    tip.hidden = true;
    els.shipList.appendChild(tip);
    const found = Object.keys(L.ARTIFACTS).filter((id) => progress.artifacts[id]);
    // the door: the first three found, and how many
    $("garageArtPic").innerHTML = found.slice(0, 3).map((id) => {
      const img = L.artifactImg(id, artLevel(id));
      return img ? `<img alt="" src="${img}" />` : `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${L.ARTIFACTS[id].icon || "i-crystal"}"/></svg>`;
    }).join("") || `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-crystal"/></svg>`;
    $("garageArtSum").textContent = found.length ? T`${found.length} atrasti` : T`vēl nav`;
    if (!found.length) {
      const note = document.createElement("p");
      note.className = "art-none";
      note.textContent = T`Vēl neviena. Artefakti slēpjas dārgumu lādēs.`;
      row.appendChild(note);
    }
    const hideTip = () => {
      tip.hidden = true;
      for (const x of row.querySelectorAll(".on")) x.classList.remove("on");
    };
    for (const id of found) {
      const a = L.ARTIFACTS[id];
      const lv = artLevel(id);
      const img = L.artifactImg(id, lv);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "art-slot";
      b.style.setProperty("--artifact", a.color);
      b.innerHTML = `${img ? `<img alt="" src="${img}" draggable="false" />` : `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${a.icon || "i-crystal"}"/></svg>`}${L.artifactMax(id) > 1 ? `<b>${lv}</b>` : ""}`;
      const name = L.artifactMax(id) > 1 ? T`${a.name} · ${lv}. līm.` : a.name;
      b.setAttribute("aria-label", `${name}: ${a.blurb(lv)}`);
      const showTip = () => {
        hideTip();
        b.classList.add("on");
        tip.innerHTML = "<b></b><span></span>";
        tip.querySelector("b").textContent = name;
        tip.querySelector("span").textContent = a.blurb(lv);
        tip.hidden = false;
        // over the held artifact, kept inside the card
        // positions in the card's own pixels (fitSheet may have zoomed it)
        const box = els.shipList.getBoundingClientRect();
        const r = b.getBoundingClientRect();
        const z = box.width / els.shipList.offsetWidth || 1;
        const w = tip.offsetWidth;
        const mid = (r.left - box.left + r.width / 2) / z;
        const left = Math.max(0, Math.min(els.shipList.offsetWidth - w, mid - w / 2));
        tip.style.left = `${left}px`;
        tip.style.top = `${(r.top - box.top) / z - tip.offsetHeight - 10}px`;
        tip.style.setProperty("--arrow", `${mid - left}px`);
      };
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        showTip();
      });
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, hideTip);
      b.addEventListener("focus", showTip);
      b.addEventListener("blur", hideTip);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      row.appendChild(b);
    }
    if (skulls) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "art-slot skull";
      b.style.setProperty("--artifact", "#8a7bb0");
      b.innerHTML = `<img alt="" src="${BLACK_SKULL}" /><b>${skulls}</b>`;
      const say = T`Melnie galvaskausi: ${skulls}. Pa vienam no katras iekarotas pirātu bāzes. Kam tie vajadzīgi? Vēl nav zināms.`;
      b.setAttribute("aria-label", say);
      const show = () => {
        hideTip();
        b.classList.add("on");
        tip.innerHTML = "<b></b><span></span>";
        tip.querySelector("b").textContent = T`Melnie galvaskausi`;
        tip.querySelector("span").textContent = say;
        tip.hidden = false;
        const box = els.shipList.getBoundingClientRect();
        const r = b.getBoundingClientRect();
        const z = box.width / els.shipList.offsetWidth || 1;
        const w = tip.offsetWidth;
        const mid = (r.left - box.left + r.width / 2) / z;
        const left = Math.max(0, Math.min(els.shipList.offsetWidth - w, mid - w / 2));
        tip.style.left = `${left}px`;
        tip.style.top = `${(r.top - box.top) / z - tip.offsetHeight - 10}px`;
        tip.style.setProperty("--arrow", `${mid - left}px`);
      };
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        show();
      });
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, hideTip);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      row.querySelector(".art-none")?.remove();
      row.appendChild(b);
    }
  }

  // ---------- the mine window ----------

  let mineSector = null;

  /** The mine of a sector: every shaft, its clock and how much ore is left. */
  function openMineSheet(sector) {
    mineSector = sector;
    renderMineSheet();
    els.mineSheet.hidden = false;
    sound.duck(true);
    // the keeper: a hello the first time; a call when the crystal is spent
    if (!progress.seen["scene:keeperHello"]) playScene("keeperHello", { once: true });
    else if (mineInfo(sector).charge <= 0) playScene("keeperEmpty");
  }

  function renderMineSheet() {
    const sector = mineSector;
    const info = mineInfo(sector);
    const empty = info.charge <= 0;
    els.mineTitle.textContent = T`Raktuves · ${sector + 1}. sektors`;
    // the crystal in the middle: how much charge it still has
    els.mineCrystal.classList.toggle("empty", empty);
    els.mineCrystal.style.setProperty("--charge", String(info.charge / info.full));
    els.mineCharge.textContent = `${info.charge}/${info.full}`;
    // the keeper: asleep over his coffee while no shaft is ready, waving us over when the crystal is out
    const anyReady = info.spots.some((sp) => sp.left > 0 && sp.readyIn <= 0);
    const face = empty ? "stop" : anyReady ? "coffee" : "sleep";
    els.mineKeeper.src = STORY.CAST.keeper.poses[face];
    els.mineRefill.hidden = !empty;
    // (none in the hold: where one comes from, said on the button itself)
    els.mineRefill.textContent = progress.crystals > 0 ? T`Ielikt jaunu kristālu` : T`Jauns kristāls: tikai kristālu alā (5. sektors)`;
    els.mineRefill.disabled = progress.crystals <= 0;
    els.mineList.innerHTML = "";
    for (const sp of info.spots) {
      const card = document.createElement("article");
      const dry = sp.left <= 0;
      const ready = !dry && sp.readyIn <= 0;
      card.className = `shaft${dry ? " dry" : ""}${ready ? " ready" : ""}`;
      card.innerHTML = `<b></b><span class="shaft-state"></span><button type="button" class="btn"></button>`;
      card.querySelector("b").textContent = sp.name;
      card.querySelector(".shaft-state").textContent = dry ? T`Tukša` : ready ? T`Gatava` : sp.wait;
      const btn = card.querySelector("button");
      // a resting shaft can be hurried with diamonds: the less time is left, the cheaper
      const rush = !ready && !dry ? mineRushCost(sp.readyIn) : 0;
      btn.textContent = ready ? T`Rakt` : dry ? "—" : T`Paātrināt · ${rush} dim.`;
      btn.className = ready ? "btn primary" : "btn secondary";
      btn.disabled = dry || (!ready && progress.gems < rush);
      if (ready && progress.minesOwned) {
        // (the mines are ours: no digging, the shift's coins are simply collected)
        const pay = 150 + sector * 20 + Math.floor(Math.random() * 100);
        btn.textContent = T`Savākt +${pay}`;
        btn.addEventListener("click", () => {
          const key = mineKey(sector, sp.id);
          progress.coins += pay;
          progress.mineSpots[key] = Date.now() + mineWaitMs();
          progress.mineRuns[key] = (progress.mineRuns[key] || 0) + 1;
          progress.mineUsed[key] = (progress.mineUsed[key] || 0) + 1;
          saveProgress();
          updateWallet();
          sound.play("buy");
          renderMineSheet();
        });
      } else if (ready) {
        btn.addEventListener("click", () => {
          els.mineSheet.hidden = true;
          flyThenStartMine(sector, sp.id);
        });
      } else if (!dry) {
        btn.addEventListener("click", () => rushShaft(sector, sp.id));
        // or an ad: the wait halves
        const ad = document.createElement("button");
        ad.type = "button";
        ad.className = "btn primary shaft-ad";
        ad.textContent = T`▶ Uz pusi`;
        ad.addEventListener("click", async () => {
          if (!(await watchAd())) return;
          const key = mineKey(sector, sp.id);
          const left = Math.max(0, (progress.mineSpots[key] || 0) - Date.now());
          progress.mineSpots[key] = Date.now() + Math.floor(left / 2);
          saveProgress();
          sound.play("forge");
          renderMineSheet();
        });
        card.appendChild(ad);
      }
      els.mineList.appendChild(card);
    }
  }

  /** Hurrying a resting shaft: MINE_RUSH_GEMS for the whole wait, less as the wait runs down (at least 1). */
  const MINE_RUSH_GEMS = 30;
  const mineRushCost = (readyIn) => Math.max(1, Math.ceil((MINE_RUSH_GEMS * readyIn) / mineWaitMs()));
  function rushShaft(sector, spotId) {
    const key = mineKey(sector, spotId);
    const readyIn = Math.max(0, (progress.mineSpots[key] || 0) - Date.now());
    if (readyIn <= 0) return renderMineSheet();
    const cost = mineRushCost(readyIn);
    if (progress.gems < cost) return;
    progress.gems -= cost;
    progress.mineSpots[key] = 0;
    saveProgress();
    updateWallet();
    els.mapGem.textContent = String(progress.gems);
    sound.play("gem");
    renderMineSheet();
  }

  /** A new crystal: every shaft has all its runs again. */
  function refillCrystal() {
    const sector = mineSector;
    if (progress.crystals <= 0) return;
    progress.crystals -= 1;
    for (const spot of L.MINE_SPOTS) progress.mineUsed[mineKey(sector, spot.id)] = 0;
    saveProgress();
    sound.play("gem");
    renderMineSheet();
    playScene("keeperRefill", { once: true });
  }

  // ---------- sector shops, time capsules, treasure ----------

  const CAPSULE_SIZES = [100, 75, 50, 25];

  /** The capsule a level carries: the biggest one in the hold (or none). */
  function loadedCapsule() {
    return CAPSULE_SIZES.find((pct) => pct <= capsuleCap() && progress.capsules[pct] > 0) || null;
  }

  /** A capsule that just saved the level is used up: take it from the hold. */
  function checkCapsule() {
    if (!state || !state.capsuleFired) return;
    const pct = state.capsuleFired;
    state.capsuleFired = null;
    progress.capsules[pct] = Math.max(0, (progress.capsules[pct] || 0) - 1);
    saveProgress();
    sound.play("wave");
    view.callout(T`KAPSULA +${pct}%`, "gold");
    space.flare(0.8);
    feel.play("reveal");
    updateCapsuleSlot();
  }

  /**
   * The capsule's place in front of the time bar: the loaded capsule and,
   * on the bar, the part it will fill again when the time runs out. In a
   * level that takes no capsule the place is hidden; with none aboard it
   * stands empty, asking to be filled.
   */
  let capsuleSlotOn = false;
  function showCapsuleSlot(on) {
    capsuleSlotOn = on;
    updateCapsuleSlot();
    // once the merchant is known, Pablo points at the socket the first time
    // (only where there is a time bar: a room of moves has none)
    if (on && state.mode === "timed" && progress.seen.merchant && !progress.seen["hint:capsule"]) {
      setTimeout(() => {
        const slot = els.capsuleSlot;
        // (a room set up behind the map or the lobby waits: the hint keeps for a room really played)
        if (progress.seen["hint:capsule"] || state.status !== "playing" || !slot || !slot.offsetParent || !els.mapScreen.hidden || !els.lobbyScreen.hidden) return;
        progress.seen["hint:capsule"] = true;
        saveProgress();
        coachAt({ rect: slot.getBoundingClientRect(), label: state.capsule ? T`Laika kapsula!` : T`Ieliec kapsulu!` });
      }, 2200);
    }
  }
  function updateCapsuleSlot() {
    const timed = Boolean(state && state.mode === "timed");
    const pct = timed ? state.capsule : null;
    els.capsuleSlot.hidden = !(timed && capsuleSlotOn);
    els.capsuleSlot.classList.toggle("empty", !pct);
    els.capsuleImg.src = CAPSULE_IMG[pct] || CAPSULE_IMG[25];
    els.capsulePct.textContent = pct ? `+${pct}%` : "";
    els.timeReserve.hidden = !(pct && capsuleSlotOn);
    if (pct) els.timeReserve.style.width = `calc(${pct}% - 6px)`;
    if (pct) els.timeReserve.style.setProperty("--rp", pct);
  }

  /**
   * What the merchant says, and how he looks saying it. One line is picked
   * at random where there are several; {0} is filled in by the caller.
   */
  const MERCHANT = {
    hello: [
      ["offer", T`Sveicināti manā stacijā! Viss, ko redzi, ir pārdošanā. Arī es, ja cena ir pareizā.`],
    ],
    again: [
      ["offer", T`Atkal tu! Mans mīļākais klients. Vienīgais, bet tomēr.`],
      ["sly", T`Monētas līdzi? Lieliski. Man tieši pietrūkst.`],
      ["offer", T`Ienāc, ienāc! Cenas šodien ir godīgas. Gandrīz.`],
    ],
    outpost: [
      ["sly", T`Arī šeit esmu es. Es esmu visur, kur ir monētas.`],
      ["offer", T`Slazds salauzts, veikals atvērts. Tā ir uzņēmējdarbība.`],
    ],
    rainbow: ["excited", T`Varavīksnes! Piepildīšu tev visu krātuvi, līdz malām.`],
    nova: ["excited", T`Nova. Tikai neturi to rokās, kad tā sāk spīdēt.`],
    capsule: ["offer", T`Laika kapsula. Kad laiks beidzas, tā tev nopērk vēl mazliet. Ļoti izdevīgi.`],
    map: ["sly", T`Šī karte? Ak, tā ved uz kaut ko… vērtīgu. Laikam.`],
    ship: ["excited", T`Kuģis! Gandrīz jauns. Iepriekšējais īpašnieks to gandrīz nesasita.`],
    bought: [
      ["sly", T`Prieks ar tevi strādāt!`],
      ["excited", T`Lielisks pirkums! Es pats to nepirktu, bet tu jau neesi es.`],
      ["sly", T`Vēl kaut ko? Man ir laiks. Daudz laika.`],
    ],
    filled: ["excited", T`Krātuve pilna! Tagad tavs kuģis spīd kā svētku eglīte.`],
    poor: [
      ["meh", T`Bez monētām nav kauliņu. Tā saka mana vecmāmiņa. Viņa bija tosteris.`],
      ["meh", T`Monētas pietrūkst. Atnāc, kad būsi kādu pirātu aplaupījis.`],
    ],
    full: ["shock", T`Tavs kuģis jau ir pilns! Kur tu to liksi, kabatā?`],
    // the hello for a ship that comes in with (almost) nothing
    broke: [
      ["shock", T`Oi, oi! Man ir alerģija pret klientiem, kam nav naudas. Es viņus saožu pa gabalu.`],
      ["meh", T`Tukšas kabatas? Es to dzirdu no šejienes. Skan kā vējš.`],
    ],
    soldOut: ["meh", T`Izpārdots. Nāc vēlāk, kad atvedīs jaunu kravu.`],
    tooBig: ["shock", T`Šī kapsula tavam kuģim par lielu! Tagad tas ņem līdz +{0}%. Vispirms uzlabo kuģi.`],
    hike: ["sly", T`Hmm… Pagaidi. Šī karte… Es pārdomāju. Tagad tā maksā {0}. Un tā arī paliks, citu tādu tu neatradīsi.`],
    // sector 1's map was his gift; the next one he raises with a reminder of it
    gift: ["excited", T`Dārgumu karte? Ņem! Par velti! Dāvana jaunam klientam. Nākamās gan būs par naudu…`],
    hikeGift: ["sly", T`Ā, pag! Man liekas, ka es tev vienu jau iedevu par velti… Tā šitā būs {0}.`],
    hiked: ["meh", T`{0}. Ne monētu mazāk.`],
  };
  /** The bartender of "Violetā Varde" (a shadow until his portrait comes). */
  const BARTENDER = {
    again: [
      ["cheers", T`Laipni lūdzam "Violetajā Vardē"! Ko lejam?`],
      ["shake", T`Atkal jūs. Parastais? Mums visiem ir parastais.`],
      ["polish", T`Šeit neviens neko nejautā. Bet es dzirdu visu.`],
    ],
    rainbow: ["shake", T`Varavīksnes. Nepērc tās tukšā dūšā.`],
    nova: ["polish", T`Nova. Ārā, lūdzu. Ne pie letes.`],
    capsule: ["polish", T`Laika kapsula. Kad laiks iet uz beigām, tā palīdz. Parasti.`],
    map: ["polish", T`Karte no kāda, kurš rēķinu nesamaksāja. Ved uz lādi, tā viņš zvērēja.`],
    bought: [
      ["cheers", T`Pierakstīšu uz jūsu rēķina. Joks. Samaksāts.`],
      ["cheers", T`Lai noder. Un nestāsti, kur nopirki.`],
    ],
    filled: ["shake", T`Pilns. Kā mans bārs piektdienās.`],
    poor: [["polish", T`Bez monētām te tikai ūdens. Un arī tas nav par velti.`]],
    full: ["polish", T`Vairāk nesaies. Tavs kuģis nav bārs.`],
    soldOut: ["polish", T`Beidzies. Nāc vēlāk.`],
    tooBig: ["polish", T`Par lielu tavam kuģim. Līdz +{0}%, ne vairāk.`],
    hike: ["polish", "{0}"],
    hiked: ["polish", "{0}"],
  };
  let voice = null; // the lines of whoever stands behind the counter
  let voiceCast = "merchant";
  const pick = (x) => (Array.isArray(x[0]) ? x[Math.floor(Math.random() * x.length)] : x);

  /** The merchant says something: his face changes with it. */
  function merchantSays([pose, text], value) {
    stationSay = { pose, text: value === undefined ? text : text.replace("{0}", value) };
  }

  const ITEM_TEXT = {
    special: (it) => [STOCK_NAME[it.type], T`Speciālā bumba kuģa krātuvei.`],
    capsule: (it) => [T`Laika kapsula ${it.pct}%`, T`Kad laiks beidzas, piepilda joslu par ${it.pct}%. Viena kapsula uz līmeni.`],
    map: () => [T`Dārgumu karte`, T`Atklāj slepenu ceļu šajā sektorā.`],
    oldMap: (it) => [T`Vecā karte ${it.n}`, T`Ved pie vecas, vēl neizraktas lādes šajā sektorā.`],
    ship: (it) => {
      const sh = SHIPS.find((x) => x.id === it.ship);
      const h = shipHold(sh);
      const hold = STOCK_TYPES.filter((t) => h[t]).map((t) => `${h[t]} ${h[t] > 1 ? STOCK_PLURAL[t] : STOCK_NAME[t]}`);
      return [sh.name, T`${sh.blurb} Krātuve: ${hold.join(", ")}.`];
    },
  };
  const ITEM_ICON = { special: "g-rainbow", capsule: "i-capsule", map: "i-map", oldMap: "i-map" };

  /**
   * The new ships' own balls: once a ship that carries one is ours, its ball
   * is on the shelves of every shop and outpost after that (a price that
   * suits its punch).
   */
  // (black balls are the Black Devourer's alone: never on a shelf)
  const SHIP_BALL_PRICE = { fire: 240, tblast: 260, white: 280, blast: 320, chain: 380 };
  function shipBallItems() {
    const types = new Set();
    for (const id of progress.ships) {
      const sh = SHIPS.find((x) => x.id === id);
      for (const [t, n] of Object.entries(sh?.hold || {})) if (n > 0 && SHIP_BALL_PRICE[t]) types.add(t);
    }
    return [...types].map((type) => ({ id: `ship-${type}`, kind: "special", type, qty: 1, price: SHIP_BALL_PRICE[type] }));
  }

  /**
   * A place that sells things: a sector shop (an extra off the route) or the
   * outpost a broken trap turns into. Returns its shelf: items, how many of
   * each are sold, and how to record a sale.
   */
  function stationOf(id) {
    const st = limitSpecials(id, plainStationOf(id));
    // (a friend of the police: a tenth off everything)
    if (hasStatus("police")) st.items = st.items.map((it) => (it.price ? { ...it, price: Math.round(it.price * 0.9) } : it));
    if (hasStatus("oligarch")) st.items = st.items.map((it) => (it.price ? { ...it, price: Math.round(it.price * 0.9) } : it));
    return st;
  }
  /**
   * The balls on a shelf: not every place sells every kind. Each shop, outpost
   * and bar keeps its own two or three kinds (always the same for that place),
   * a few of each (SPECIAL_SHELF); sold out, they come back SPECIAL_RESTOCK_MIN
   * minutes after the first sale. Somewhere, every kind is for sale: one has to
   * fly round and look. (The first sector, where we learn, sells everything.)
   */
  const SPECIAL_SHELF = 3;
  const SPECIAL_RESTOCK_MIN = 30;
  const shelfHash = (str) => {
    let h = 2166136261;
    for (let k = 0; k < str.length; k++) h = Math.imul(h ^ str.charCodeAt(k), 16777619);
    return h >>> 0;
  };
  function specialShelf(id) {
    progress.specialShelves = progress.specialShelves || {};
    let shelf = progress.specialShelves[id];
    if (!shelf || (shelf.at && Date.now() - shelf.at >= SPECIAL_RESTOCK_MIN * 60000)) shelf = progress.specialShelves[id] = { at: null, bought: {} };
    return shelf;
  }
  function limitSpecials(id, st) {
    const specials = st.items.filter((it) => it.kind === "special");
    if (!specials.length) return st;
    const sector = L.parseStop(id)?.sector || 0;
    const types = [...new Set(specials.map((it) => it.type))];
    const keep = sector === 0 || types.length <= 2 ? new Set(types) : new Set([...types].sort((a, b) => shelfHash(`${id}|${a}`) - shelfHash(`${id}|${b}`)).slice(0, 2 + (shelfHash(id) % 2)));
    const shelf = specialShelf(id);
    const sold = st.sold;
    const sell = st.sell;
    return {
      ...st,
      items: st.items.filter((it) => it.kind !== "special" || keep.has(it.type)).map((it) => (it.kind === "special" ? { ...it, qty: SPECIAL_SHELF, shelf: true } : it)),
      sold: (it) => (it.shelf ? shelf.bought[it.id] || 0 : sold(it)),
      sell: (it, n = 1) => {
        if (!it.shelf) return sell(it);
        if (!shelf.at) shelf.at = Date.now();
        shelf.bought[it.id] = (shelf.bought[it.id] || 0) + n;
      },
      note: st.note || (shelf.at ? T`Bumbas atkal būs pēc ${formatWait(shelf.at + SPECIAL_RESTOCK_MIN * 60000 - Date.now())}.` : ""),
    };
  }
  function plainStationOf(id) {
    const p = L.parseStop(id);
    if (p.kind === "trap" && L.BARS[id]) {
      // a bar: what an outpost sells, and the sector's treasure map
      const shelf = outpostShelf(id);
      const hold = poolCap(); // (any of our ships)
      const { secret } = L.extrasFor(p.sector, progress.routes);
      const items = [...L.outpostItems(p.sector), ...shipBallItems()].filter((it) => it.kind !== "special" || hold[it.type] > 0);
      if (secret) items.push({ id: "map", kind: "map", qty: 1, price: BAR_MAP_PRICE });
      return {
        title: L.BARS[id].name,
        kicker: T`Bārs`,
        voice: "bartender",
        items,
        sold: (it) => (it.kind === "map" ? progress.bought[`${id}:map`] || 0 : shelf.bought[it.id] || 0),
        sell: (it) => {
          if (it.kind === "map") return (progress.bought[`${id}:map`] = 1);
          if (!shelf.at) shelf.at = Date.now();
          shelf.bought[it.id] = (shelf.bought[it.id] || 0) + 1;
        },
        note: shelf.at
          ? T`Plaukti atjaunosies pēc ${formatWait(shelf.at + L.OUTPOST.restockMinutes * 60000 - Date.now())}.`
          : T`Plaukti atjaunojas ${L.OUTPOST.restockMinutes} min pēc pirmā pirkuma.`,
        secret,
        retry: null,
      };
    }
    if (p.kind === "trap" || p.kind === "crackBoss") {
      const shelf = outpostShelf(id);
      const hold = poolCap(); // (any of our ships)
      return {
        title: T`Priekšpostenis`,
        kicker: p.kind === "crackBoss" ? T`Kur bija plaisa` : T`Uzlauzts slazds`,
        // a ship that cannot carry a kind of special never sees it offered
        items: [...L.outpostItems(p.sector), ...shipBallItems()].filter((it) => it.kind !== "special" || hold[it.type] > 0),
        sold: (it) => shelf.bought[it.id] || 0,
        sell: (it) => {
          if (!shelf.at) shelf.at = Date.now();
          shelf.bought[it.id] = (shelf.bought[it.id] || 0) + 1;
        },
        note: shelf.at
          ? T`Plaukti atjaunosies pēc ${formatWait(shelf.at + L.OUTPOST.restockMinutes * 60000 - Date.now())}.`
          : T`Plaukti atjaunojas ${L.OUTPOST.restockMinutes} min pēc pirmā pirkuma.`,
        secret: null,
        // a trap with a wreck can be tried again in one go (no word about why)
        retry: p.kind === "trap" && L.wreckFor(id) && !progress.wrecks[id] ? id : null,
      };
    }
    const { shop, secret } = L.extrasFor(p.sector, progress.routes);
    const hiked = (it) => it.hike && progress.hikes[`${id}:${it.id}`];
    return {
      title: T`Tirgotāja stacija`,
      kicker: T`Veikals`,
      // the merchant's trick: once he has changed his mind, the price stays up
      items: [...shop.items.map((it) => (hiked(it) ? { ...it, price: it.hike, hiked: true } : it)), ...shipBallItems().filter((x) => !shop.items.some((it) => it.kind === "special" && it.type === x.type))],
      sold: (it) => (it.kind === "ship" && progress.ships.includes(it.ship) ? 1 : progress.bought[`${id}:${it.id}`] || 0),
      sell: (it) => (progress.bought[`${id}:${it.id}`] = (progress.bought[`${id}:${it.id}`] || 0) + 1),
      note: "",
      secret,
    };
  }

  /** An outpost's shelf; a new period (full shelf) starts once the old one has run out. */
  function outpostShelf(id) {
    const period = L.OUTPOST.restockMinutes * 60000;
    let shelf = progress.outposts[id];
    if (!shelf || (shelf.at && Date.now() - shelf.at >= period)) shelf = progress.outposts[id] = { at: null, bought: {} };
    return shelf;
  }

  function openStation(id, first = false) {
    // the first shop after the diamonds were stolen: the merchant asks where they are
    if (progress.diamondsAskDue && !stationOf(id).voice) {
      delete progress.diamondsAskDue;
      saveProgress();
      return void playScene("diamondsAsked", { once: true }).then(() => openStation(id, first));
    }
    stationId = id;
    const st = stationOf(id);
    const outpost = L.parseStop(id).kind === "trap" || L.parseStop(id).kind === "crackBoss";
    // (the merchant has fled: the bartender keeps all his shops now)
    const sv = st.voice || (progress.merchantGone ? "bartender" : null);
    voice = sv === "bartender" ? BARTENDER : MERCHANT;
    voiceCast = sv || "merchant";
    // a hello: the first visit ever gets the full introduction
    // the raised price is his hello only while the item is still on the shelf
    const hiked = st.items.find((it) => it.hiked && st.sold(it) < it.qty);
    const cheapest = Math.min(...st.items.filter((it) => it.kind === "special" || st.sold(it) < it.qty).map((it) => it.price));
    if (!sv && progress.coins < cheapest) merchantSays(pick(MERCHANT.broke));
    else if (hiked && !sv) merchantSays(MERCHANT.hiked, hiked.price);
    else if (!sv && st.items.some((it) => it.kind === "map" && !it.price && st.sold(it) < it.qty)) merchantSays(MERCHANT.gift);
    else if (sv) merchantSays(pick(voice.again));
    else if (!progress.seen.merchant) merchantSays(MERCHANT.hello[0]);
    else merchantSays(pick(outpost ? MERCHANT.outpost : MERCHANT.again));
    if (!sv) progress.seen.merchant = true;
    els.stationKicker.textContent = first ? T`Atklāts!` : st.kicker;
    els.stationTitle.textContent = st.title;
    renderStation();
    els.stationSheet.hidden = false;
    sound.duck(true);
    if (first) sound.play("forge");
    setTimeout(() => !els.stationSheet.hidden && merchantDeals(), 700);
  }
  let stationId = null;
  /** A treasure map just bought: its trail is shown when the shop is left. */
  let mapAfterShop = null;

  /**
   * Leaving a shop: a map just bought shows its trail; a map left on the shelf
   * makes Pablo insist (and Bruce remind him, when the purse is short).
   */
  function leaveStation() {
    els.stationSheet.hidden = true;
    sound.duck(overlayOpen());
    if (mapAfterShop) {
      const { reveal, n, old } = mapAfterShop;
      mapAfterShop = null;
      mapFx.reveal = reveal;
      if (old) return openMap({ title: T`Vecā karte!`, lines: [[T`Vecā lāde`, T`atzīmēta kartē`, "perfect"]] });
      openMap({ title: T`Dārgumu karte!`, lines: [[T`Slepenais ceļš`, n ? T`atzarojas pie ${n}. līmeņa` : T`atzarojas no ceļa nedaudz tālāk`, "perfect"], [T`Galā`, T`dārgumu lāde`]] });
      return;
    }
    const st = stationId && stationOf(stationId);
    const map = st && st.secret && !progress.secrets[st.secret.id] && st.items.find((it) => it.kind === "map" && st.sold(it) < it.qty);
    if (map) playScene(progress.coins < map.price ? "mapLeavePoor" : "mapLeave");
  }
  /** What the merchant just said (shown until the station is closed). */
  let stationSay = { pose: "offer", text: "" };

  /** How many specials of a kind a fill would add now: up to the hold's room, as many as the coins pay for. */
  /**
   * Where a bought special goes: the ship we fly, if it carries that kind and
   * has room; otherwise another of our ships that does (its own arsenal).
   * Returns { ship, room } (ship null: none of ours carries it).
   */
  function specialHome(type) {
    // (one pool for all our ships: room up to the biggest hold among them; it is
    // "ours" if the ship flown now uses the kind, else the first of ours that does)
    const room = Math.max(0, (poolCap()[type] || 0) - (progress.stock[type] || 0));
    if ((carry()[type] || 0) > 0) return { ship: progress.ship, room };
    const any = progress.ships.find((id) => (shipHold(SHIPS.find((x) => x.id === id) || { hold: {} })[type] || 0) > 0);
    return { ship: any || null, room: any ? room : 0 };
  }
  /** Put n specials into the pool (every ship that uses the kind can take them). */
  function stowSpecial(type, n) {
    progress.stock[type] = (progress.stock[type] || 0) + n;
  }
  const shipName = (id) => (SHIPS.find((x) => x.id === id) || {}).name || "";
  function fillCount(it) {
    const { room, ship } = specialHome(it.type);
    const st = stationId ? stationOf(stationId) : null;
    const left = st ? Math.max(0, it.qty - st.sold(it)) : Infinity;
    return { room, ship, n: Math.min(room, left, Math.floor(progress.coins / it.price)) };
  }

  function renderStation() {
    const st = stationOf(stationId);
    els.stationCoins.textContent = String(progress.coins);
    els.stationNote.textContent = st.note;
    els.stationNote.hidden = !st.note;
    els.stationRetry.hidden = !st.retry;
    // (its trap's depths still shut: the button glimmers a little)
    els.stationRetry.classList.toggle("glimmer", Boolean(st.retry && L.wreckFor(st.retry) && !progress.wrecks[st.retry]));
    // the merchant and his last word (a new word pops)
    const poses = STORY.CAST[voiceCast].poses;
    const face = poses[stationSay.pose] || Object.values(poses)[0];
    if (els.merchantFace.dataset.src !== face) {
      els.merchantFace.dataset.src = face;
      els.merchantFace.src = face;
    }
    if (els.stationSay.textContent !== stationSay.text) {
      els.stationSay.textContent = stationSay.text;
      for (const el of [els.stationSay, els.merchantFace]) {
        el.classList.remove("pop");
        void el.offsetWidth;
        el.classList.add("pop");
      }
    }
    els.stationList.innerHTML = "";
    // a kind of ball sold out here: an ad fills the shelves again
    if (st.items.some((it) => it.shelf && st.sold(it) >= it.qty)) {
      const ad = document.createElement("button");
      ad.type = "button";
      ad.className = "btn primary station-ad";
      ad.textContent = T`▶ Atjaunot plauktus`;
      ad.addEventListener("click", async () => {
        if (!(await watchAd())) return;
        if (progress.specialShelves) delete progress.specialShelves[stationId];
        if (progress.outposts) delete progress.outposts[stationId];
        saveProgress();
        sound.play("forge");
        renderStation();
      });
      els.stationList.appendChild(ad);
    }
    // the treasure map always on top, so it is never missed
    for (const it of [...st.items].sort((a, b) => (b.kind === "map" || b.kind === "oldMap") - (a.kind === "map" || a.kind === "oldMap"))) {
      const fill = it.kind === "special"; // specials: he fills the hold, as many as fit and as are left on the shelf
      const left = it.qty - st.sold(it);
      const [name, blurb] = ITEM_TEXT[it.kind](it);
      const card = document.createElement("article");
      card.className = `ship-card station-item item-${it.kind}${it.type ? ` type-${it.type}` : ""}${(it.kind === "map" || it.kind === "oldMap") && left > 0 ? " wanted-map" : ""}`;
      const pic = it.kind === "ship" ? `<img class="ship-pic ship-art" alt="" src="${shipArt(it.ship)}" />` : it.kind === "capsule" ? `<img class="ship-pic item-pic" alt="" src="${CAPSULE_IMG[it.pct]}" />` : `<svg class="ship-pic item-pic" viewBox="0 0 24 24" aria-hidden="true"><use href="#${it.kind === "special" ? BAY_ICON[it.type] : ITEM_ICON[it.kind]}"/></svg>`;
      // a tile: what it is is told by the merchant when it is tapped
      card.innerHTML = `${pic}<h3></h3><p class="ship-hold"></p><button type="button" class="btn primary"></button>`;
      card.querySelector("h3").textContent = name;
      card.title = blurb;
      // (a special for another of our ships: it says where it goes)
      const home = fill ? specialHome(it.type) : null;
      const owned = it.kind === "capsule" ? T`Kuģī: ${progress.capsules[it.pct] || 0}` : fill ? T`Krātuvē: ${progress.stock[it.type] || 0}/${poolCap()[it.type] || 0}` : "";
      card.querySelector(".ship-hold").textContent = T`${left > 0 ? T`Atlicis: ${left}` : T`Izpārdots`}${owned ? ` · ${owned}` : ""}`;
      const btn = card.querySelector("button");
      const { room, n } = fill ? fillCount(it) : { room: 1, n: 1 };
      if (left <= 0) {
        btn.textContent = it.kind === "map" || it.kind === "oldMap" ? T`Nopirkta` : it.kind === "ship" ? T`Tavs` : T`Izpārdots`;
        btn.className = "btn secondary";
        btn.disabled = true;
      } else if (fill && room === 0) {
        btn.textContent = T`Krātuve pilna`;
        btn.className = "btn secondary";
      } else if (fill) {
        btn.textContent = n > 0 ? T`Piepildīt +${n} · ${n * it.price}` : T`Pa ${it.price} gabalā`;
        if (n === 0) btn.className = "btn secondary";
      } else if (it.kind === "capsule" && it.pct > capsuleCap()) {
        btn.textContent = T`Vajag uzlabojumu`;
        btn.className = "btn secondary";
      } else {
        btn.textContent = !it.price && !it.gems ? T`Paņemt · dāvana` : T`Pirkt · ${it.price}${it.gems ? T` + ${it.gems} dim.` : ""}`;
        if (progress.coins < it.price || progress.gems < (it.gems || 0)) btn.className = "btn secondary";
      }
      // every button answers: a sale, or a word from him about why not
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        buyItem(it);
      });
      // a tap on the item itself: he tells about it
      card.addEventListener("click", () => {
        merchantSays(it.kind === "map" && !it.price && !st.voice ? MERCHANT.gift : voice[it.kind === "special" ? it.type : it.kind] || voice.bought[0]);
        sound.play("ui");
        renderStation();
      });
      els.stationList.appendChild(card);
    }
    fitSheet(els.stationSheet);
  }

  function buyItem(it) {
    const st = stationOf(stationId);
    const say = (line, value) => (merchantSays(line, value), renderStation());
    if (it.kind === "special") {
      // he fills the hold: as many as fit and as the coins pay for
      const { room, n, ship } = fillCount(it);
      if (!ship) return sound.play("refuse"), say(voice.full);
      if (room === 0) return sound.play("refuse"), say(voice.full);
      if (n === 0) return sound.play("refuse"), say(pick(voice.poor));
      if (st.sold(it) >= it.qty) return sound.play("refuse"), say(voice.soldOut);
      stowSpecial(it.type, n, ship);
      st.sell(it, n);
      progress.coins -= n * it.price;
      saveProgress();
      updateWallet();
      updateBank();
      sound.play("buy");
      // (bought for another of our ships: it goes into that one's arsenal)
      if (ship !== progress.ship) setMessage(T`${STOCK_NAME[it.type]} aizgāja uz arsenālu: ${shipName(ship)}.`, "good");
      return say(n === room ? voice.filled : pick(voice.bought));
    }
    if (st.sold(it) >= it.qty) return say(voice.soldOut);
    // a capsule bigger than the ship takes (the light ship's upgrades open the bigger ones)
    if (it.kind === "capsule" && it.pct > capsuleCap()) return sound.play("refuse"), say(voice.tooBig, capsuleCap());
    if (progress.coins < it.price || progress.gems < (it.gems || 0)) return sound.play("refuse"), say(pick(voice.poor));
    if (it.kind === "ship") {
      progress.coins -= it.price;
      progress.gems -= it.gems || 0;
      st.sell(it);
      getShip(it.ship);
      sound.play("levelUp");
      return say(pick(voice.bought));
    }
    const hikeKey = `${stationId}:${it.id}`;
    if (it.hike && !progress.hikes[hikeKey]) {
      // the coins are on the counter, and the merchant changes his mind
      progress.hikes[hikeKey] = true;
      saveProgress();
      sound.play("refuse");
      return say(progress.secrets["0:x"] ? MERCHANT.hikeGift : MERCHANT.hike, it.hike);
    }
    if (it.kind === "capsule") {
      progress.capsules[it.pct] = (progress.capsules[it.pct] || 0) + 1;
    } else if (it.kind === "map" && st.secret) {
      progress.secrets[st.secret.id] = true;
    }
    progress.coins -= it.price;
    st.sell(it);
    saveProgress();
    updateWallet();
    updateBank();
    sound.play("buy");
    if (it.kind === "oldMap") {
      // an old map: its chest shows once we leave the shop
      mapAfterShop = { reveal: [L.OLD_CHESTS[it.n - 1].id], n: null, old: true };
    }
    if (it.kind === "map" && st.secret) {
      // we stay in the shop; once we leave it, the camera flies to the treasure trail
      sound.play("forge");
      const n = L.levelNumber(st.secret.from, progress.routes); // (may still be undecided)
      mapAfterShop = { reveal: [...st.secret.levels, st.secret.chest], n };
    }
    say(pick(voice.bought));
  }

  /** The chest at the end of a secret road: its room opens (once the chest is open it stays open). */
  function openChest(id) {
    if (progress.done[id]) return;
    closeMap();
    startChestRoom(id);
  }

  // ---------- the light realm (behind a sector's light portal) ----------

  /** A white flash: the ship jumps. Resolves at its brightest, when the screens swap. */
  function teleportFlash() {
    sound.play("perfect");
    els.teleport.hidden = false;
    els.teleport.classList.remove("go");
    void els.teleport.offsetWidth;
    els.teleport.classList.add("go");
    setTimeout(() => (els.teleport.hidden = true), 1300);
    return new Promise((done) => setTimeout(done, 560));
  }

  /** Through the portal: the ship lands in the sector's light realm. */
  function enterRealm(s) {
    teleportFlash().then(() => {
      closeMap();
      openRealm(s);
    });
  }

  /** Back through the portal to the star map. */
  function leaveRealm() {
    mark("leaveRealm");
    teleportFlash().then(() => {
      realmSector = null;
      els.realmScreen.hidden = true;
      document.body.classList.remove("realm-open");
      openMap();
    });
  }

  const REALM_SPOT = "assets/map/light-spot.webp";
  const REALM_GOLD = "assets/map/light-gold.webp";
  /** Where each location sits: on a ring, from the bottom round, and the golden room in the middle. */
  function realmSpots(count) {
    const cx = 180, cy = 250, r = count > 5 ? 150 : count > 3 ? 130 : 110;
    const ring = count - 1;
    const spots = Array.from({ length: ring }, (_, k) => {
      const a = Math.PI / 2 + (2 * Math.PI * k) / ring;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
    spots.push([cx, cy]);
    return { spots, cx, cy, r };
  }

  function openRealm(s) {
    mark(`realm ${s}`);
    if (caveOpen) return openCave();
    realmSector = s;
    closeSheets();
    closeMap();
    const realm = L.lightRealm(s);
    const done = progress.portals[s] === "done" ? realm.count : Math.min(progress.realm[s] || 0, realm.count - 1);
    const { spots, cx, cy, r } = realmSpots(realm.count);
    const svg = els.realmMap;
    svg.innerHTML = "";
    const ns = "http://www.w3.org/2000/svg";
    const el = (tag, attrs, parent = svg) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      parent.appendChild(n);
      return n;
    };
    // the circles of light: the road ring, and slow halos around it
    el("circle", { cx, cy, r: r + 34, class: "realm-halo" });
    el("circle", { cx, cy, r: r - 46, class: "realm-halo inner" });
    for (let k = 0; k < 12; k++) {
      const a = (Math.PI * 2 * k) / 12;
      el("line", { x1: cx + 30 * Math.cos(a), y1: cy + 30 * Math.sin(a), x2: cx + (r - 20) * Math.cos(a), y2: cy + (r - 20) * Math.sin(a), class: "realm-ray" });
    }
    if (realm.count > 2) {
      el("circle", { cx, cy, r, class: "realm-road" });
      // the walked part of the ring shines
      if (done > 1) {
        const pts = spots.slice(0, Math.min(done, realm.count - 1));
        let d = `M ${pts[0][0]} ${pts[0][1]}`;
        for (const [x, y] of pts.slice(1)) d += ` A ${r} ${r} 0 0 1 ${x} ${y}`;
        el("path", { d, class: "realm-road walked" });
      }
      const last = spots[realm.count - 2];
      el("line", { x1: last[0], y1: last[1], x2: cx, y2: cy, class: `realm-spoke${done >= realm.count - 1 ? " walked" : ""}` });
    }
    realm.stops.forEach((id, k) => {
      const [x, y] = spots[k];
      const gold = k === realm.count - 1;
      const state = k < done ? "done" : k === done ? "next" : "locked";
      const g = el("g", { class: `realm-spot ${state}${gold ? " gold" : ""}`, transform: `translate(${x} ${y})` });
      el("circle", { r: gold ? 34 : 26, class: "spot-glow" }, g);
      // a crystal planet of light; in the middle the golden room, an ancient light gate
      const size = gold ? 64 : 46;
      el("image", { href: gold ? REALM_GOLD : REALM_SPOT, x: -size / 2, y: -size / 2, width: size, height: size, class: "spot-img" }, g);
      if (!gold) el("text", { class: "spot-no", y: 6 }, g).textContent = String(k + 1);
      if (state === "next") {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", gold ? T`Zelta istaba` : T`Gaismas vieta ${k + 1}`);
        g.dataset.light = id;
      }
    });
    els.realmCount.textContent = `${done}/${realm.count}`;
    els.realmHint.textContent = done >= realm.count ? T`Viss gaismas sektors iziets.` : done === realm.count - 1 ? T`Zelta istaba gaida centrā.` : T`Pieskaries mirdzošajai vietai.`;
    els.realmScreen.hidden = false;
    document.body.classList.add("realm-open");
    space.setPaused(false);
    sound.duck(true);
    applySector(s);
  }

  els.realmMap.addEventListener("click", (event) => {
    const spot = event.target.closest?.("[data-light]");
    if (!spot) return;
    const id = spot.dataset.light;
    els.realmScreen.hidden = true;
    document.body.classList.remove("realm-open");
    sound.duck(false);
    if (L.parseStop(id).of === "portal") startChestRoom(id);
    else startLight(id);
  });
  els.realmMap.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.dataset?.light) {
      event.preventDefault();
      event.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
  });

  // ---------- sector 5: Kais in the pirates' jail, his "cave" map, the crystal cave ----------

  const CAVE = L.CAVE_SECTOR;
  const JAIL = `${CAVE}:jc`;
  const CAVE_TRAP = `${CAVE}:kr`;
  const CAVE_DOOR = `${CAVE}:cv`;
  /** Hours until the cave's monsters are back after an expedition. */
  const CAVE_REGROW_HOURS = 3;
  let caveOpen = false; // the realm screen shows the cave (not a light realm)

  /** What stands beside the jail on the map once Kais is out: his trap, then the cave's mouth. */
  function caveSpot() {
    if (!progress.done[JAIL]) return null;
    if (!progress.done[CAVE_TRAP]) return { id: CAVE_TRAP, kind: "trap" };
    const c = caveState();
    return { id: CAVE_DOOR, kind: "cave", cleared: c.run >= L.CAVE_LEVELS };
  }
  /** The cave's expedition: levels won in it; once all are won it waits, then the monsters are back. */
  function caveState() {
    const c = (progress.cave = progress.cave || { run: 0, regrowAt: 0 });
    if (c.run >= L.CAVE_LEVELS && Date.now() >= c.regrowAt) {
      c.run = 0;
      saveProgress();
    }
    return c;
  }
  /**
   * Luck in the cave (1–3): good deeds keep it full. Gone pirate, it drops;
   * a mine left to the pirates for long, it drops.
   */
  function caveLuck() {
    let luck = 3;
    if (progress.pirateStatus) luck -= 1;
    if (progress.slowSiege) luck -= 1;
    return Math.max(1, luck);
  }
  /** Crystals an expedition brings: one for sure, each more by luck. */
  /** The cave's whole run gives one crystal: they are rare (the luck shows in the stars, not in more of them). */
  function caveCrystals() {
    return 1;
  }

  /** The jail beside the freed place: Kais begs, we agree; its bars are locks to break. */
  function enterJail() {
    if (progress.done[JAIL]) return openMap();
    if (progress.seen["scene:kaiJail"]) return startChestRoom(JAIL);
    openMap();
    playScene("kaiJail", { once: true }).then(() => {
      closeMap();
      startChestRoom(JAIL);
    });
  }
  /** Where his map leads: no cave, a trap; Kais takes everything (no fight), the crew laughs, the cave opens. */
  function springCaveTrap() {
    if (progress.done[CAVE_TRAP]) return openMap();
    // a mission, not a mugging: Kais springs his trap and we fight for our hold (lost, he takes everything)
    openMap();
    sound.play("pirates");
    playScene("kaiCaveTrap").then(() => {
      closeMap();
      startPirate(CAVE_TRAP);
    });
  }
  /** After the trap: the map rumbles, the ground opens, the cave is there; Kais is furious and gone. */
  async function caveOpens() {
    sound.play("rift");
    feel.play?.("screenCrack");
    els.mapScreen.classList.add("quake");
    setTimeout(() => els.mapScreen.classList.remove("quake"), 1400);
    await wait(900);
    await playScene("caveOpens", { once: true });
    mapFx.reveal = [CAVE_DOOR];
    // (we are right there: the ship stands at the cave's mouth)
    landAt(CAVE_DOOR);
    openMap();
  }

  /** Down into the cave (a dark map of its own, like a light realm). */
  function enterCave() {
    closeMap();
    openCave();
    if (!progress.seen["scene:caveFirst"]) playScene("caveFirst", { once: true });
  }
  const CAVE_SPOTS = [[90, 420], [250, 340], [110, 230], [240, 110]];
  function openCave() {
    caveOpen = true;
    realmSector = CAVE;
    closeSheets();
    closeMap();
    const c = caveState();
    const svg = els.realmMap;
    svg.innerHTML = "";
    const ns = "http://www.w3.org/2000/svg";
    const el = (tag, attrs, parent = svg) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      parent.appendChild(n);
      return n;
    };
    // a winding tunnel down through the dark, glints of crystal along it
    let d = `M ${CAVE_SPOTS[0][0]} 500`;
    for (const [x, y] of CAVE_SPOTS) d += ` L ${x} ${y}`;
    el("path", { d, class: "cave-tunnel" });
    for (let k = 0; k < 18; k++) el("circle", { cx: 20 + ((k * 137) % 320), cy: 30 + ((k * 89) % 450), r: 1.5 + (k % 3), class: "cave-glint" });
    for (let j = 1; j <= L.CAVE_LEVELS; j++) {
      const [x, y] = CAVE_SPOTS[j - 1];
      const id = `${CAVE}:d${j}`;
      const state = j <= c.run ? "done" : j === c.run + 1 ? "next" : "locked";
      const g = el("g", { class: `realm-spot cave-spot ${state}`, transform: `translate(${x} ${y})` });
      el("circle", { r: 26, class: "spot-glow" }, g);
      el("image", { href: "assets/balls/armor-crystal-1.webp", x: -24, y: -24, width: 48, height: 48, class: "spot-img" }, g);
      el("text", { class: "spot-no", y: 6 }, g).textContent = String(j);
      if (state === "next") {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", T`Alas vieta ${j}`);
        g.dataset.cave = id;
      }
    }
    document.getElementById("realmTitle").textContent = T`Kristālu ala`;
    els.realmCount.textContent = `${Math.min(c.run, L.CAVE_LEVELS)}/${L.CAVE_LEVELS}`;
    const hours = Math.max(1, Math.ceil((c.regrowAt - Date.now()) / 3600000));
    els.realmHint.textContent = c.run >= L.CAVE_LEVELS ? T`Ala iztīrīta. Pēc ${hours} h tur atkal kāds dzīvos.` : T`Veiksme ${"★".repeat(caveLuck())}${"☆".repeat(3 - caveLuck())} · pieskaries mirdzošajai vietai.`;
    els.realmScreen.classList.add("cave");
    els.realmScreen.hidden = false;
    document.body.classList.add("realm-open");
    space.setPaused(false);
    sound.duck(true);
    applySector(CAVE);
  }
  function leaveCave() {
    caveOpen = false;
    realmSector = null;
    els.realmScreen.classList.remove("cave");
    document.getElementById("realmTitle").textContent = T`Gaismas sektors`;
    els.realmScreen.hidden = true;
    document.body.classList.remove("realm-open");
    openMap();
  }
  els.realmMap.addEventListener("click", (event) => {
    const spot = event.target.closest?.("[data-cave]");
    if (!spot) return;
    els.realmScreen.hidden = true;
    document.body.classList.remove("realm-open");
    sound.duck(false);
    startLevel(spot.dataset.cave);
  });
  /** A cave level won or lost; the last one brings the crystals. */
  function settleCave(won, lines) {
    const p = L.parseStop(stopId);
    const c = caveState();
    if (!won) {
      saveProgress();
      return { title: T`Briesmonis vēl sargā alu`, lines: [...lines, [T`Mēģināt vēlreiz`, T`pieskaries vietai alā`]] };
    }
    c.run = Math.max(c.run, p.j);
    lines.push([T`Kristālu briesmonis`, T`uzvarēts`, "perfect"]);
    if (c.run >= L.CAVE_LEVELS) {
      const n = caveCrystals();
      progress.crystals = (progress.crystals || 0) + n;
      c.regrowAt = Date.now() + CAVE_REGROW_HOURS * 3600000;
      lines.push([T`Raktuvju kristāli`, `+${n}`, "perfect"], [T`Veiksme`, `${"★".repeat(caveLuck())}${"☆".repeat(3 - caveLuck())}`]);
      sound.play("chest");
    }
    saveProgress();
    updateWallet();
    return { title: c.run >= L.CAVE_LEVELS ? T`Ala iztīrīta!` : T`Briesmonis uzvarēts!`, lines };
  }

  /**
   * The Black Devourer becomes ours: the screen goes dark, black putty
   * spreads in the middle, the ship rises out of it, its violet light flares
   * up, and its name: ours.
   */
  function showBlackShip() {
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "black-reveal";
      box.innerHTML = `<i class="br-goo" aria-hidden="true"></i><img alt="" src="${SHIP_ART.black.art}" /><b></b><p></p>`;
      box.querySelector("b").textContent = T`Melnais Rījējs`;
      box.querySelector("p").textContent = T`ir mūsu!`;
      document.body.appendChild(box);
      sound.play("bossWall");
      setTimeout(() => sound.play("levelUp"), 1300);
      setTimeout(() => flashScreen(2), 1300);
      const close = () => {
        if (box.classList.contains("out")) return;
        box.classList.add("out");
        setTimeout(() => box.remove(), 500);
        done();
      };
      setTimeout(() => box.addEventListener("click", close), 900);
      setTimeout(close, 5200);
    });
  }

  /** Stars, the second light ship: shown big for a moment, glowing. */
  function showStarsShip() {
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "stars-reveal";
      box.innerHTML = `<img alt="" src="${SHIP_ART.stars.art}" /><p></p>`;
      box.querySelector("p").textContent = T`Andors`;
      document.body.appendChild(box);
      sound.play("levelUp");
      const close = () => {
        box.classList.add("out");
        setTimeout(() => box.remove(), 500);
        done();
      };
      box.addEventListener("click", close, { once: true });
      setTimeout(() => box.isConnected && !box.classList.contains("out") && close(), 3600);
    });
  }

  /** A light location: a bright, kind room. */
  function startLight(id) {
    const p = L.parseStop(id);
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    chestId = null;
    catchId = null;
    mineRun = null;
    wreckId = null;
    anomalyId = null;
    lightId = id;
    stopId = id;
    levelStartScore = 0;
    progress.lightTries = progress.lightTries || {};
    const def = L.lightLevel(id, progress.lightTries[id] || 0);
    begin(makeState({ ...def, stock: lendStock(), holdCap: carry(), ...shipSpecials() }));
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    els.board.classList.add("bright");
    document.body.classList.add("light-level");
    view.callout(T`GAISMAS SEKTORS`, "win");
    setMessage("", "");
  }

  /** After a light location: its gift, and the next location on the ring. */
  function settleLight(won, lines) {
    const id = lightId;
    const p = L.parseStop(id);
    if (!won) {
      progress.lightTries = progress.lightTries || {};
      progress.lightTries[id] = (progress.lightTries[id] || 0) + 1;
      saveProgress();
      return { title: T`Gaisma izdzisa`, lines: [...lines, [T`Mēģināt vēlreiz`, T`pieskaries vietai gaismas kartē`]] };
    }
    const first = (progress.realm[p.sector] || 0) < p.j;
    if (first) {
      const gift = L.lightLoot(p.sector);
      progress.realm[p.sector] = p.j;
      progress.coins += gift.coins;
      progress.gems += gift.gems;
      lines.push([T`Gaismas dāvana`, `+${gift.coins}`, "coin"]);
      lines.push([T`Gaismas dāvana`, `+${gift.gems}`, "gem"]);
    }
    saveProgress();
    updateWallet();
    return { title: T`Gaismas vieta iziet!`, lines };
  }

  const LOCK_WORD = { 2: "divas", 3: T`trīs`, 4: T`četras`, 5: "piecas" };

  /** The treasure chest room: break every lock before the bar (or the moves) runs out. */
  function startChestRoom(id) {
    mark(`chest ${id}`);
    const p = L.parseStop(id);
    mode = "timed";
    trapId = null;
    ambushId = null;
    pirateId = null;
    mineRun = null;
    catchId = null;
    wreckId = null;
    anomalyId = null;
    lightId = null;
    chestId = id;
    stopId = id;
    levelStartScore = 0;
    const def = L.chestRoom(id, progress.chestTries[id] || 0);
    begin(makeState({ ...def, stock: lendStock(), holdCap: carry(), ...shipSpecials() }));
    chestLocks = state.cells.map((c, i) => (c && c.type === "lock" ? i : -1)).filter((i) => i >= 0);
    // the golden room is part of the light realm: bright like its locations
    if (p.of === "portal") {
      els.board.classList.add("bright");
      document.body.classList.add("light-level");
    }
    progress.lastMode = "timed";
    saveProgress();
    applySector(p.sector);
    tutorial.active = false;
    timerStart = performance.now() + 2200;
    sound.play("forge");
    view.callout(p.of === "portal" ? T`ZELTA ISTABA` : p.of === "wreck" ? T`LĀDES ISTABA` : p.of === "stars" ? T`ZVAIGŽŅU LĀDE` : p.of === "heist" ? (def.mode === "timed" ? T`TRAUKSME!` : T`NOLIKTAVA`) : T`DĀRGUMU LĀDE`, "level");
    view.callout(T`SALAUZ ${def.locks} SLĒDZENES`, "combo", 700);
    document.body.classList.toggle("free-room", def.free);
    setMessage("", "");
  }

  /** What a chest holds: the secret road's chest or the one on the stranger's map. */
  function chestReward(id) {
    const r = plainChestReward(id);
    // (Āmurs pays what he promised: no pirate's cut on top)
    if (L.parseStop(id).of === "heist") return r;
    return { ...r, coins: (r.coins || 0) + treasureCut(r.coins || 0) };
  }
  function plainChestReward(id) {
    const p = L.parseStop(id);
    // a golden room also holds the light ship's next upgrade (from sector 2 on; sector 1's too
    // once a light ship is ours: a golden room opened on the way back)
    if (p.of === "portal") {
      const next = Math.min(L.artifactMax("lightCore"), artLevel("lightCore") + 1);
      const lit = progress.ships.some((id) => isLightShip(id));
      return { ...L.portalReward(p.sector), artifacts: p.sector > 0 || lit ? [["lightCore", next]] : [] };
    }
    // the great secret chest (three map pieces)
    if (p.of === "pieces") return { ...L.GREAT_CHEST, artifacts: [] };
    // the star chest (five star map pieces)
    if (p.of === "stars") return { ...L.STAR_CHEST, artifacts: [] };
    // the hidden room behind a trap, a chest room: the room's own treasure
    if (p.of === "wreck") {
      const w = L.wreckFor(L.wreckTrap(id));
      return { coins: w.loot.coins, gems: w.loot.gems, capsule: null, artifacts: [] };
    }
    // the jail: no treasure in it, only Kais (and his map)
    if (p.of === "jail") return { coins: 0, gems: 0, capsule: null, artifacts: [] };
    // the warehouse: Āmurs's pay comes with the last room, the alarm
    if (p.of === "heist") return { coins: p.j >= L.HEIST_ROOMS.length ? L.HEIST_PAY : 0, gems: 0, capsule: null, artifacts: [] };
    if (p.of === "old") {
      const c = L.OLD_CHESTS.find((x) => x.id === id);
      return { coins: c.coins, gems: c.gems, capsule: null, artifacts: [] };
    }
    const e = L.extrasFor(p.sector, progress.routes);
    return (p.of === "chase" ? e.chase : e.secret).reward;
  }

  /** The artifacts a chest still gives this player: [id, level] (new, or higher than owned). */
  function chestArtifacts(id) {
    return (chestReward(id).artifacts || []).filter(([a, lv]) => lv > artLevel(a));
  }

  /**
   * An artifact is found: shards rise from where the locks were, fly to the
   * middle of the board and merge into the artifact while the screen glows
   * in its colour.
   */
  /** A mining shift's lucky find (about one shift in three): coins, more the deeper the sector. */
  function mineFind(sector) {
    if (Math.random() > 0.33) return 0;
    const sizes = [90, 160, 320, 600];
    const pick = sizes[Math.floor(Math.random() * sizes.length)];
    return Math.round((pick * (1 + sector * 0.35)) / 10) * 10;
  }

  /** A chest's gold, shown big with its light rays: a heap, a bag, a chest or a hoard by how much. */
  async function lootReveal(coins) {
    const kind = coins >= 900 ? "hoard" : coins >= 400 ? "chest" : coins >= 150 ? "bag" : "pile";
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const box = els.board.getBoundingClientRect();
    const glow = document.createElement("div");
    glow.className = "artifact-glow";
    glow.style.setProperty("--artifact", "#ffd23f");
    document.body.appendChild(glow);
    const relic = document.createElement("div");
    relic.className = "artifact-relic";
    relic.style.setProperty("--artifact", "#ffd23f");
    relic.style.left = `${box.left + box.width / 2}px`;
    relic.style.top = `${box.top + box.height / 2}px`;
    relic.innerHTML = `<i class="relic-rays" aria-hidden="true"></i><img alt="" src="${LOOT[kind]}" /><b></b>`;
    relic.querySelector("b").textContent = T`+${coins} monētas`;
    document.body.appendChild(relic);
    sound.play("coin");
    feel.play("reveal");
    await wait(reduce ? 1200 : 2200);
    relic.classList.add("leave");
    glow.classList.add("leave");
    await wait(450);
    relic.remove();
    glow.remove();
  }

  /** Pablo tells about a find: the find glows big in the middle of the screen while he talks. */
  function artifactTalk(id, level) {
    const a = L.ARTIFACTS[id];
    const img = L.artifactImg(id, level);
    const el = document.createElement("div");
    el.className = "scene-relic";
    el.style.setProperty("--artifact", a.color);
    el.innerHTML = `<i class="relic-rays" aria-hidden="true"></i>${img ? `<img alt="" src="${img}" />` : `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${a.icon || "i-crystal"}"/></svg>`}`;
    document.body.appendChild(el);
    return playScene(ARTIFACT_SCENE[id], { once: true }).finally(() => {
      el.classList.add("leave");
      setTimeout(() => el.remove(), 400);
    });
  }

  /** What Pablo says the first time each find turns up. */
  /**
   * Looks that change with the story: once the light water is found (sector
   * 2's hidden room) Pablo floats in a bubble of water and light, in the
   * scenes and in the lobby.
   */
  const PABLO_POSES = { ...STORY.CAST.pablo.poses };
  const PABLO_LIGHT = {
    calm: "assets/cast/pablo-light-calm.webp",
    angry: "assets/cast/pablo-light-angry.webp",
    happy: "assets/cast/pablo-light-happy.webp",
    scared: "assets/cast/pablo-light-scared.webp",
    greedy: "assets/cast/pablo-light-greedy.webp",
    cry: "assets/cast/pablo-light-cry.webp",
  };
  const PABLO_LOBBY_LIGHT = "assets/lobby/pablo-light.webp";
  /** Bruss in light armour once sector 3's hidden room is opened. */
  const BRUSS_POSES = { ...STORY.CAST.bruss.poses };
  const BRUSS_LIGHT = {
    grumpy: "assets/cast/bruss-light-grumpy.webp",
    angry: "assets/cast/bruss-light-angry.webp",
    sly: "assets/cast/bruss-light-sly.webp",
    surprised: "assets/cast/bruss-light-surprised.webp",
    yawn: "assets/cast/bruss-light-yawn.webp",
    sleep: "assets/cast/bruss-light-sleep.webp",
    blank: "assets/cast/bruss-light-blank.webp",
  };
  /** After the end Brūss is gone: wherever he would be (the arena, the talks, the end cards) old Brūss is, masked or not. */
  const BRUSS_GONE = {
    grumpy: "assets/cast/unknown-angry.webp",
    angry: "assets/cast/oldbruss-threat.webp",
    sly: "assets/cast/oldbruss-offer.webp",
    surprised: "assets/cast/unknown-panic.webp",
    yawn: "assets/cast/oldbruss-calm.webp",
    sleep: "assets/cast/oldbruss-nervous.webp",
    blank: "assets/cast/unknown-calm.webp",
    calm: "assets/cast/oldbruss-calm.webp",
    threat: "assets/cast/unknown-threat.webp",
    offer: "assets/cast/unknown-offer.webp",
    nervous: "assets/cast/oldbruss-nervous.webp",
  };
  const BRUSS_NAME = STORY.CAST.bruss.name;
  const OLD_NAME = STORY.CAST.oldBruss.name;
  // (from the moment our Brūss flies into the hole, this world's Brūss is simply "Brūss": they were never apart in age)
  let brussFlown = false;
  function applyLooks() {
    STORY.CAST.oldBruss.name = progress.brussGone || brussFlown ? T`Brūss` : OLD_NAME;
    const armour = Boolean(progress.artifacts && progress.artifacts.lightScanner);
    STORY.CAST.bruss.poses = progress.brussGone ? { ...BRUSS_GONE } : armour ? { ...BRUSS_LIGHT } : { ...BRUSS_POSES };
    STORY.CAST.bruss.name = progress.brussGone ? T`Brūss` : BRUSS_NAME;
    const light = Boolean(progress.artifacts && progress.artifacts.lightWater);
    STORY.CAST.pablo.poses = light ? { ...PABLO_LIGHT } : { ...PABLO_POSES };
    const box = document.querySelector(".room-pablo");
    if (box) {
      box.classList.toggle("light", light);
      const base = box.querySelector("img:not(.room-fins)");
      if (light && base) base.src = PABLO_LOBBY_LIGHT;
    }
  }
  // (a voyage already over, from before the end set it, or broken off in the middle of the end: Brūss is gone,
  // his old rattler with him, and old Brūss's red ship is ours)
  if (progress.done && progress.done[`${L.FINALE_SECTOR}:boss`] && !progress.brussGone) {
    progress.brussGone = true;
    progress.ships = (progress.ships || []).filter((x) => x !== FIRST_SHIP);
    if (!progress.ships.includes("oldred")) progress.ships.push("oldred");
    markShipSeen("oldred");
    if (!progress.ships.includes(progress.ship)) progress.ship = "oldred";
    saveProgress();
  }
  applyLooks();
  const ARTIFACT_SCENE = { pocket: "gotPocket", sands: "gotSands", key: "gotKey", lightCore: "gotLightCore", lightWater: "pabloLight", lightScanner: "brussLight" };

  /**
   * A skull room won: an altar rises in the middle of the field, our black
   * skull shows big over it, shrinks and flies down onto it, and the altar
   * catches fire (violet): the room is lit.
   */
  async function skullAltar() {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const box = els.board.getBoundingClientRect();
    // the altar has stood in the middle of the field all along (nothing breaks it)
    const at = state.altar;
    const r = at !== undefined ? view.cellRect(at) : null;
    const ax = r ? r.left + r.width / 2 : box.left + box.width / 2;
    // (it stands on the altar's top, not sunk into it: its bottom on the stone)
    const ay = r ? r.top - r.height * 0.08 : box.top + box.height / 2;
    const altarEl = at !== undefined ? els.board.querySelector(".ball.blk-altar") : null;
    const glow = document.createElement("div");
    glow.className = "artifact-glow";
    glow.style.setProperty("--artifact", "#b46cff");
    document.body.appendChild(glow);
    // our black skull, big over the field
    const skull = document.createElement("img");
    skull.className = "skull-altar-skull";
    skull.alt = "";
    skull.src = BLACK_SKULL;
    const sx = box.left + box.width / 2;
    const sy = box.top + box.height * 0.3;
    skull.style.left = `${sx}px`;
    skull.style.top = `${sy}px`;
    document.body.appendChild(skull);
    sound.play("gem");
    await wait(reduce ? 400 : 900);
    // down onto the altar, shrinking to its size as it goes
    const end = Math.max(0.12, ((r ? r.width : 40) * 0.85) / skull.getBoundingClientRect().width);
    if (!reduce) await skull.animate([{ transform: "translate(-50%, -50%) scale(1)" }, { transform: `translate(calc(-50% + ${ax - sx}px), calc(-50% + ${ay - sy}px)) scale(${end.toFixed(3)})` }], { duration: 700, easing: "cubic-bezier(.5,0,.6,1)", fill: "forwards" }).finished.catch(() => null);
    altarEl?.classList.add("lit");
    flashScreen(2);
    sound.play("artifact");
    view.callout(T`ALTĀRIS DEG!`, "gold");
    await wait(reduce ? 900 : 1500);
    glow.classList.add("leave");
    await wait(400);
    glow.remove();
    // (the skull stays on the altar until the field goes)
    setTimeout(() => skull.remove(), 1200);
  }

  async function artifactReveal(artifactId, level = 1) {
    const a = L.ARTIFACTS[artifactId];
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const box = els.board.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const glow = document.createElement("div");
    glow.className = "artifact-glow";
    glow.style.setProperty("--artifact", a.color);
    document.body.appendChild(glow);
    sound.play("gem");
    if (!reduce) {
      chestLocks.forEach((i, k) => {
        const r = view.cellRect(i);
        const shard = document.createElement("i");
        shard.className = "artifact-shard";
        shard.style.setProperty("--artifact", a.color);
        document.body.appendChild(shard);
        const x0 = r.left + r.width / 2;
        const y0 = r.top + r.height / 2;
        shard
          .animate(
            [
              { transform: `translate(${x0}px, ${y0}px) scale(0.2) rotate(0deg)`, opacity: 0 },
              { transform: `translate(${x0}px, ${y0 - 30}px) scale(1.2) rotate(120deg)`, opacity: 1, offset: 0.35 },
              { transform: `translate(${cx}px, ${cy}px) scale(0.6) rotate(360deg)`, opacity: 1 },
            ],
            { duration: 900, delay: k * 120, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" },
          )
          .finished.then(() => shard.remove());
      });
      await wait(900 + chestLocks.length * 120);
    }
    const relic = document.createElement("div");
    relic.className = "artifact-relic";
    relic.style.setProperty("--artifact", a.color);
    relic.style.left = `${cx}px`;
    relic.style.top = `${cy}px`;
    const img = L.artifactImg(artifactId, level);
    relic.innerHTML = `<i class="relic-rays" aria-hidden="true"></i>${img ? `<img alt="" src="${img}" />` : `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${a.icon || "i-crystal"}"/></svg>`}<b></b>`;
    // (the black diamonds are counted, not levelled: the second of three, not "level 2")
    relic.querySelector("b").textContent = artifactId === "blackDiamond" ? T`${a.name} · ${level} no 3` : level > 1 ? T`${a.name} · ${level}. līmenis` : a.name;
    document.body.appendChild(relic);
    flashScreen(2);
    sound.play("artifact");
    view.callout(level > 1 && artLevel(artifactId) ? T`ARTEFAKTS SPĒCĪGĀKS!` : T`ARTEFAKTS!`, "gold");
    await wait(reduce ? 1400 : 2600);
    relic.classList.add("leave");
    glow.classList.add("leave");
    await wait(450);
    relic.remove();
    glow.remove();
  }

  /** After the chest room: the treasure (and the first artifact), or try again. */
  function settleChest(won, lines) {
    const id = chestId;
    const sector = L.parseStop(id).sector;
    const heist = L.parseStop(id).of === "heist" ? L.parseStop(id).j : 0;
    if (!won) {
      progress.chestTries[id] = (progress.chestTries[id] || 0) + 1;
      saveProgress();
      if (heist)
        return {
          title: heist === L.HEIST_ROOMS.length ? T`Trauksme! Neizdevās` : T`Aizsardzība izturēja`,
          lines: [[T`Slēdzenes`, `${state.locks - state.cells.filter((c) => c && c.type === "lock").length}/${state.locks} salauztas`], [T`Mēģināt vēlreiz`, T`pieskaries noliktavai kartē`]],
        };
      return {
        title: state.endReason === "shots" ? T`Gājieni beigušies: lāde ciet` : T`Lāde vēl ciet`,
        lines: [[T`Slēdzenes`, `${state.locks - state.cells.filter((c) => c && c.type === "lock").length}/${state.locks} salauztas`], [T`Izraktais`, T`palika lādes istabā`], [T`Mēģināt vēlreiz`, T`pieskaries lādei kartē`]],
      };
    }
    // Āmurs's warehouse: room by room; the last one, the alarm, and he pays
    if (heist) {
      progress.done[id] = true;
      if (heist < L.HEIST_ROOMS.length) {
        saveProgress();
        sound.play("win");
        return { title: T`Aizsardzība ${heist}/${L.HEIST_ROOMS.length} uzlauzta!`, lines: [...lines, [T`Nākamā`, T`pieskaries noliktavai kartē`]] };
      }
      progress.coins += L.HEIST_PAY;
      progress.sharkJob = "done";
      saveProgress();
      sound.play("win");
      return { title: T`Noliktava uzlauzta!`, lines: [...lines, [T`Āmura samaksa`, `+${L.HEIST_PAY}`, "coin"]] };
    }
    // the jail: its bars broken, Kais is out (and gives his map)
    if (L.parseStop(id).of === "jail") {
      progress.done[id] = true;
      saveProgress();
      sound.play("win");
      return { title: T`Cietums atvērts!`, lines: [...lines, [T`Kais`, T`brīvs`, "perfect"], [T`Kaisa karte`, T`uz kristālu alu`]] };
    }
    const r0 = chestReward(id);
    // (the treasure hunter: a fifth more coins; the diamond huntress: half as many diamonds again)
    const r = { ...r0, coins: hasStatus("treasure") ? Math.round((r0.coins || 0) * 1.2) : r0.coins, gems: Math.round((r0.gems || 0) * 0.7 * (hasStatus("diamonds") ? 1.5 : 1)) };
    // (a chest's diamonds: seven in ten of what they were, they piled up too fast; Brūss's path gives them now)
    const relics = chestArtifacts(id);
    progress.done[id] = true;
    progress.coins += r.coins || 0;
    progress.gems += r.gems || 0;
    lines.push([T`Lādē: monētas`, `+${r.coins}`, "coin"]);
    if (r.gems) lines.push([T`Lādē: dimanti`, `+${r.gems}`, "gem"]);
    for (const pct of [].concat(r.capsule || [])) {
      progress.capsules[pct] = (progress.capsules[pct] || 0) + 1;
      lines.push([T`Laika kapsula`, `+1 · ${pct}%`, "bank"]);
    }
    for (const [a, lv] of relics) {
      progress.artifacts[a] = lv;
      lines.push([lv > 1 ? T`Artefakts · ${lv}. līm.` : T`Artefakts!`, L.ARTIFACTS[a].name, "perfect"]);
    }
    // pirates heard of the treasure: they strike on the next flight
    const raid = L.parseStop(id).of === "secret" && L.piratesFor(sector, progress.routes).find((x) => x.kind === "chest" && !progress.pirates[x.id]);
    if (raid) {
      progress.pirateArmed = raid.id;
      // the gift chest: as many come as the digging called
      if (sector === 0) progress.pirateTier = { ...(progress.pirateTier || {}), [raid.id]: L.greedTier(state.coins) };
      mapFx.raid = true;
    }
    if (L.parseStop(id).of === "portal") progress.portals[sector] = "done";
    // a secret chest from the 4th sector on hides a piece of an old map; three make the great secret chest
    if (L.parseStop(id).of === "secret" && sector >= 3) {
      progress.mapPieces = (progress.mapPieces || 0) + 1;
      lines.push([T`Kartes gabals`, `${progress.mapPieces}/${L.MAP_PIECES}`, "perfect"]);
      const whole = progress.mapPieces >= L.MAP_PIECES;
      if (whole) {
        lines.push([T`Gabali saliekas!`, T`kartē atveras jauns ceļš`, "perfect"]);
        // a new way on the map: from the planet the ship stands at, to the great chest
        const next = nextStop() || "0:r1";
        progress.greatChestAt = { id: `${L.parseStop(next).sector}:gc${(progress.greatChests || 0) + 1}`, at: shipStop(next) || next };
        mapFx = { ...mapFx, reveal: [progress.greatChestAt.id] };
      }
      // the pieces shown: the old map coming together
      const n = progress.mapPieces;
      afterTally().then(() => showMapPieces(n));
    }
    if (L.parseStop(id).of === "pieces") {
      progress.mapPieces = Math.max(0, (progress.mapPieces || 0) - L.MAP_PIECES);
      progress.greatChests = (progress.greatChests || 0) + 1;
      delete progress.greatChestAt;
    }
    // the hidden room behind a trap, opened: its place on the map is done, and a star map piece is ours
    if (L.parseStop(id).of === "wreck") {
      const trap = L.wreckTrap(id);
      if (trap) progress.wrecks[trap] = "done";
      progress.starPieces = (progress.starPieces || 0) + 1;
      lines.push([T`Zvaigžņu kartes gabals`, `${Math.min(progress.starPieces, L.STAR_PIECES)}/${L.STAR_PIECES}`, "perfect"]);
      if (progress.starPieces >= L.STAR_PIECES && !progress.starChestAt) {
        lines.push([T`Gabali saliekas!`, T`kartē atveras jauns ceļš`, "perfect"]);
        const next = nextStop() || "0:r1";
        progress.starChestAt = { id: `${L.parseStop(next).sector}:gw${(progress.starChests || 0) + 1}`, at: shipStop(next) || next };
        mapFx = { ...mapFx, reveal: [progress.starChestAt.id] };
      }
      const n = progress.starPieces;
      afterTally().then(() => showMapPieces(n, L.STAR_PIECES));
    }
    if (L.parseStop(id).of === "stars") {
      progress.starPieces = Math.max(0, (progress.starPieces || 0) - L.STAR_PIECES);
      progress.starChests = (progress.starChests || 0) + 1;
      delete progress.starChestAt;
    }
    saveProgress();
    updateWallet();
    // the dear map's chest: hardly worth it (but keep that key)
    const poor = (r.coins || 0) < 100 && relics.every(([a]) => !L.ARTIFACTS[a].power.some((x) => x > 0));
    const title = L.parseStop(id).of === "portal" ? T`Zelta istaba atvērta!` : L.parseStop(id).of === "stars" ? T`Zvaigžņu lāde atvērta!` : poor ? T`Lāde atvērta… un tas ir viss?` : T`Dārgumu lāde atvērta!`;
    return { title, lines };
  }

  /**
   * The old map's pieces: the parchment in three parts, the ones found bright,
   * the rest a faint outline. The last one found: they slide together, the
   * dotted way and its cross light up.
   */
  function showMapPieces(n, total = L.MAP_PIECES) {
    const star = total !== L.MAP_PIECES;
    const whole = n >= total;
    const box = document.createElement("div");
    box.className = `map-pieces${whole ? " whole" : ""}${star ? " star" : ""}`;
    // (the user's map, torn into as many pieces as it has: the ones found in place, a dark torn hole for each missing;
    // the last one in, the gaps close and the whole map lights up)
    const art = star ? "star" : "secret";
    const mid = (total - 1) / 2;
    const parts = Array.from({ length: total }, (_, k) => {
      const have = k < n;
      const just = k === n - 1;
      return `<img class="mp-piece${have ? " have" : ""}${just ? " just" : ""}" style="--dx:${((k - mid) * 4).toFixed(1)}%;--rot:${((k - mid) * 1.2).toFixed(1)}deg" src="assets/maps/${art}-${k + 1}.webp" alt="" />`;
    }).join("");
    box.innerHTML = `<div class="map-pieces-in"><div class="mp-art">${parts}<img class="mp-whole" src="assets/maps/${art}-whole.webp" alt="" /></div><b></b><em></em></div>`;
    box.querySelector("b").textContent = whole ? (star ? T`Zvaigžņu karte salikta!` : T`Karte salikta!`) : star ? T`Zvaigžņu kartes gabals ${n}/${total}` : T`Kartes gabals ${n}/${L.MAP_PIECES}`;
    box.querySelector("em").textContent = whole ? (star ? T`Kartē atvērās jauns ceļš uz zvaigžņu lādi.` : T`Kartē atvērās jauns ceļš uz lielo slepeno lādi.`) : star ? T`Vēl ${total - n} gabali lādes istabās aiz slazdiem.` : T`Vēl ${L.MAP_PIECES - n} gabali slēptajās lādēs.`;
    document.body.appendChild(box);
    sound.play(whole ? "perfect" : "forge");
    const close = () => {
      box.classList.add("out");
      setTimeout(() => box.remove(), 350);
    };
    box.addEventListener("click", close);
    setTimeout(close, whole ? 4200 : 2800);
  }

  /** A ship bought in a shop: it is ours, we fly it at once, and it flies in. */
  // (a ship offered once is never offered again later)
  function markShipSeen(id) {
    logEntry("ship", id);
    progress.shipsSeen = progress.shipsSeen || [];
    if (!progress.shipsSeen.includes(id)) progress.shipsSeen = [...progress.shipsSeen, id];
  }
  function getShip(id, { ask = false } = {}) {
    const sh = SHIPS.find((x) => x.id === id);
    if (!progress.ships.includes(id)) progress.ships.push(id);
    markShipSeen(id);
    sound.play("win");
    updateWallet();
    // a prize: fly it now, or keep our own (asked here, once; it waits in the garage either way)
    if (ask) {
      saveProgress();
      story({ kicker: T`Jauns kuģis!`, title: sh.name, text: sh.blurb, art: shipArt(id), yes: T`Lidot ar to`, no: T`Paturēt savējo`, onYes: () => chooseShip(id), onNo: () => {} });
      return;
    }
    chooseShip(id);
    story({ kicker: T`Jauns kuģis!`, title: sh.name, text: sh.blurb, yes: T`Lidot!`, art: shipArt(id), onYes: () => null });
  }

  function chooseShip(id) {
    // (the specials stay in the one pool: the new ship takes from it what its own arsenal holds)
    mergeArsenal();
    progress.ship = id;
    saveProgress();
    updateWallet();
    renderShop();
    // the garage stays open (ships are picked and compared there): the map behind just redraws its ship
    // (and stays on it: a redrawn map started at its top, high up in the smoke)
    if (!els.mapScreen.hidden) {
      starMap.render(mapView());
      starMap.focusShip();
    }
    if (!els.lobbyScreen.hidden) renderLobby();
  }

  // ---------- HUD ----------

  function buildCoreDots() {
    els.coreDots.innerHTML = "";
    for (let i = 0; i < state.coreTotal; i++) els.coreDots.appendChild(document.createElement("i"));
  }

  /** Waves, big enough to notice: "VILNIS 2/3" with a pip per wave (just the number in an endless trap). */
  let shownWave = 0;
  function updateWaveBadge() {
    const room = trapId !== null || ambushId !== null || pirateId !== null || (chestId === null && catchId === null && wreckId === null && !mineRun);
    // a chest room counts its waves of locks
    const locks = chestId !== null && state.lockWaves > 1;
    const show = mode === "timed" && ((room && state.waves > 1) || locks);
    els.waveBadge.hidden = !show;
    if (!show) return;
    const endless = trapId !== null;
    const now = locks ? state.lockWave : state.wave;
    const of = locks ? state.lockWaves : ambushId !== null ? 3 : state.waves;
    els.waveNo.textContent = endless ? String(now) : `${now}/${of}${now > of ? "?!" : ""}`;
    els.wavePips.innerHTML = endless || of > 8 ? "" : Array.from({ length: of }, (_, k) => `<i class="${k < now ? "on" : ""}"></i>`).join("");
    if (now !== shownWave) {
      if (shownWave) bump(els.waveBadge);
      shownWave = now;
    }
  }

  function updateHud() {
    const toLobby = mode === "puzzle";
    if (els.menuBtn.dataset.lobby !== String(toLobby)) {
      els.menuBtn.dataset.lobby = String(toLobby);
      els.menuBtn.querySelector("img").src = toLobby ? "assets/ui/btn-lobby.webp" : "assets/ui/btn-map.webp";
      els.menuBtn.setAttribute("aria-label", toLobby ? T`Lobijs` : T`Karte`);
    }
    // (a designed puzzle counts every ball: the field must be cleared)
    const cores = state.clearAll ? state.cells.filter((c) => c && c.type === "normal").length : R.coreCount(state);
    if (state.arena) els.levelLabel.textContent = duelOf ? T`Pirātu duelis` : T`Arēna`;
    else if (trapId !== null) els.levelLabel.textContent = T`Slazds`;
    else if (ambushId !== null) els.levelLabel.textContent = T`Pirātu bāze`;
    else if (chestId !== null) els.levelLabel.textContent = L.parseStop(chestId).of === "portal" ? T`Zelta istaba` : L.parseStop(chestId).of === "wreck" ? T`Lādes istaba` : L.parseStop(chestId).of === "stars" ? T`Zvaigžņu lāde` : L.parseStop(chestId).of === "jail" ? T`Pirātu cietums` : L.parseStop(chestId).of === "heist" ? T`Noliktava ${L.parseStop(chestId).j}/${L.HEIST_ROOMS.length}` : T`Dārgumu lāde`;
    else if (catchId !== null) els.levelLabel.textContent = T`Noķer viņu!`;
    else if (wreckId !== null) els.levelLabel.textContent = L.wreckFor(L.wreckTrap(wreckId)).ship ? T`Senais vraks` : L.heldTrap(L.wreckTrap(wreckId)) ? T`Pirātu lāde` : wreckChest ? T`Lādes istaba` : T`Slēptā istaba`;
    else if (anomalyId !== null) els.levelLabel.textContent = T`Melnā anomālija`;
    else if (lightId !== null) els.levelLabel.textContent = T`Gaismas sektors`;
    else if (pirateId !== null) els.levelLabel.textContent = L.parseStop(pirateId).kind === "pirateBase" ? T`Pirātu bāze` : L.parseStop(pirateId).kind === "kaiRaid" ? T`Kaia slazds` : T`Pirāti`;
    else if (mineRun) els.levelLabel.textContent = T`Raktuves`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "fakeShop") els.levelLabel.textContent = T`Tirgotāja noliktava`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "kingBase") els.levelLabel.textContent = T`Pirātu karaļa bāze`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "monster") els.levelLabel.textContent = T`Briesmonis`;
    else if (mode === "timed" && ["tentacle", "heroTentacle"].includes(L.parseStop(stopId)?.kind)) els.levelLabel.textContent = T`Briesmoņa taustekļis`;
    else if (mode === "timed" && ["skullRoom", "skullGate"].includes(L.parseStop(stopId)?.kind)) els.levelLabel.textContent = lastDef?.roomName || T`Galvaskausu vārti`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "diamondRoom") els.levelLabel.textContent = T`Dimanta istaba`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "anomalyCore") els.levelLabel.textContent = T`Portāla sirds`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "merchantFight") els.levelLabel.textContent = T`Tirgonis`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "crackBoss") els.levelLabel.textContent = L.levelShape(stopId).boss.name;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "secret") els.levelLabel.textContent = T`Slepenais ceļš`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "chase") els.levelLabel.textContent = T`Pakaļdzīšanās`;
    else if (mode === "timed" && L.crackDetour(L.CRACK_SECTOR).includes(stopId)) els.levelLabel.textContent = T`Ceļš uz noliktavu`;
    else if (mode === "timed" && L.parseStop(stopId)?.kind === "caveLevel") els.levelLabel.textContent = T`Kristālu ala ${L.parseStop(stopId).j}/${L.CAVE_LEVELS}`;
    else els.levelLabel.textContent = mode === "timed" ? T`Līmenis ${levelNo}` : T`Puzle ${levelNo}/${PUZZLES.length}`;
    els.levelLabel.title = mode === "timed" ? T`${L.parseStop(stopId).sector + 1}. sektors` : "";
    // the console's fourth screen: the waves when there are some, else this level's number (a room without one: a dash)
    const cpLevel = $("cpLevel");
    if (cpLevel) cpLevel.textContent = els.levelLabel.textContent === T`Līmenis ${levelNo}` || mode !== "timed" ? String(levelNo) : "–";
    setStat(els.cores, cores);
    // the voyage counts coins, not points; in a trap the points are the energy that overloads the lock
    els.scoreLabel.textContent = trapId !== null ? T`Enerģija` : coinTile() ? T`Monētas` : T`Punkti`;
    els.scoreLabel.parentElement.classList.toggle("coins", coinTile());
    // a room on the voyage counted in moves says so
    els.shotsLabel.textContent = mode === "timed" && state.mode === "puzzle" ? T`Gājieni` : T`Šāvieni`;
    if (trapId !== null) {
      const t = trapProgress();
      els.coresLabel.textContent = T`Slēdzene ${t.total}/${t.goal}`;
      drawTrapRing();
    } else if (anomalyId !== null) {
      const left = state.cells.filter((c) => c && c.type === "anomaly").length;
      els.coresLabel.textContent = T`Anomālijas`;
      setStat(els.cores, `${state.anomalies - left}/${state.anomalies}`);
    } else if (wreckId !== null) {
      const left = state.cells.filter((c) => c && c.type === "relic").length;
      els.coresLabel.textContent = T`Senie akmeņi`;
      setStat(els.cores, `${state.relics - left}/${state.relics}`);
    } else if (mineRun) {
      els.coresLabel.textContent = T`Izrakts · ${state.coins} monētas`;
    } else if (ambushId !== null) {
      els.coresLabel.textContent = T`Kodoli`;
    } else if (chestId !== null) {
      const locks = state.cells.filter((c) => c && c.type === "lock").length;
      setStat(els.cores, `${state.locks - locks}/${state.locks}`);
      els.coresLabel.textContent = T`Slēdzenes`;
    } else if (catchId !== null && state.runner) {
      const hits = L.catchLevel(catchId).runner.hits;
      els.coresLabel.textContent = T`Trāpījumi`;
      setStat(els.cores, `${hits - state.runner.left}/${hits}`);
    } else if (pirateId !== null) {
      els.coresLabel.textContent = T`Pirātu kuģi`;
    } else els.coresLabel.textContent = state.clearAll ? T`Bumbas` : T`Kodoli`;
    updateWaveBadge();
    tweenScore(coinTile() ? state.coins : state.score);
    [...els.coreDots.children].forEach((dot, i) => dot.classList.toggle("gone", i >= cores));
    if (state.boss) {
      const b = state.boss;
      els.bossName.textContent = L.levelShape(stopId).boss.name;
      if (b.kind === "builder" || b.kind === "crystal" || b.kind === "eye") {
        setStat(els.bossValue, `${b.hp}/${b.hpMax}`);
        els.bossFill.style.width = `${(b.hp / b.hpMax) * 100}%`;
      } else {
        // the hole: how big it is versus the size that swallows the chamber
        setStat(els.bossValue, `${b.hp}/${b.max}`);
        els.bossFill.style.width = `${Math.min(1, b.hp / b.max) * 100}%`;
      }
    }
    if (state.mode === "puzzle") {
      setStat(els.shots, state.shotsLeft);
      els.energyFill.style.width = `${(state.shotsLeft / state.shotsTotal) * 100}%`;
      els.energyFill.style.setProperty("--e", (state.shotsLeft / state.shotsTotal).toFixed(4));
      els.shotsStat.classList.toggle("warn", state.status === "playing" && state.shotsLeft <= LOW_SHOTS);
    } else {
      updateTimebar();
    }
  }

  /** A new room: the screen comes up out of black and the board glides in. */
  /**
   * The picture behind every room: one per sector for its plain levels, and
   * one for each kind of special room (paths written out so the bundle can
   * inline them).
   */
  const SECTOR_BG = [
    "assets/rooms/01-rubina-josla.webp",
    "assets/rooms/02-saules-vejs.webp",
    "assets/rooms/03-violetais-miglajs.webp",
    "assets/rooms/04-ziemelblazma.webp",
    "assets/rooms/05-ledus-loks.webp",
    "assets/rooms/06-kristala-lauks.webp",
    "assets/rooms/07-tarpu-alas.webp",
    "assets/rooms/08-varaviksnes-miglajs.webp",
    "assets/rooms/09-melna-aka.webp",
    "assets/rooms/10-majupcels.webp",
  ];
  const ROOM_BG = {
    boss: "assets/rooms/11-bosa-arena.webp",
    secret: "assets/rooms/12-slepenais-cels.webp",
    branch: "assets/rooms/13-atzars.webp",
    chest: "assets/rooms/14-dargumu-lades-istaba.webp",
    gold: "assets/rooms/15-zelta-istaba.webp",
    light: "assets/rooms/16-gaismas-vieta.webp",
    pirates: "assets/rooms/17-piratu-uzbrukums.webp",
    base: "assets/rooms/18-piratu-baze.webp",
    trap: "assets/rooms/19-slazds.webp",
    chase: "assets/rooms/20-kaisa-pakaldzisanas.webp",
    anomaly: "assets/rooms/21-melna-anomalija.webp",
    wreck: "assets/rooms/22-senais-vraks.webp",
    mine: "assets/rooms/23-raktuves.webp",
    arena: "assets/rooms/24-arena.webp",
    monster: "assets/rooms/25-briesmonis.webp",
    blackHole: "assets/rooms/26-melnais-caurums.webp",
    whiteRoad: "assets/rooms/27-baltais-cels.webp",
  };
  function roomBg() {
    if (mode !== "timed") return null;
    if (mineRun) return ROOM_BG.mine;
    if (chestId !== null) return L.parseStop(chestId).of === "portal" ? ROOM_BG.gold : ROOM_BG.chest;
    if (lightId !== null) return ["whiteRoad", "starsRoom"].includes(L.parseStop(lightId)?.kind) ? ROOM_BG.whiteRoad : ROOM_BG.light;
    if (pirateId !== null) {
      const kind = L.parseStop(pirateId).kind;
      // the siege is fought at the mine
      const atBase = kind === "pirate" && L.piratesFor(L.parseStop(pirateId).sector, progress.routes).find((x) => x.id === pirateId)?.atBase;
      return kind === "pirateSiege" ? ROOM_BG.mine : ["pirateBase", "hideout"].includes(kind) || atBase ? ROOM_BG.base : ROOM_BG.pirates;
    }
    if (trapId !== null) return ROOM_BG.trap;
    if (catchId !== null || ambushId !== null) return ROOM_BG.chase;
    if (wreckId !== null) return wreckChest ? ROOM_BG.chest : ROOM_BG.wreck;
    if (anomalyId !== null) return ROOM_BG.anomaly;
    const p = L.parseStop(stopId);
    if (!p) return null;
    if (p.kind === "arena") return ROOM_BG.arena;
    if (p.kind === "monster" || p.kind === "tentacle" || p.kind === "heroTentacle") return ROOM_BG.monster;
    if (["diamondRoom", "anomalyCore", "merchantFight"].includes(p.kind)) return "assets/rooms/room-diamond.webp";
    // the small black crack (sector 4): the black anomaly's room for now
    if (p.kind === "crackBoss") return ROOM_BG.anomaly;
    // the end of the voyage: the black hole itself
    if (p.kind === "boss" && p.sector === 9) return ROOM_BG.blackHole;
    if (p.kind === "boss") return ROOM_BG.boss;
    if (p.kind === "secret") return ROOM_BG.secret;
    if (p.kind === "chase") return ROOM_BG.chase;
    if (p.kind === "branch") return ROOM_BG.branch;
    return SECTOR_BG[Math.min(SECTOR_BG.length - 1, p.sector)];
  }
  const roomBgEl = document.createElement("div");
  roomBgEl.className = "stage-bg";
  roomBgEl.setAttribute("aria-hidden", "true");
  // the picture fits the screen's height (never zoomed in); a blurred copy fills the sides of a wide screen
  roomBgEl.innerHTML = `<i class="bg-fill"></i><i class="bg-pic"></i><i class="bg-flyby"><img alt="" src="assets/view/ship-pirate.webp" /><img alt="" src="assets/view/ship-pirate.webp" /><img alt="" src="assets/view/ship-pirate.webp" /></i>`;
  document.body.appendChild(roomBgEl);
  // now and then three pirate ships pass far behind the field, until the king has robbed us of everything
  (function pirateFlyby() {
    setTimeout(() => {
      const flyby = roomBgEl.querySelector(".bg-flyby");
      // (calm road levels only: never over a fight, a boss, a trap or a laser battle)
      const calm = ["road", "branch"].includes(L.parseStop(stopId || "")?.kind) && pirateId === null && !state?.boss && !state?.lasers && !state?.goo;
      if (calm && roomBgEl.classList.contains("on") && state?.status === "playing" && !progress.seen["scene:kingTakes"] && !arena && !state.finale) {
        flyby.classList.remove("go");
        flyby.style.setProperty("--fy", `${8 + Math.random() * 18}vh`);
        void flyby.offsetWidth;
        flyby.classList.add("go");
      }
      pirateFlyby();
    }, 40000 + Math.random() * 40000);
  })();
  function showRoomBg() {
    const src = roomBg();
    roomBgEl.classList.toggle("on", Boolean(src));
    document.body.classList.toggle("room-pic", Boolean(src));
    // the picture covers the moving stars: no need to draw them meanwhile
    space.setPaused(Boolean(src) && els.mapScreen.hidden && els.lobbyScreen.hidden);
    if (src && roomBgEl.dataset.src !== src) {
      roomBgEl.dataset.src = src;
      for (const layer of roomBgEl.querySelectorAll(".bg-fill, .bg-pic")) layer.style.backgroundImage = `url("${src}")`;
    }
  }

  /**
   * A scene cut from the old space films: the screen goes dark, and in its
   * middle a circle opens on the new screen and grows until it shows it all.
   * Only a plain dark veil with a hole is animated (cheap for a phone): the
   * screens under it are not touched.
   */
  const IRIS_MS = 1800; // as .iris-veil in styles.css
  let irisTimer = 0;
  function iris() {
    sound.play("iris");
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let veil = document.querySelector(".iris-veil");
    if (!veil) {
      veil = document.createElement("div");
      veil.className = "iris-veil";
      veil.setAttribute("aria-hidden", "true");
      document.body.appendChild(veil);
    }
    veil.classList.remove("on");
    void veil.offsetWidth;
    veil.classList.add("on");
    clearTimeout(irisTimer);
    irisTimer = setTimeout(() => veil.classList.remove("on"), IRIS_MS + 50);
  }

  function enterLevel() {
    showRoomBg();
    // from the map straight into a room: the room opens in a circle
    if (performance.now() - mapClosedAt < 400) iris();
    els.veil.classList.remove("on");
    els.board.classList.remove("enter");
    void els.veil.offsetWidth;
    els.veil.classList.add("on");
    els.veil.hidden = false;
    // (once faded it leaves: a full-screen layer left lying there costs the phone every frame)
    clearTimeout(veilTimer);
    veilTimer = setTimeout(() => (els.veil.hidden = true), 800);
    els.board.classList.add("enter");
    // drop the class afterwards, or it would hold back the board's shakes
    clearTimeout(enterTimer);
    enterTimer = setTimeout(() => els.board.classList.remove("enter"), 800);
  }
  let enterTimer = 0;
  let veilTimer = 0;

  /** A number on screen counts up (or down) to its new value quickly, arcade style, instead of jumping. */
  function countTo(el, to, ms = 700) {
    if (el._to === to) return;
    const from = el._shown ?? (Number(el.textContent) || 0);
    el._to = to;
    cancelAnimationFrame(el._raf || 0);
    if (from === to) {
      el._shown = to;
      el.textContent = String(to);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      el._shown = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      el.textContent = String(el._shown);
      if (t < 1) el._raf = requestAnimationFrame(step);
    };
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
    el._raf = requestAnimationFrame(step);
  }
  /** Count the score up instead of jumping, arcade style. */
  function tweenScore(target) {
    cancelAnimationFrame(scoreTween);
    const from = shownScore;
    if (from === target) {
      els.score.textContent = String(target);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 800);
      shownScore = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
      els.score.textContent = String(shownScore);
      if (t < 1) scoreTween = requestAnimationFrame(step);
    };
    els.score.classList.remove("bump");
    void els.score.offsetWidth;
    els.score.classList.add("bump");
    scoreTween = requestAnimationFrame(step);
  }

  function setStat(el, value) {
    const text = String(value);
    if (el.textContent === text) return;
    el.textContent = text;
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
  }

  function setMessage(text, tone) {
    els.message.textContent = text;
    els.message.className = `message ${tone || ""}`;
  }

  // ---------- result card ----------

  /**
   * Level over: coins and gems go into the wallet; on a win the leftover
   * rainbows go into the hold, as far as the ship can carry. Returns the lines.
   */
  function settleLoot(won) {
    const lines = [];
    if (ambushId !== null && won) {
      // all twelve waves: nobody robs anybody; the coins stay, and the karma bonus is ours
      progress.coins += state.coins;
      progress.gems += state.gems;
      progress.done[ambushId] = true;
      progress.kaiBeaten = true;
      const newKarma = !progress.karma;
      progress.karma = true;
      saveProgress();
      updateWallet();
      if (state.coins) lines.push([T`Monētas`, `+${state.coins}`, "coin"]);
      if (state.gems) lines.push([T`Dimanti`, `+${state.gems}`, "gem"]);
      lines.push([T`Kais`, T`aizbēga`, "perfect"]);
      if (newKarma) lines.push([T`Karma`, T`laika josla tagad līdz 120%; zeltā viss skaitās ×2`, "perfect"]);
      return lines;
    }
    if (ambushId !== null) {
      // the stranger takes the coins and the hold; gems stay with the cat
      // the secret pocket (an artifact) hides a tenth of the coins
      const purse = progress.coins + state.coins;
      const hidden = Math.floor(purse * artPower("pocket"));
      const coinsLost = purse - hidden;
      const held = { ...state.stock };
      if (state.armed) held[state.armed.type] += 1;
      const bankLost = STOCK_TYPES.reduce((n, t) => n + held[t], 0);
      progress.coins = hidden;
      progress.stock = { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 };
      progress.gems += state.gems;
      progress.done[ambushId] = true;
      const newKarma = !progress.karma;
      progress.karma = true;
      saveProgress();
      updateWallet();
      updateBank();
      lines.push([T`Monētas`, `−${coinsLost}`, "bad"]);
      if (hidden) lines.push([T`Seifs`, T`+${hidden} seifā`, "pocket"]);
      lines.push([T`Krātuve`, `−${bankLost}`, "bad"]);
      lines.push([T`Dimanti`, T`palika pie tevis`, "gem"]);
      if (newKarma) lines.push([T`Karma`, T`laika josla tagad līdz 120%; zeltā viss skaitās ×2`, "perfect"]);
      return lines;
    }
    if (mineRun) {
      const key = mineKey(mineRun.sector, mineRun.spot);
      const pay = L.MINE.base + Math.min(1, mineRun.sector) * 20;
      const find = state.mineFind || 0;
      progress.coins += state.coins + pay + find;
      progress.gems += state.gems;
      lines.push([T`Izrakts`, `+${state.coins}`, "coin"]);
      lines.push([T`Maiņas samaksa`, `+${pay}`, "coin"]);
      if (find) lines.push([T`Atradums`, `+${find}`, "coin"]);
      if (state.gems) lines.push([T`Dimanti`, `+${state.gems}`, "gem"]);
      if (state.armed) R.disarmBank(state);
      if (!state.arena) progress.stock = poolAfter(state.stock, true);
      const minedGot = stockTotal(state.mined) ? storeSpecials(state.mined) : "";
      if (minedGot) lines.push([T`Kuģim`, minedGot, "bank", lastStored]);
      progress.mineSpots[key] = Date.now() + mineWaitMs();
      progress.mineRuns[key] = (progress.mineRuns[key] || 0) + 1;
      progress.mineUsed[key] = (progress.mineUsed[key] || 0) + 1;
      const left = mineInfo(mineRun.sector).charge;
      if (left > 0) {
        lines.push([T`Šahta atkal gatava pēc`, formatWait(mineWaitMs())]);
        lines.push([T`Kristālā vēl`, `${left} ${left === 1 ? T`maiņa` : T`maiņas`}`]);
      } else {
        lines.push([T`Kristāls izsīcis`, T`vajag jaunu`, "bad"]);
        // the crystal is spent: the keeper will call
        mapFx.keeper = mineRun.sector;
      }
      saveProgress();
      updateWallet();
      updateBank();
      return lines;
    }
    // (the rich one: a tenth more from the levels)
    let coins = hasStatus("rich") ? Math.round(state.coins * 1.1) : state.coins;
    if (hasStatus("collector")) coins = Math.round(coins * 1.1);
    let gems = state.gems;
    if (mode === "puzzle") {
      coins = 0;
      gems = 0;
      if (won && !progress.puzzleBest[levelNo]) {
        coins = PUZZLE_LOOT.coins;
        gems = PUZZLE_LOOT.gems;
      }
    }
    if (chestId !== null && !won) {
      // a chest room that was not opened gives nothing: what was dug stays inside
      coins = 0;
      gems = 0;
    }
    progress.coins += coins;
    progress.gems += gems;
    if (coins) lines.push([T`Monētas`, `+${coins}`, "coin"]);
    if (gems) lines.push([T`Dimanti`, `+${gems}`, "gem"]);
    if (mode === "timed") {
      // (every point of a level climbs Brūss's path; the arena's points are the arena's)
      if (!state.arena && !arena) addPathPoints(state.score);
      if (state.armed) R.disarmBank(state);
      if (!state.arena) progress.stock = poolAfter(state.stock, won);
      if (won) {
        const got = storeSpecials(state.stockGain);
        if (got) lines.push([T`Krātuvē`, got, "bank", lastStored]);
      }
    }
    saveProgress();
    updateWallet();
    updateBank();
    return lines;
  }

  /** A big bar on the result: the energy that was in the lock, and what this attempt added. */
  function showMeter(before, after, goal) {
    els.resultMeter.hidden = false;
    const pct = (v) => `${Math.min(100, (v / goal) * 100).toFixed(1)}%`;
    els.resultMeterFill.style.width = pct(before);
    els.resultMeterNew.style.left = pct(before);
    els.resultMeterNew.style.width = "0%";
    els.resultMeterText.textContent = T`Enerģija ${after} / ${goal}`;
    setTimeout(() => (els.resultMeterNew.style.width = `${Math.max(0, Math.min(100, ((after - before) / goal) * 100)).toFixed(1)}%`), 350);
  }

  /**
   * A level lost three times running gets a little easier, unseen: its bar
   * drains slower and holds a little more; three more losses, a little easier
   * again (three steps at most). Won, it is as it was. Nothing on the field changes.
   */
  function quietHelp(def, id) {
    const tier = Math.min(3, Math.floor(((progress.levelLosses || {})[id] || 0) / 3));
    if (!tier || !def.drain) return def;
    return { ...def, drain: def.drain * (1 - 0.1 * tier), timeMax: def.timeMax ? Math.round(def.timeMax * (1 + 0.08 * tier)) : def.timeMax };
  }
  function showResult() {
    const won = state.status === "won";
    // (lost: the card dresses for it – dark, warm, no purple candy)
    els.resultSheet.querySelector(".result")?.classList.toggle("lost", !won);
    // (the voyage's levels lost in a row: three, and Brūss hides under a blanket in the lobby)
    if (mode === "timed" && !arena) progress.loseStreak = won ? 0 : (progress.loseStreak || 0) + 1;
    // (this very level lost again and again: counted, for the quiet help; won, it is forgotten)
    if (mode === "timed" && !arena && stopId) {
      progress.levelLosses = progress.levelLosses || {};
      if (won) delete progress.levelLosses[stopId];
      else progress.levelLosses[stopId] = (progress.levelLosses[stopId] || 0) + 1;
    }
    // (beaten by pirates: Pablo bares his teeth in the lobby for a while)
    if (!won && mode === "timed" && (pirateId !== null || ambushId !== null)) progress.piranhaUntil = Date.now() + 15 * 60 * 1000;
    const lines = [];
    els.resultMeter.hidden = true;
    const loot = settleLoot(won);
    // the monster's eye lives on: one of its tentacles cut off grows back on the map
    if (!won && mode === "timed" && L.parseStop(stopId || "")?.kind === "monster") {
      const mid = L.sectorLayout(L.parseStop(stopId).sector).mids.find((m) => m.id === stopId);
      const cut = (mid?.tentacles || []).filter((id) => progress.done[id]);
      if (cut.length) {
        delete progress.done[cut[Math.floor(Math.random() * cut.length)]];
        saveProgress();
        lines.push([T`Taustekļis`, T`ataudzis! Atkal jānocērt`, "bad"]);
      }
    }

    if (mineRun) {
      const spot = L.MINE_SPOTS.find((x) => x.id === mineRun.spot);
      mineRun = null;
      finishLevel({ title: T`${spot.name}: maiņa beigusies`, lines: loot });
      return;
    }
    if (pirateId !== null) {
      const base = L.parseStop(pirateId).kind === "pirateBase";
      const fought = pirateId;
      const summary = settlePirates(won, loot);
      pirateId = null;
      finishLevel(summary);
      // the captain has a last word (after the tally, on the map)
      const post = isLairPost(fought);
      // in the lair: no robbery; the captain flees only when his last post falls
      const siege = L.parseStop(fought).kind === "pirateSiege";
      if (L.parseStop(fought).kind === "kaiRaid") {
        const cave = fought === CAVE_TRAP;
        afterTally()
          .then(() => playScene(won ? "kaiRaidWon" : "kaiRaidLost", { once: !cave }))
          .then(async () => {
            if (!won) {
              const lines = await kaisRobsUs();
              if (!cave) progress.kaiAwayDue = true;
              openMap({ title: T`Kais paņēma visu!`, lines });
              if (cave) {
                await afterTally();
                await playScene("kaiRobbedLaugh", { once: true });
              }
            }
            // his "cave" map: it rumbles, and the cave is there after all
            if (cave) await caveOpens();
          });
        return;
      }
      if (L.parseStop(fought).kind === "lavaRaid") {
        if (won) afterTally().then(() => playScene(fought === ARENA_RAID ? "rexRaidWon" : "lavaRaidWon", { once: true }));
        return;
      }
      // a held place: the bar thanks us; elsewhere the crew just runs
      if (L.parseStop(fought).kind === "pirateHeld") {
        if (won)
          afterTally()
            .then(() => playScene(L.BARS[L.parseStop(fought).trap] ? "barFreed" : "heldFreed", { once: true }))
            .then(() => L.BARS[L.parseStop(fought).trap] && diamondStage() === "bar" && playScene("barFreedStranger", { once: true }));
        return;
      }
      // the lair's last post: nobody flees anywhere, the dock with the ship is simply next
      // (pirates who caught us and fought at their own base: it fell with them, nobody flees)
      const atBase = !base && Boolean(L.piratesFor(L.parseStop(fought).sector, progress.routes).find((x) => x.id === L.parseStop(fought).pirate)?.atBase);
      const word = siege ? (won ? "siegeFreed" : null) : post ? null : won ? pirateScene(base || atBase ? "BaseFell" : "Fled", fought) : base || progress.pirateStatus ? null : pirateScene("Robbed", fought);
      let said = word ? playScene(word, { once: !siege }) : Promise.resolve();
      // out on the map they fly off to their base
      if (!base && !post && !(won && atBase)) {
        const crew = L.piratesFor(L.parseStop(fought).sector, progress.routes).find((x) => x.id === L.parseStop(fought).pirate);
        if (crew) said = said.then(afterTally).then(() => starMap.playFlee(fought, crew.base));
      }
      if (summary.pocket) said = said.then(() => playScene("pocketSaved", { once: true }));
      // the stranger's ship was held here: he has it back, and gives the receiver
      if (won && fought === STRANGER_BASE && diamondStage() === "ship") {
        said = said
          .then(() => new Promise((done) => story({ kicker: T`Svešzemnieka kuģis`, title: T`Uguns Šķēps`, text: T`No pirātu piestātnes izlido akmens un uguns kuģis. Plaisas tā korpusā iedegas, dzinējs ierūcas. Tas atkal ir brīvs.`, art: STRANGER_SHIP, wide: true, yes: T`Tālāk`, onYes: done })))
          .then(() => playScene("shipBack"))
          .then(giveReceiver)
          // his ship flies over to the bar where he waits, and stays parked there
          // (parked only once it has landed: no second ship waiting there already)
          .then(() => starMap.playLeave(STRANGER_BASE, STRANGER_SHIP_TOP, STRANGER_BAR))
          .then(() => {
            progress.strangerParked = true;
            saveProgress();
            starMap.render(mapView());
          });
      }
      // a base has fallen: when the captain has had his say, the king comes to look
      const due = won && base ? progress.kingDue : null;
      if (due) said.then(() => kingVisit(due));
      return;
    }
    if (chestId !== null) {
      const relics = won ? chestArtifacts(chestId) : [];
      const summary = settleChest(won, loot);
      const fromRealm = realmSector !== null && L.parseStop(chestId).of === "portal";
      const kaisChest = won && L.parseStop(chestId).of === "chase" ? chestId : null;
      const jail = won && chestId === JAIL;
      const paid = won && L.parseStop(chestId).of === "heist" && L.parseStop(chestId).j >= L.HEIST_ROOMS.length;
      chestId = null;
      // the golden room is the realm's last location: opened, the ship flies home
      if (fromRealm) finishLevel(summary, won ? leaveRealm : () => openRealm(realmSector));
      else finishLevel(summary);
      // (only now is the tally open: what follows waits for it to close, and for the map)
      // a find seen for the first time: Pablo says what it is
      // one after the other, each shown big in the middle while Pablo talks about it
      let talk = afterTally();
      for (const [a, lv] of relics) if (ARTIFACT_SCENE[a] && !progress.seen[`scene:${ARTIFACT_SCENE[a]}`]) talk = talk.then(() => artifactTalk(a, lv));
      // Kais's own chest: he was waiting for us to open it (after whatever Pablo had to say)
      if (kaisChest) talk.then(() => kaisStrikesAgain(kaisChest));
      // out of the jail, Kais gives his map: a new place on the map
      if (jail) talk.then(() => playScene("kaiJailFree", { once: true })).then(() => openMap());
      // the warehouse done: Āmurs pays up
      if (paid) talk.then(() => playScene("heistDone", { once: true }));
      return;
    }
    // the white road: a planet of it lit; at its end the light girl gives us Stars
    if (lightId !== null && /:w(\d|s)$/.test(lightId)) {
      const id = lightId;
      lightId = null;
      if (!won) return finishLevel({ title: T`Gaisma izdzisa`, lines: [...loot, [T`Baltais ceļš`, T`gaida vēlreiz`]] });
      progress.done[id] = true;
      const room = /:ws$/.test(id);
      if (room && !progress.ships.includes("stars")) progress.ships.push("stars");
      saveProgress();
      updateWallet();
      if (!room) return finishLevel({ title: T`Baltā planēta iedegās!`, lines: loot });
      // her words first, then the ship, then the cats
      finishLevel({ title: T`Gaismas istaba`, lines: [...loot, [T`Jauns kuģis`, T`Andors`, "perfect"], [T`Garāžā`, T`vari ar to lidot`]] }, () => {
        openMap();
        playScene("goddessMeet", { once: true })
          .then(() => showStarsShip())
          .then(() => playScene("starsFound", { once: true }));
      });
      return;
    }
    if (lightId !== null) {
      const summary = settleLight(won, loot);
      lightId = null;
      finishLevel(summary, () => openRealm(realmSector));
      return;
    }
    if (anomalyId !== null) {
      const { scene, ...summary } = settleAnomaly(won);
      anomalyId = null;
      lightId = null;
      finishLevel(summary);
      if (scene) playScene(scene, { once: true });
      return;
    }
    if (wreckId !== null) {
      const id = wreckId;
      wreckId = null;
      anomalyId = null;
      lightId = null;
      document.body.classList.remove("free-room");
      const trap = L.wreckTrap(id);
      const w = L.wreckFor(trap);
      progress.wrecks[trap] = "done";
      if (!w.ship) {
        // a hidden room behind a trap: its treasure (and in some, an artifact)
        const coins = w.loot.coins + treasureCut(w.loot.coins);
        progress.coins += coins;
        progress.gems += w.loot.gems;
        const lines = [[T`Monētas`, `+${coins}`, "coin"], [T`Dimanti`, `+${w.loot.gems}`, "gem"]];
        const relic = w.artifact && !progress.artifacts[w.artifact] ? w.artifact : null;
        if (relic) {
          progress.artifacts[relic] = 1;
          lines.push([L.ARTIFACTS[relic].name, T`atrasts`, "perfect"]);
          applyLooks();
        }
        saveProgress();
        updateWallet();
        finishLevel({ title: T`Slēptā istaba atvērta!`, lines });
        if (relic && ARTIFACT_SCENE[relic]) afterTally().then(() => playScene(ARTIFACT_SCENE[relic], { once: true }));
        return;
      }
      const shipId = w.ship;
      if (!progress.ships.includes(shipId)) progress.ships.push(shipId);
      markShipSeen(shipId);
      saveProgress();
      const sh = SHIPS.find((x) => x.id === shipId);
      finishLevel({ title: T`Senais vraks atdzīvojās!`, lines: [[T`Jauns kuģis`, sh.name, "perfect"], [T`Garāžā`, T`vari ar to lidot`]] });
      setTimeout(
        () =>
          playScene("wreck", { once: true }).then(() => story({
            kicker: T`Senais vraks`,
            title: sh.name,
            text: T`Kad pēdējais akmens sabirst, vraka korpusā iedegas maiga gaisma. Dzinēji, kas klusējuši tūkstošiem gadu, sāk dūkt. Kuģis ir tavs.`,
            art: LIGHT_AWAKENS,
            wide: true,
            yes: T`Lidot ar to`,
            no: T`Vēlāk`,
            // (the light ship: the light girl, a word about the way back)
            onYes: () => {
              chooseShip(shipId);
              if (isLightShip(shipId)) setTimeout(() => playScene("goddessLightShip", { once: true }), 500);
            },
            onNo: () => {
              if (isLightShip(shipId)) setTimeout(() => playScene("goddessLightShip", { once: true }), 500);
            },
          })),
        500,
      );
      return;
    }
    if (L.parseStop(stopId || "")?.kind === "caveLevel" && pirateId === null && trapId === null) {
      const summary = settleCave(won, loot);
      finishLevel(summary, () => openCave());
      return;
    }
    if (catchId !== null) {
      const caughtSector = L.parseStop(catchId).sector;
      const summary = settleCatch(won, loot);
      catchId = null;
      finishLevel(summary);
      if (won) {
        // he confesses and hands over the map; then the trail to its chest appears
        setTimeout(
          () =>
            playScene("kaijaCaught").then(() => {
              const road = L.secretRoad(caughtSector, "chase", progress.routes);
              mapFx.reveal = [...road.levels, road.chest];
              openMap();
            }),
          500,
        );
      }
      return;
    }
    if (ambushId !== null && won) {
      els.resultKicker.textContent = T`Pirātu bāze`;
      els.resultTitle.textContent = T`Visi divpadsmit viļņi!`;
      setResultButtons(T`Tālāk`, () => openMap(), T`Karte`, () => openMap());
      setTimeout(() => playScene("kaijaFlees", { once: true }), 500);
    } else if (ambushId !== null) {
      els.resultKicker.textContent = T`Pirātu bāze`;
      els.resultTitle.textContent = T`Tevi aplaupīja!`;
      lines.push([T`Kais`, T`pirātu spiegs`]);
      setResultButtons(T`Atpakaļ uz krustojumu`, () => openMap(), T`Karte`, () => openMap());
      // the pocket from the first chest saved a little: Pablo explains
      if (artPower("pocket") > 0) playScene("pocketSaved", { once: true });
    } else if (trapId !== null && trapChallenge) {
      // the trap tried again in one go: the wreck, or nothing lost
      const id = trapId;
      els.resultKicker.textContent = T`Nezināmā slazds`;
      lines.push([T`Šajā mēģinājumā`, T`${state.score}/${L.TRAP.challenge} enerģijas`]);
      if (!won) showMeter(0, Math.min(state.score, L.TRAP.challenge), L.TRAP.challenge);
      // the outpost's trap is a training ground: every go pays for the energy, a full one more
      const pay = Math.min(TRAINING_PAY.max, Math.round(state.score * TRAINING_PAY.perPoint)) + (won ? TRAINING_PAY.win : 0);
      if (pay) {
        progress.coins += pay;
        updateWallet();
        lines.push([T`Treniņa samaksa`, `+${pay}`, "coin"]);
      }
      if (won) {
        if (!L.heldTrap(id)) progress.wrecks[id] = progress.wrecks[id] || "open";
        els.resultTitle.textContent = T`Vienā mēģinājumā!`;
        setTimeout(() => playScene("goddessTrap1", { once: true }), 900);
        lines.push([T`Laiks palika`, `${Math.ceil(state.time)} s`, "perfect"]);
        lines.push([T`Slazda dzīlēs`, T`kaut kas atvērās…`, "perfect"]);
        setResultButtons(T`Karte`, openMap, T`Karte`, openMap);
      } else {
        progress.challengeTries[id] = (progress.challengeTries[id] || 0) + 1;
        els.resultTitle.textContent = T`Ne šoreiz`;
        setResultButtons(T`Vēlreiz`, () => startTrap(id, true), T`Karte`, openMap);
      }
      saveProgress();
    } else if (trapId !== null) {
      const id = trapId;
      const goal = L.trapLevel(id).goal;
      const before = progress.traps[id] || 0;
      els.resultKicker.textContent = T`Nezināmā slazds`;
      lines.push([T`Šajā mēģinājumā`, T`+${state.score} enerģijas`]);
      if (won) {
        progress.traps[id] = goal;
        progress.done[id] = true;
        backFromTrap = id.replace(/:t(\d+)$/, ":f$1");
        els.resultTitle.textContent = T`Slazds uzlauzts!`;
        lines.push(L.trapReward(id) === "shop" ? [T`Veikals`, T`atbrīvots no ķites!`, "perfect"] : [T`Slēdzene`, T`pārslogota!`, "perfect"]);
        lines.push([T`Laiks palika`, `${Math.ceil(state.time)} s`]);
        if (trapFresh && L.wreckFor(id) && !progress.wrecks[id]) {
          // broken in a single attempt: something opens deep in the trap
          progress.wrecks[id] = "open";
          lines.push([T`Vienā mēģinājumā!`, T`slazda dzīlēs kaut kas atvērās…`, "perfect"]);
          // the first trap broken in one go: the light girl, for the first time
          setTimeout(() => playScene("goddessTrap1", { once: true }), 900);
        } else if (L.wreckFor(id) && !progress.wrecks[id]) {
          // broken, but not in one go: she whispers once where to look (the outpost lets it be tried again)
          setTimeout(() => playScene(progress.seen["scene:goddessTrap1"] ? "goddessHint" : "goddessHintFirst", { once: true }), 900);
        }
        lines.push([T`Tālāk`, T`atpakaļ uz krustojumu, pa otru zaru`]);
        const sector = L.parseStop(id).sector;
        if (chaseOffer(sector)) {
          lines.push([T`Kas tas?`, T`pazīstams kuģis pie krustojuma!`, "bad"]);
          setResultButtons(T`Skatīties`, openMap, T`Karte`, openMap);
        } else
          setResultButtons(
            T`Lidot tālāk`,
            () => {
              // the ship flies back to the fork on the map, and on along the other branch
              openMap();
              requestAnimationFrame(() => flyThenStart(nextStop()));
            },
            T`Karte`,
            openMap,
          );
      } else {
        progress.traps[id] = Math.min(goal, before + state.score);
        progress.trapTries[id] = (progress.trapTries[id] || 0) + 1;
        els.resultTitle.textContent = T`Slēdzene vēl turas`;
        showMeter(before, progress.traps[id], goal);
        lines.push([T`Vēl vajag`, T`${goal - progress.traps[id]} enerģijas`]);
        setResultButtons(T`Turpināt pārslogot`, () => startTrap(id), T`Karte`, openMap);
      }
      saveProgress();
    } else if (mode === "timed" && L.parseStop(stopId)?.kind === "kingBase") {
      // sector 6: no chance here; the king takes everything, only the old rattler is left
      const id = stopId;
      progress.done[id] = true;
      kingTakesAll(lines);
      els.resultKicker.textContent = T`Pirātu karaļa bāze`;
      els.resultTitle.textContent = T`Karalis paņēma visu!`;
      setResultButtons(T`Tālāk`, () => openMap(), T`Karte`, () => openMap());
      setTimeout(() => playScene("kingTakes", { once: true }), 500);
    } else if (mode === "timed" && ["diamondRoom", "anomalyCore", "merchantFight"].includes(L.parseStop(stopId)?.kind) && won) {
      // sector 7's black portal: a diamond lit, the heart beaten, the merchant run off
      const kind = L.parseStop(stopId).kind;
      progress.done[stopId] = true;
      if (kind === "diamondRoom") {
        const lit = PORTAL_ROOMS.filter((x) => progress.done[x]).length;
        els.resultKicker.textContent = T`Melnais dimants`;
        els.resultTitle.textContent = T`Dimants iemirdzējās!`;
        lines.push([T`Dimanti`, T`${lit} no 3 mirdz`, "perfect"]);
        if (lit >= 3) mapFx.reveal = [PORTAL_CORE];
      } else if (kind === "anomalyCore") {
        els.resultKicker.textContent = T`Portāla sirds`;
        els.resultTitle.textContent = T`Anomālija pieveikta!`;
      } else {
        els.resultKicker.textContent = T`Tirgonis`;
        els.resultTitle.textContent = T`Tirgonis aizbēga!`;
        progress.diamonds = { ...progress.diamonds, stage: "done" };
        progress.merchantGone = true;
        progress.blackShipWon = true;
        if (!progress.ships.includes("black")) progress.ships.push("black");
        lines.push([T`Melnais Rījējs`, T`mūsu`, "perfect"], [T`Veikali`, T`tagad bārmeņa`]);
      }
      saveProgress();
      const after = kind === "anomalyCore" ? "merchantGrab" : kind === "merchantFight" ? "merchantFlee" : PORTAL_ROOMS.every((x) => progress.done[x]) ? "diamondsLit" : null;
      setResultButtons(T`Tālāk`, () => openMap(), T`Karte`, () => openMap());
      // the merchant grabs his ship and attacks at once: straight into his room, no way back through the portal first
      if (kind === "anomalyCore") setTimeout(() => playScene(after, { once: true }).then(() => { openMap(); setTimeout(() => flyThenStart(MERCHANT_FIGHT), 600); }), 500);
      // the merchant fled: his black ship rises out of the putty, ours (once)
      else if (kind === "merchantFight" && !progress.seen["fx:blackShip"]) {
        progress.seen["fx:blackShip"] = true;
        saveProgress();
        setTimeout(() => playScene(after, { once: true }).then(() => showBlackShip()), 500);
      } else if (after) setTimeout(() => playScene(after, { once: true }), 500);
    } else if (mode === "timed" && ["skullRoom", "skullGate"].includes(L.parseStop(stopId)?.kind) && won) {
      const gate = L.parseStop(stopId).kind === "skullGate";
      progress.done[stopId] = true;
      if (gate) {
        // behind the gate: the Flying Dutchman
        els.resultKicker.textContent = T`Galvaskausu vārti`;
        els.resultTitle.textContent = T`Holandietis ir mūsu!`;
        if (!progress.ships.includes("legend")) progress.ships.push("legend");
        lines.push([T`Holandietis`, T`mūsu`, "perfect"], [T`Atsperes bumbas`, T`atspere līdz 5 kodoliem`, "perfect"]);
      } else {
        const lit = SKULL_ROOMS.filter((x) => progress.done[x]).length;
        els.resultKicker.textContent = lastDef?.roomName || T`Galvaskausu istaba`;
        els.resultTitle.textContent = T`Galvaskauss iedegas!`;
        lines.push([T`Galvaskausi`, T`${lit} no 5 deg`, "perfect skull"]);
        if (lit >= 5) lines.push([T`Vārti`, artLevel("key") > 0 ? T`gatavi: sarūsējusī atslēga der!` : T`vajag sarūsējušo atslēgu`, artLevel("key") > 0 ? "perfect" : "bad"]);
      }
      saveProgress();
      setResultButtons(T`Tālāk`, () => openMap(), T`Karte`, () => openMap());
    } else if (mode === "timed" && L.parseStop(stopId)?.kind === "monster" && won && stopId !== "7:mo") {
      // a later monster (sectors 9 and 10): it falls, the way on is free
      progress.done[stopId] = true;
      els.resultKicker.textContent = T`Briesmonis`;
      els.resultTitle.textContent = T`Briesmonis krita!`;
      const left = L.sectorLayout(L.parseStop(stopId).sector).mids.filter((m) => m.kind === "monster" && !progress.done[m.id]).length;
      lines.push(left ? [T`Briesmoņi sektorā`, T`vēl ${left}`, "bad"] : [T`Briesmoņi sektorā`, T`visi pieveikti!`, "perfect"]);
      saveProgress();
      setResultButtons(T`Tālāk`, () => openMap(), T`Karte`, () => openMap());
    } else if (mode === "timed" && L.parseStop(stopId)?.kind === "monster" && won) {
      // sector 8: the monster falls; under it, the pirate king, who takes off the mask
      const id = stopId;
      progress.done[id] = true;
      els.resultKicker.textContent = T`Briesmonis`;
      els.resultTitle.textContent = T`Briesmonis krita!`;
      const back = beaGivesBack();
      lines.push(...back);
      // the war is over: we are of the pirates' order now (none of them will touch us), and her galleon is ours
      progress.pirateOrder = true;
      if (!progress.ships.includes("king")) progress.ships.push("king");
      lines.push([T`Karaļa galeons`, T`mūsu`, "perfect"], [T`Pirātu kārta`, T`neviens pirāts mūs vairs neaiztiks`]);
      saveProgress();
      setResultButtons(T`Tālāk`, () => openMap(), T`Karte`, () => openMap());
      setTimeout(() => playScene("beaUnmask", { once: true }).then(() => showBeaBack()).then(() => playScene("homeFade1", { once: true })), 500);
    } else if (mode === "timed" && L.parseStop(stopId)?.kind === "fakeShop") {
      const id = stopId;
      els.resultKicker.textContent = T`Tirgotāja noliktava`;
      progress.done[id] = true;
      if (won) {
        els.resultTitle.textContent = T`Izturējām!`;
        lines.push([T`Monētas`, T`palika pie mums`, "perfect"]);
      } else {
        // he takes everything outside the safe, the hold too
        const hidden = Math.floor(progress.coins * artPower("pocket"));
        const lost = progress.coins - hidden;
        const bank = stockTotal(progress.stock);
        progress.coins = hidden;
        progress.stock = { rainbow: 0, nova: 0, laser: 0, fire: 0, tblast: 0, white: 0, black: 0 };
        updateWallet();
        updateBank();
        els.resultTitle.textContent = T`Tevi aplaupīja!`;
        lines.push([T`Monētas`, `−${lost}`, "bad"]);
        if (hidden) lines.push([T`Seifs`, T`+${hidden} seifā`, "pocket"]);
        if (bank) lines.push([T`Krātuve`, `−${bank}`, "bad"]);
      }
      saveProgress();
      setResultButtons(T`Tālāk`, () => openMap(), T`Karte`, () => openMap());
      setTimeout(() => playScene(won ? "fakeRevealWon" : "fakeReveal", { once: true }), 500);
    } else if (mode === "timed") {
      const kind = L.parseStop(stopId)?.kind;
      els.resultKicker.textContent = kind === "secret" ? T`Slepenais ceļš` : kind === "chase" ? T`Pakaļdzīšanās` : kind === "crackBoss" ? L.levelShape(stopId).boss.name : T`Līmenis ${levelNo}`;
      if (won) {
        const sandsBefore = artLevel("sands");
        progress.done[stopId] = true;
        // the first black room beaten: the crack under 62 closes, an outpost stands there; back along the other side
        if (stopId === L.sectorLayout(L.CRACK_SECTOR).script.crack) mapFx.reveal = [...L.sectorLayout(L.CRACK_SECTOR).script.east];
        // a sector cleared: the time sands grow by 10%
        if (artLevel("sands") > sandsBefore) {
          lines.push([T`Laika smiltis`, `${Math.round(artPower("sands") * 100)}%`, "perfect"]);
          sandsGrew = true;
        }
        // the light ship sees its own way (no word about it anywhere)
        const walked = walkLight(stopId);
        if (walked === "portal") {
          mapFx.reveal = [`${L.parseStop(stopId).sector}:gp`];
          // a portal lit: at the end the light girl, one more word each time (nine of them)
          progress.goddessPortals = Math.min(9, (progress.goddessPortals || 0) + 1);
          const say = `goddessPortal${progress.goddessPortals}`;
          setTimeout(() => playScene(say, { once: true }), 900);
        }
        else if (walked === "step") mapFx.lightNew = stopId;
        els.resultTitle.textContent = kind === "crackBoss"
          ? L.parseStop(stopId).room === "cb"
            ? T`Plaisa aizvērta!`
            : T`${L.levelShape(stopId).boss.name} uzvarēta!`
          : state.boss
          ? state.boss.kind === "goo"
            ? T`Melnais tukšums uzvarēts!`
            : T`${L.levelShape(stopId).boss.name} uzvarēts!`
          : state.perfect
            ? T`Tīrs laukums!`
            : T`Kodoli iznīcināti`;
        // no points any more: the tally is what goes into the wallet (the loot lines)
        const carry = state.score;
        if (progress.kingDue) mapFx.king = progress.kingDue;
        setResultButtons(
          T`Tālāk`,
          () => {
            // on to the road while a light path waits for its next planet: it goes out
            // (on the false merchant's detour, "on" is the detour's next planet)
            // (on a detour taken after the boss road, "on" is its next planet)
            // (a glimmer's room: back to the map, where the next glimmer lights up)
            if (["whiteRoad", "tentacle", "heroTentacle"].includes(L.parseStop(stopId)?.kind)) return void openMap();
            const next = L.crackDetour(L.CRACK_SECTOR).includes(stopId) && detourNext() ? detourNext() : sideAfter(stopId) || nextStop();
            const lightNext = lightFollow();
            if (lightNext && next !== lightNext) breakLight("away");
            startStop(next, carry);
          },
          T`Karte`,
          openMap,
        );
      } else {
        els.resultTitle.textContent =
          state.endReason === "blocked"
            ? T`Ieejas aizsprostotas`
            : state.endReason === "devoured"
              ? `${L.levelShape(stopId).boss.name} aprija kameru`
              : T`Laiks beidzās`;
        if (state.boss) lines.push([L.levelShape(stopId).boss.name, ["builder", "crystal", "eye"].includes(state.boss.kind) ? T`${state.boss.hp} dzīvības` : T`${state.boss.hp} šūnas`]);
        else lines.push([T`Palika kodoli`, `${R.coreCount(state)} no ${state.coreTotal}`]);
        // lost on the light path: it goes out
        if (lightFollow() && breakLight("lost")) lines.push([T`Gaismas ceļš`, T`izdzisa, jāsāk no sākuma`, "bad"]);
        setResultButtons(T`Mēģināt vēlreiz`, restart, T`Karte`, openMap);
      }
      saveProgress();
    } else {
      els.resultKicker.textContent = T`Puzle ${levelNo}`;
      if (won) {
        const previous = progress.puzzleBest[levelNo] || 0;
        const record = state.score > previous;
        if (record) progress.puzzleBest[levelNo] = state.score;
        saveProgress();
        // (the last of its block: the next block opens only if every room of this one is solved)
        const isLast = levelNo >= PUZZLES.length || (levelNo % PUZZLE_BLOCK === 0 && !puzzleBlockDone(puzzleBlockOf(levelNo)));
        const parDef = PUZZLES.find((x) => x.id === levelNo);
        els.resultTitle.textContent = T`Puzle atrisināta!`;
        lines.push([T`Punkti`, `${state.score}${record && previous ? T` · rekords!` : ""}`]);
        lines.push([T`Šāvieni`, `${state.shotsUsed} no ${parDef.shots}`]);
        // the stars: three for the perfect solution, two for one shot over, one for the rest
        const stars = puzzleStars(state.shotsUsed, parDef.par);
        progress.puzzleStars = progress.puzzleStars || {};
        if (stars > (progress.puzzleStars[levelNo] || 0)) progress.puzzleStars[levelNo] = stars;
        saveProgress();
        lines.push([T`Zvaigznes`, starText(stars), stars === 3 ? "good" : ""]);
        lines.push([T`Labākā sērija`, `×${Math.max(1, state.bestCombo)}`]);
        // the block's last room solved: the block's own prize
        const blockPrize = puzzleBlockCheck(levelNo);
        if (blockPrize) {
          saveProgress();
          updateWallet();
          lines.push([T`${puzzleBlockOf(levelNo) + 1}. bloks atrisināts!`, `+${blockPrize.coins}`, "coin"]);
          lines.push([T`Bloka balva`, `+${blockPrize.gems}`, "gem"]);
          sound.play("artifact");
        }
        setResultButtons(isLast ? T`Puzles` : T`Nākamā puzle`, isLast ? () => openPuzzles() : () => startPuzzle(levelNo + 1), T`Vēlreiz`, restart);
      } else {
        els.resultTitle.textContent = state.endReason === "blocked" ? T`Ieejas aizsprostotas` : T`Šāvieni beigušies`;
        lines.push(state.clearAll ? [T`Palika bumbas`, String(state.cells.filter((c) => c && c.type === "normal").length)] : [T`Palika kodoli`, `${R.coreCount(state)} no ${state.coreTotal}`]);
        lines.push([T`Punkti`, state.score]);
        // (the last shot can be taken back: one wrong ball need not cost the whole puzzle)
        if (undoStack.length) setResultButtons(T`Gājiens atpakaļ`, () => undoShot(), T`Mēģināt vēlreiz`, restart);
        else setResultButtons(T`Mēģināt vēlreiz`, restart, T`Puzles`, () => openPuzzles(puzzleBlockOf(levelNo)));
      }
    }

    lines.push(...loot);
    // a won level goes straight back to the map; the next room is one tap away
    if (mode === "timed" && won && ambushId === null) {
      finishLevel({ title: els.resultTitle.textContent, lines });
      if (sandsGrew) afterTally().then(() => playScene("gotSands", { once: true }));
      sandsGrew = false;
      if (isQuestAsk(nextStop())) afterTally().then(() => setTimeout(openQuest, 700));
      else if (trapId !== null) setTimeout(() => playScene("trapBroken", { once: true }), 600);
      else if (L.parseStop(stopId)?.kind === "crackBoss") {
        const room = L.parseStop(stopId).room;
        afterTally().then(() => playScene(room === "cx" ? "crackBigWon" : room === "cm" ? "crackMonsterWon" : "crackWon", { once: true }));
      }
      else if (/:boss$/.test(stopId)) {
        // the end of a sector: he shows up beside us, mocks us, and is gone in a red flash
        const done = L.parseStop(stopId).sector;
        if (done === 9) {
          // the black hole is closed: the end of the voyage
          // (then the map: the hole still open, and Brūss flies into it)
          // (no end card: the map stays open, old Brūss and Pablo fly on)
          afterTally()
            .then(() => playScene("boss10", { once: true }))
            .then(() => finaleEnd());
          return;
        }
        const scene = `boss${done + 1}`;
        const mock = STORY.SCENES[scene] && !progress.seen[`scene:${scene}`];
        afterTally()
          .then(() => (mock ? wait(600).then(() => starMap.playVillainMock(VILLAIN_SHIP, () => playScene(scene, { once: true }))) : null))
          // then, slowly, on black: the next chapter
          .then(() => chapterCard(done + 1));
      }
      return;
    }
    els.resultLines.innerHTML = "";
    for (const [label, value, tone] of lines) {
      const row = document.createElement("div");
      if (tone) row.className = `line-${tone}`;
      row.innerHTML = "<dt></dt><dd></dd>";
      row.firstChild.textContent = label;
      row.lastChild.textContent = value;
      els.resultLines.appendChild(row);
    }
    els.resultSheet.hidden = false;
    sound.duck(true);
    els.resultPrimary.focus();
  }

  /** The end: on black, slowly, the last words (a tap closes it). */
  /** The very end: on the map, the fleet below, the rattler into the hole; light; silence. */
  /** The friends' farewell at the very end: each its ship, each a word, then off its own way. */
  const FINALE_GOODBYE = [
    { ship: "black", name: "Pirāti", img: "assets/cast/bzz-cry.webp", say: "Caurums ir aizvērts!!!" },
    { ship: "stranger", name: "Kais", img: "assets/cast/kaija-sad.webp", img2: "assets/cast/stranger-calm.webp", say: "Es stāstīšu par tevi katram, ko satikšu." },
    { ship: "light", name: "Vanillo un Bullis", img: "assets/cast/parrot-badge.webp", img2: "assets/cast/guard-offer.webp", say: "Viņš paveica neiespējamo. Lieta slēgta." },
    { ship: "maximus", name: "Rex", img: "assets/cast/rex-offer.webp", say: "Arēnā viņu vienmēr godās kā varoni." },
    { ship: "light", name: "Bārmenis", img: "assets/cast/bartender-cheers.webp", say: "… Paldies par visu, varenais kosmosa klejotāj!" },
    // (Bea flies last)
    { ship: "king", name: "Bea", img: "assets/cast/bea-cry.webp", say: "Viņš bija labākais pirāts, kādu esmu satikusi." },
  ];
  // between the ships leaving: who made it, over the map
  const MAP_CREDITS = [
    [T`Spēli veidoja`, "Andors"],
    [T`Kodēja`, "Claude"],
    [T`Attēlus veidoja`, "chat GPT"],
    [T`Stāsts un tēli`, "Andors"],
    [T`Galvenajā lomā`, T`Brūss`],
    [T`Akvārijā`, "Pablo"],
  ];
  /** A credit over the map: it comes up, stays a little, and fades. */
  async function mapCredit(k) {
    const c = MAP_CREDITS[k];
    if (!c) return;
    const box = document.createElement("div");
    box.className = "map-credit";
    box.innerHTML = "<small></small><b></b>";
    box.querySelector("small").textContent = c[0];
    box.querySelector("b").textContent = c[1];
    document.body.appendChild(box);
    await heroSleep(3250);
    box.classList.add("out");
    setTimeout(() => box.remove(), 1400);
    await heroSleep(800);
  }
  async function finaleEnd() {
    finaleEnding = true;
    openMap();
    await new Promise((r) => setTimeout(r, 900));
    // the fleet: the friends who fought with us, each in a ship, and last old Brūss's red ship (it stays)
    const fleet = FINALE_GOODBYE.map((x) => SHIP_ART[x.ship].top);
    fleet.push(SHIP_ART.oldred.top);
    await starMap.playFinaleEnd({
      boss: `${L.FINALE_SECTOR}:boss`,
      fleet,
      rattler: SHIP_ART[FIRST_SHIP].top,
      talk: () => playScene("finaleEnd"),
      flash: finaleLight10,
      after: () => {
        brussFlown = true;
        applyLooks();
        return playScene("finaleAfter");
      },
      goodbye: (k) => finaleSay(FINALE_GOODBYE[k], 4050),
      credit: mapCredit,
      farewell: finaleFarewell,
    });
    // the old rattler is gone with him: old Brūss and Pablo fly on in what is left
    progress.brussGone = true;
    applyLooks();
    progress.ships = progress.ships.filter((x) => x !== FIRST_SHIP);
    if (progress.ship === FIRST_SHIP || !progress.ships.includes(progress.ship)) progress.ship = progress.ships.includes("oldred") ? "oldred" : progress.ships[0] || progress.ship;
    saveProgress();
    finaleEnding = false;
    openMap();
  }
  /**
   * Up close: the old rattler half way to the crack switches on the light
   * speed (the stars stream past, a light line stays behind it), shoots into
   * the crack, a small blast there, and at once a huge one (finaleLight10).
   */
  async function finaleDash() {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const box = document.createElement("div");
    box.className = "finale-dash";
    const streaks = Array.from({ length: 26 }, (_, k) => `<i style="left:${(k * 37) % 100}%;animation-delay:${((k * 0.137) % 0.9).toFixed(2)}s;height:${18 + ((k * 13) % 40)}vh"></i>`).join("");
    box.innerHTML = `<div class="fd-stars">${streaks}</div><img class="fd-crack" alt="" src="assets/map/rift-1.webp" /><i class="fd-trail"></i><img class="fd-ship" alt="" src="${SHIP_ART[FIRST_SHIP].top}" /><i class="fd-pop"></i>`;
    document.body.appendChild(box);
    await sleep(1600);
    box.classList.add("go");
    sound.play("laser");
    await sleep(1700);
    box.classList.add("pop");
    sound.play("bossHit");
    await sleep(450);
    setTimeout(() => box.remove(), 900);
  }
  /**
   * The last of it: the dark comes down slowly; Brūss himself (the real cat's
   * picture) with a line; his years; the end; the names, fast; and then what
   * the voyage came to (each sector's share, the titles won), and on we fly.
   */
  /** After the end, the last planet tapped: in the dark, his words, his photo and years, "the end". */
  async function brussMemorial() {
    if (document.querySelector(".finale-farewell")) return;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const box = document.createElement("div");
    box.className = "finale-farewell";
    box.innerHTML = `<div class="ff-photo"><img alt="" src="assets/story/bruss.webp" /><p class="ff-years"><b></b><small>2021–2026</small></p></div><p class="ff-line"></p><div class="ff-credits"><p class="ff-end"><b></b></p></div>`;
    box.querySelector(".ff-photo img").addEventListener("error", (e) => e.target.remove());
    box.querySelector(".ff-years b").textContent = T`Brūss`;
    box.querySelector(".ff-end b").textContent = T`BEIGAS`;
    const line = box.querySelector(".ff-line");
    document.body.appendChild(box);
    sound.duck(true);
    // (a tap ends it at any time)
    let done = false;
    box.addEventListener("click", () => (done = true));
    const nap = async (ms) => {
      for (let t = 0; t < ms && !done; t += 100) await sleep(100);
    };
    await nap(1800);
    line.textContent = T`Es ticu, ka Tu kaut kur glāb citas galaktikas.`;
    line.classList.add("on");
    await nap(4800);
    line.classList.remove("on");
    await nap(1200);
    box.classList.add("photo");
    await nap(6000);
    box.classList.remove("photo");
    await nap(1400);
    box.classList.add("ending");
    await nap(3600);
    box.classList.add("out");
    sound.duck(false);
    setTimeout(() => box.remove(), 900);
  }
  /** A sector's rooms (every planet, side room, chest, mine, tentacle…) and how many of them are done, in %. */
  function roomShare(sector) {
    const ids = new Set();
    const walk = (o, d) => {
      if (d > 6 || o == null) return;
      if (typeof o === "string") {
        if (o.startsWith(`${sector}:`) && !/:(f\d+|q|shop|x)$/.test(o)) ids.add(o);
        return;
      }
      if (typeof o === "object") for (const v of Object.values(o)) walk(v, d + 1);
    };
    walk(L.sectorLayout(sector), 0);
    walk(L.extrasFor(sector, progress.routes), 0);
    const all = [...ids];
    return all.length ? Math.round((100 * all.filter((id) => progress.done[id]).length) / all.length) : 0;
  }
  /**
   * The very end, in the dark: his words, his photo and his years; then
   * "the end", alone, going up off the screen, and after it from below the
   * names; then how much of the voyage is done; then old Brūss offers his ship.
   */
  async function finaleFarewell() {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const box = document.createElement("div");
    box.className = "finale-farewell";
    box.innerHTML = `<div class="ff-photo"><img alt="" src="assets/story/bruss.webp" /><p class="ff-years"></p></div><p class="ff-line"></p><div class="ff-credits"></div><div class="ff-sum" hidden></div>`;
    const img = box.querySelector(".ff-photo img");
    img.addEventListener("error", () => img.remove());
    const line = box.querySelector(".ff-line");
    document.body.appendChild(box);
    sound.duck(true);
    await sleep(2600);
    const say = async (text, hold) => {
      line.textContent = text;
      line.classList.add("on");
      await sleep(hold);
      line.classList.remove("on");
      await sleep(1400);
    };
    await say(T`Es ticu, ka Tu kaut kur glāb citas galaktikas.`, 5200);
    // Brūss, and under him his years
    box.querySelector(".ff-years").innerHTML = `<b></b><small></small>`;
    box.querySelector(".ff-years b").textContent = T`Brūss`;
    box.querySelector(".ff-years small").textContent = "2021–2026";
    box.classList.add("photo");
    await sleep(6500);
    box.classList.remove("photo");
    await sleep(1600);
    // "the end", alone; up it goes, and when it has left the screen the names follow from below
    const credits = box.querySelector(".ff-credits");
    credits.innerHTML = `<p class="ff-end"><b></b></p><div class="ff-gap"></div>` + CREDITS.map(([a, b]) => `<p><small>${a}</small><b>${b}</b></p>`).join("");
    credits.querySelector(".ff-end b").textContent = T`BEIGAS`;
    box.classList.add("ending");
    await sleep(3200);
    box.classList.add("rolling");
    await sleep(CREDITS_ROLL_MS);
    box.classList.remove("rolling");
    credits.style.visibility = "hidden";
    // what the voyage came to: the rooms done, per sector
    const sum = box.querySelector(".ff-sum");
    const shares = Array.from({ length: L.FINALE_SECTOR + 1 }, (_, k) => roomShare(k));
    const total = Math.round(shares.reduce((a, b) => a + b, 0) / shares.length);
    const rows = shares.map((p, k) => `<li><span>${k + 1}. ${SECTORS.sectorFor(k).name}</span><b>${p}%</b></li>`).join("");
    sum.innerHTML = `<h2></h2><p class="ff-role"></p><ul class="ff-sectors">${rows}</ul><p class="ff-total"><span></span><b>${total}%</b></p><button type="button" class="ff-go"></button>`;
    sum.querySelector("h2").textContent = T`Ceļojums`;
    // who we were: pirate or treasure hunter, whichever we were the longer
    const roles = progress.roleLevels || { pirate: 0, hunter: 0 };
    const pirate = roles.pirate + roles.hunter ? roles.pirate > roles.hunter : Boolean(progress.pirateStatus);
    sum.querySelector(".ff-role").textContent = pirate ? T`Tu biji pirāts.` : T`Tu biji dārgumu mednieks.`;
    sum.querySelector(".ff-total span").textContent = T`Kopā`;
    sum.querySelector(".ff-go").textContent = T`Tālāk`;
    sum.hidden = false;
    await new Promise((r) => sum.querySelector(".ff-go").addEventListener("click", r, { once: true }));
    // the red ship: old Brūss offers it
    sum.innerHTML = `<img class="ff-ship" alt="" src="${SHIP_ART.oldred.art}" /><div class="ff-offer"><img alt="" src="assets/cast/oldbruss-offer.webp" /><p></p></div><button type="button" class="ff-go"></button>`;
    sum.querySelector(".ff-offer p").textContent = T`Viņa darbs nav pabeigts. Ņem manu kuģi, draugs. Lidosim un pabeigsim visu, kas palika.`;
    sum.querySelector(".ff-go").textContent = T`Lidot!`;
    sum.classList.add("offer");
    await new Promise((r) => sum.querySelector(".ff-go").addEventListener("click", r, { once: true }));
    if (!progress.ships.includes("oldred")) progress.ships.push("oldred");
    markShipSeen("oldred");
    progress.ship = "oldred";
    saveProgress();
    box.classList.add("out");
    sound.duck(false);
    setTimeout(() => box.remove(), 900);
  }

  /** The end titles: who made the game (a name stays a name). */
  const CREDITS = [
    ["", "SPACE SLIDERS"],
    [T`Spēli veidoja`, "Andors"],
    [T`Stāsts un tēli`, "Andors"],
    [T`Kodēja`, "Claude"],
    [T`Attēlus veidoja`, "GPT"],
    [T`Galvenajā lomā`, T`Brūss`],
    [T`Akvārijā`, "Pablo"],
    [T`Šīs dimensijas Brūss`, T`Vecais Brūss`],
    [T`Pirātu karalis`, "Bea"],
    [T`Zaglis`, "Kais"],
    [T`Pirātu kapteinis`, T`Kapteinis Bzz`],
    [T`Policija`, T`Vanillo un Bullis`],
    [T`Arēnas čempions`, "Rex"],
    [T`Bārmenis`, T`Bārmenis`],
    [T`Tirgonis`, T`Tirgonis`],
    [T`Gaisma`, T`Gaismas meitene`],
    [T`Melnajā caurumā`, T`Tas, kas neizdziest`],
    [T`Paldies`, T`visiem, kas lidoja ar mums`],
    [T`Veltīts`, T`manam runcim Brūsam`],
  ];
  const CREDITS_ROLL_MS = 34000;
  /** The rattler's blast in the crack: it turns into a white light over everything for some ten seconds; a voice calls him. */
  async function finaleLight10() {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const box = document.createElement("div");
    box.className = "finale-whiteout";
    box.innerHTML = `<i class="fw-blast"></i>`;
    document.body.appendChild(box);
    sound.play("nova");
    setTimeout(() => sound.play("bossWall"), 250);
    sound.duck(true);
    document.body.classList.add("finale-shake");
    setTimeout(() => document.body.classList.remove("finale-shake"), 1200);
    // blinded: nothing but white, and silence, a long while
    await sleep(2200 + 6500);
    // (in the light, the voices: the usual talk at the bottom)
    document.body.classList.add("finale-glow");
    await playScene("finaleCry");
    document.body.classList.remove("finale-glow");
    await sleep(1500);
    box.classList.add("out");
    await sleep(2600);
    box.remove();
    sound.duck(false);
  }
  function endCard() {
    return new Promise((resolve) => {
      const card = document.createElement("div");
      card.className = "chapter-card";
      card.innerHTML = '<div class="chapter-inner"><p class="chapter-no"></p><p class="chapter-name"></p></div>';
      card.classList.add("the-end");
      card.querySelector(".chapter-no").textContent = T`BEIGAS`;
      card.querySelector(".chapter-name").textContent = T`Paldies, ka lidoji kopā ar Brūsu un Pablo`;
      document.body.appendChild(card);
      card.addEventListener("click", () => {
        card.classList.add("out");
        setTimeout(() => (card.remove(), resolve()), 1200);
      });
    });
  }

  /**
   * A new sector begins: on a black screen, slowly, "2. NODAĻA" and the
   * sector's name (once per sector; a tap hurries it).
   */
  function chapterCard(sector) {
    const key = `chapter:${sector}`;
    if (progress.seen[key] || sector >= SECTORS.SECTORS.length) return Promise.resolve();
    progress.seen[key] = true;
    saveProgress();
    return new Promise((resolve) => {
      const card = document.createElement("div");
      card.className = "chapter-card";
      card.innerHTML = '<div class="chapter-inner"><p class="chapter-no"></p><p class="chapter-name"></p></div>';
      card.querySelector(".chapter-no").textContent = T`${sector + 1}. NODAĻA`;
      card.querySelector(".chapter-name").textContent = SECTORS.sectorFor(sector).name;
      document.body.appendChild(card);
      sound.duck(true);
      let gone = false;
      const end = () => {
        if (gone) return;
        gone = true;
        card.classList.add("out");
        setTimeout(() => {
          card.remove();
          sound.duck(overlayOpen());
          resolve();
        }, 1200);
      };
      card.addEventListener("click", end);
      setTimeout(end, 5200);
    });
  }

  function setResultButtons(primaryText, primaryFn, secondaryText, secondaryFn) {
    els.resultPrimary.textContent = primaryText;
    els.resultSecondary.textContent = secondaryText;
    els.resultPrimary.onclick = primaryFn;
    els.resultSecondary.onclick = secondaryFn;
  }

  // ---------- menu ----------

  /** Settings: sound, aiming help, progress (and the development tools). */
  function openMenu() {
    closeSheets();
    renderAssistPicker();
    renderSoundToggles();
    renderLangPicker();
    armReset(false);
    els.menuSheet.hidden = false;
    sound.duck(true);
  }

  /**
   * The puzzles come in blocks of PUZZLE_BLOCK rooms: a block opens once the
   * one before it is all solved, and a block solved to its last room pays a
   * prize of its own (once).
   */
  const PUZZLE_BLOCK = 15;
  /** A solved puzzle's stars: 3 = in the perfect number of shots, 2 = one over, 1 = solved. */
  const puzzleStars = (used, par) => (used <= par ? 3 : used <= par + 1 ? 2 : 1);
  const starText = (n) => "★".repeat(n) + "☆".repeat(3 - n);
  /** A puzzle shot that takes this many balls (and more) is shouted; the most ever is the record. */
  const PUZZLE_BIG_SHOT = 10;
  const puzzleBlockOf = (id) => Math.floor((id - 1) / PUZZLE_BLOCK);
  const puzzleBlockPrize = (b) => ({ coins: 1500 + 1000 * b, gems: 15 + 5 * b });
  const puzzleBlockDone = (b) => PUZZLES.filter((x) => puzzleBlockOf(x.id) === b).every((x) => progress.puzzleBest[x.id]);
  const puzzleBlockOpen = (b) => b === 0 || puzzleBlockDone(b - 1);
  /** A block just solved to its last room: its prize, once. */
  function puzzleBlockCheck(id) {
    const b = puzzleBlockOf(id);
    progress.puzzleBlocks = progress.puzzleBlocks || {};
    if (progress.puzzleBlocks[b] || !puzzleBlockDone(b)) return null;
    progress.puzzleBlocks[b] = true;
    treatBruss();
    const prize = puzzleBlockPrize(b);
    progress.coins += prize.coins;
    progress.gems += prize.gems;
    return prize;
  }
  /** The puzzles: ten blocks to start with; a block opens its fifteen rooms; the next opens once it is solved. */
  const PUZZLE_BLOCKS_SHOWN = 10;
  function openPuzzles(block = null) {
    closeSheets();
    els.levelGrid.innerHTML = "";
    els.levelGrid.classList.toggle("blocks", block === null);
    const have = Math.ceil(PUZZLES.length / PUZZLE_BLOCK);
    if (block === null) {
      if (progress.puzzleRecord) {
        const rec = document.createElement("p");
        rec.className = "puzzle-record";
        rec.textContent = T`Rekords: ${progress.puzzleRecord} bumbas vienā šāvienā`;
        els.levelGrid.appendChild(rec);
      }
      for (let b = 0; b < Math.max(PUZZLE_BLOCKS_SHOWN, have); b++) {
        const rooms = PUZZLES.filter((x) => puzzleBlockOf(x.id) === b);
        const solved = rooms.filter((x) => progress.puzzleBest[x.id]).length;
        const open = rooms.length && puzzleBlockOpen(b);
        const done = Boolean(progress.puzzleBlocks?.[b]);
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = `puzzle-block${open ? "" : " locked"}${done ? " done" : ""}${rooms.length ? "" : " soon"}`;
        tile.innerHTML = `<b>${b + 1}</b><span></span><small></small>`;
        tile.querySelector("span").textContent = T`bloks`;
        tile.querySelector("small").textContent = !rooms.length ? T`drīzumā` : open ? `${solved}/${rooms.length}${done ? " ✓" : ""}` : "🔒";
        tile.disabled = !open;
        tile.addEventListener("click", () => open && openPuzzles(b));
        els.levelGrid.appendChild(tile);
      }
    } else {
      const back = document.createElement("button");
      back.type = "button";
      back.className = "puzzle-back";
      const prize = puzzleBlockPrize(block);
      back.textContent = T`← ${block + 1}. bloks · balva ${prize.coins} monētas un ${prize.gems} dimanti`;
      back.addEventListener("click", () => openPuzzles());
      els.levelGrid.appendChild(back);
      PUZZLES.filter((x) => puzzleBlockOf(x.id) === block).forEach((level) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "level-btn";
        btn.innerHTML = `<span class="lvl-no">${level.id}</span><span class="lvl-name"></span>`;
        btn.lastChild.textContent = level.name;
        const got = (progress.puzzleStars || {})[level.id] || (progress.puzzleBest[level.id] ? 1 : 0);
        if (got) {
          const st = document.createElement("span");
          st.className = "lvl-stars";
          st.textContent = starText(got);
          btn.appendChild(st);
        }
        btn.classList.toggle("current", mode === "puzzle" && level.id === levelNo);
        btn.classList.toggle("done", Boolean(progress.puzzleBest[level.id]));
        const best = progress.puzzleBest[level.id];
        btn.setAttribute("aria-label", T`Puzle ${level.id}, ${level.name}${best ? T`, rekords ${best}` : ""}`);
        btn.addEventListener("click", () => startPuzzle(level.id));
        els.levelGrid.appendChild(btn);
      });
    }
    els.puzzleSheet.hidden = false;
    sound.duck(true);
    els.puzzleSheet.querySelector("button:not([disabled])")?.focus();
  }

  // ---------- lobby ----------

  /** The home screen: the voyage, the garage, the big shop and the puzzles. */
  function openLobby() {
    mark("lobby");
    if (mineRun && state.status === "playing") {
      setMessage(T`Vispirms pabeidz raktuvju maiņu.`, "bad");
      return;
    }
    // once the first shot is fired there is no running away (before it, the fight just waits)
    if ((ambushId || pirateId) && state.status === "playing" && state.shotsUsed > 0) {
      setMessage(T`No pirātiem nevar aizbēgt!`, "bad");
      return;
    }
    closeSheets();
    closeMap();
    renderLobby();
    els.lobbyScreen.hidden = false;
    document.body.classList.add("lobby-open");
    // the lobby's picture covers the whole sky: no need to draw it
    space.setPaused(true);
    sound.duck(true);
    dailyGift();
  }

  /**
   * Pablo's daily allowance: the first lobby of each day pays out, a little
   * more every day in a row (seven days, then round again); a day missed
   * starts the row over. Day by the phone's own calendar; a clock set back
   * pays nothing.
   */
  const DAILY = [60, 80, 100, 130, 160, 200, 400];
  const DAILY_GEMS = 3; // with the seventh day
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  function dailyGift() {
    if (!progress.tutorialDone || document.querySelector(".daily-card")) return;
    const today = dayKey();
    const d = progress.daily || { last: "", row: 0 };
    if (d.last >= today) return;
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const kept = d.last === dayKey(y);
    const row = kept ? (d.row % DAILY.length) + 1 : 1;
    const coins = DAILY[row - 1];
    const gems = row === DAILY.length ? DAILY_GEMS : 0;
    const line = row === DAILY.length ? T`Septītā diena. Pablo vajag ārstu.` : !kept && d.last ? T`Vakar nebiji. Pablo priecājās.` : T`Pablo dala. Raud, bet dala.`;
    const box = document.createElement("div");
    box.className = "daily-card";
    // today's own prize big in the middle, the week's days under it (taken ones ticked, today's lit)
    box.innerHTML = `<div class="daily-in v2"><i class="daily-rays" aria-hidden="true"></i><img alt="" /><small></small><h3></h3><p></p><div class="daily-hero"><svg aria-hidden="true"><use href="#i-coin"/></svg><b></b><span hidden><svg aria-hidden="true"><use href="#i-gem"/></svg><em></em></span></div><ol></ol><button type="button" class="btn primary"></button></div>`;
    box.querySelector(".daily-hero b").textContent = `+${coins}`;
    if (gems) {
      box.querySelector(".daily-hero span").hidden = false;
      box.querySelector(".daily-hero em").textContent = `+${gems}`;
    }
    box.querySelector("img").src = STORY.CAST.pablo.poses[row === DAILY.length ? "scared" : "greedy"];
    box.querySelector("small").textContent = T`Pablo kase`;
    box.querySelector("h3").textContent = T`${row}. diena`;
    box.querySelector("p").textContent = line;
    DAILY.forEach((c, k) => {
      const li = document.createElement("li");
      li.className = `${k + 1 < row ? "got" : k + 1 === row ? "now" : ""}${k + 1 === DAILY.length ? " last" : ""}`;
      li.innerHTML = `<b>${k + 1 === row ? T`Šodien` : T`${k + 1}. d.`}</b><svg aria-hidden="true"><use href="#${k + 1 < row ? "i-check" : "i-coin"}"/></svg><i>${c}</i>${k + 1 === DAILY.length ? `<em><svg aria-hidden="true"><use href="#i-gem"/></svg>+${DAILY_GEMS}</em>` : ""}`;
      box.querySelector("ol").appendChild(li);
    });
    const btn = box.querySelector("button");
    btn.textContent = T`Paņemt`;
    btn.addEventListener("click", () => {
      progress.daily = { last: today, row };
      progress.coins += coins;
      progress.gems += gems;
      saveProgress();
      sound.play("chest");
      updateWallet();
      renderLobby();
      for (const el of [els.lobbyCoin?.parentElement, gems ? els.lobbyGem?.parentElement : null]) if (el) view.retrigger?.(el, "bump");
      box.classList.add("out");
      setTimeout(() => box.remove(), 350);
    });
    document.body.appendChild(box);
  }

  function closeLobby() {
    if (els.lobbyScreen.hidden) return;
    lobbyClosedAt = performance.now();
    els.lobbyScreen.hidden = true;
    document.body.classList.remove("lobby-open");
    space.setPaused(document.body.classList.contains("room-pic") && els.mapScreen.hidden);
    sound.duck(overlayOpen());
  }

  /** Map or lobby on screen: music stays quiet, the clock stays still. */
  function overlayOpen() {
    return !els.mapScreen.hidden || !els.lobbyScreen.hidden || !els.realmScreen.hidden;
  }

  /** Something worth a meal: for a while after it, Brūss is found eating on the couch. */
  function treatBruss() {
    progress.eatUntil = Date.now() + 15 * 60 * 1000;
  }
  function lobbyAct() {
    // lost three times running: under the blanket (until a level is won)
    if ((progress.loseStreak || 0) >= 3) return "hide";
    if ((progress.eatUntil || 0) > Date.now()) return "eat";
    // (and now and then, for no reason at all)
    const r = Math.random();
    return r < 0.15 ? "eat" : r < 0.42 ? "window" : "sleep";
  }
  /**
   * What Brūss writes on the fogged glass: short (two short lines at most),
   * chosen by how things stand; or a doodle (a tally of bosses beaten, a
   * heart, a pirate skull). A new one each time round.
   */
  const WIN_DOODLE = {
    heart: "M50 78 C20 58 8 40 22 26 C34 15 46 22 50 32 C54 22 66 15 78 26 C92 40 80 58 50 78 Z",
    skull: "M30 52 C22 30 34 14 50 14 C66 14 78 30 70 52 L66 52 L66 64 L34 64 L34 52 Z M40 38 a5 5 0 1 0 0.1 0 M60 38 a5 5 0 1 0 0.1 0 M47 50 L50 44 L53 50 M18 74 L82 86 M82 74 L18 86",
  };
  function windowNotes() {
    const notes = [];
    const lost = progress.loseStreak || 0;
    if (lost >= 1) notes.push(T`PALĪGĀ`, "SOS");
    if (progress.coins < 300) notes.push(T`PĀRDODU / ZIVI`, T`AIZŅEMOS. / NEATDOŠU.`);
    const sector = L.parseStop(nextStop() || "0:r1")?.sector || 0;
    if (sector === 7 && !progress.done["7:mo"]) notes.push(T`TAUSTEKĻI = / ZIVIS?`);
    notes.push(T`NETUVOJIES! / NIKNA ZIVS`, T`NEBAROT / ZIVI`, T`ŠEIT BIJA / BRŪSS`, T`NEZINĀMAIS / SMIRD`);
    if (sector >= 3) notes.push(T`ES ESMU / LEĢENDA`);
    // the doodles: a tally of the bosses beaten, a heart, a pirate's skull
    const bosses = Object.keys(progress.done).filter((id) => /:boss$/.test(id)).length;
    if (bosses) notes.push({ tally: Math.min(bosses, 10) });
    notes.push({ doodle: "heart" });
    if (Object.values(progress.pirates || {}).length) notes.push({ doodle: "skull" });
    return notes;
  }
  let winNoteAt = 0;
  function nextWindowNote() {
    const ink = $("winInk");
    if (!ink) return;
    const notes = windowNotes();
    const n = notes[winNoteAt++ % notes.length];
    // the holes in the fog (black in its mask): two lines of text, or a doodle's strokes
    let holes = "";
    if (typeof n === "string") {
      const lines = n.split(" / ");
      const one = lines.length === 1;
      holes = lines
        .map((line, k) => {
          const y = one ? 78 : 52 + k * 58;
          const fit = line.length > 4 ? ` textLength="190" lengthAdjust="spacingAndGlyphs"` : "";
          return `<text x="${fit ? 5 : 100}" y="${y}" text-anchor="${fit ? "start" : "middle"}"${fit}>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
        })
        .join("");
    } else if (n.tally) {
      for (let k = 0; k < n.tally; k++) {
        const g = Math.floor(k / 5);
        const i = k % 5;
        const x0 = 16 + g * 94;
        holes += i < 4 ? `<path d="M${x0 + i * 18} 22 L${x0 + i * 18 - 4} 104"/>` : `<path d="M${x0 - 12} 92 L${x0 + 70} 34"/>`;
      }
    } else holes = `<path transform="translate(50 6) scale(1.1)" d="${WIN_DOODLE[n.doodle]}"/>`;
    ink.innerHTML = `<svg viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="winFogG"><stop offset="0" stop-color="#e2ecfb" stop-opacity="0.82"/><stop offset="0.72" stop-color="#e2ecfb" stop-opacity="0.66"/><stop offset="1" stop-color="#dbe8fb" stop-opacity="0"/></radialGradient>
        <mask id="winHoles" maskUnits="userSpaceOnUse" x="-20" y="-20" width="240" height="160">
          <rect x="-20" y="-20" width="240" height="160" fill="#fff"/>
          <g fill="#000" stroke="#000" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" font-family="Manrope, system-ui, sans-serif" font-weight="800" font-size="52">${holes}</g>
          <rect class="wipe2" x="${typeof n === "string" ? 128 : 120}" y="${typeof n === "string" && !n.includes(" / ") ? -20 : 62}" width="${typeof n === "string" ? 78 : 86}" height="${typeof n === "string" && !n.includes(" / ") ? 160 : 78}" fill="#fff"/>
        </mask>
      </defs>
      <ellipse cx="100" cy="62" rx="118" ry="76" fill="url(#winFogG)" mask="url(#winHoles)"/>
    </svg>`;
    // (text: its strokes only thin the letters a little; doodles are strokes alone)
    if (typeof n === "string") ink.querySelector("g").setAttribute("stroke-width", "2");
  }
  function pabloAct() {
    if (progress.coins < 300) return "dead";
    if (els.lobbyRoom.dataset.act === "window" || (progress.piranhaUntil || 0) > Date.now()) return "piranha";
    if (hasStatus("rich") || (progress.kingUntil || 0) > Date.now()) return "king";
    return null;
  }
  // (the page never stays slid sideways: iOS can pan it a little when something sticks out)
  addEventListener("scroll", () => {
    if (scrollX) scrollTo(0, scrollY);
  }, { passive: true });
  // ---------- big deals for the rich: the merchant at 30k and 60k, Rex at 100k ----------
  const DEAL_KIT = { price: 20000, stock: { nova: 10, laser: 10, fire: 5, rainbow: 10 }, capsules: { 50: 2 }, gems: 10 };
  const DEAL_MINES = 60000;
  const DEAL_ARENA = 100000;
  const DEAL_AGAIN_MS = 24 * 3600 * 1000;
  /** Kais sells his ship once the purse holds this much. */
  const KAI_SHIP_PRICE = 30000;
  const KAI_TOP = "assets/ships/kai-top.webp";
  /** We met Kais and he is not locked up somewhere: with 30k in the purse he flies in and sells his ship. */
  function kaiSells() {
    if (storyFlight || progress.ships.includes("kai") || progress.coins < KAI_SHIP_PRICE) return false;
    // (never over another talk)
    if (!els.comic.hidden || !els.storySheet.hidden) return false;
    if (!progress.seen["scene:kaijaAsk"] || progress.brussGone) return false;
    // (in the pirates' jail he sells nothing)
    if (progress.police && !progress.done[JAIL]) return false;
    progress.deals = progress.deals || {};
    if (Date.now() < (Number(progress.deals.kaiAsked) || 0) + DEAL_AGAIN_MS) return false;
    progress.deals.kaiAsked = Date.now();
    saveProgress();
    storyFlight = true;
    afterTally()
      .then(() =>
        starMap.playVillainMock(KAI_TOP, async () => {
          await playScene(progress.seen["scene:kaiSells"] ? "kaiSellsAgain" : "kaiSells");
          const yes = await dealOffer({ face: STORY.CAST.kaija.poses.scheme, name: "Kais", text: T`Zelta Kauliņš. Zelts, samts, šampanietis. Lido. Pārsvarā.`, price: KAI_SHIP_PRICE, label: T`Pirkt kuģi` });
          if (yes) {
            if (!progress.ships.includes("kai")) progress.ships.push("kai");
            markShipSeen("kai");
            saveProgress();
            await playScene("kaiSold", { once: true });
            await new Promise((done) => story({ kicker: T`Jauns kuģis!`, title: T`Zelta Kauliņš`, text: SHIPS.find((x) => x.id === "kai").blurb, art: shipArt("kai"), yes: T`Lidot ar to`, no: T`Paturēt savējo`, onYes: () => (chooseShip("kai"), done()), onNo: () => done() }));
          } else await playScene("kaiNotSold");
        }),
      )
      .finally(() => {
        storyFlight = false;
        updateWallet();
      });
    return true;
  }
  /** Kais has robbed us: his golden ship over ours, a last word, and off to the next sector. */
  function kaiAway() {
    if (storyFlight || !progress.kaiAwayDue) return false;
    delete progress.kaiAwayDue;
    saveProgress();
    storyFlight = true;
    afterTally()
      .then(() => starMap.playVillainMock(KAI_TOP, () => playScene("kaiAway")))
      .finally(() => (storyFlight = false));
    return true;
  }
  const ARENA_OWNER_DAILY = 2000;
  /** A deal on a card: a face, words, a price; resolves true when bought (the coins are taken). */
  function dealOffer({ face, name, text, price, label }) {
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "ad-offer deal";
      box.innerHTML = `<div class="ad-offer-card"><img class="deal-face" alt="" src="${face}" /><h3></h3><p></p><button type="button" class="btn primary ad-yes"></button><button type="button" class="btn secondary ad-no"></button></div>`;
      box.querySelector("h3").textContent = name;
      box.querySelector("p").textContent = text;
      box.querySelector(".ad-yes").textContent = `${label} · ${price}`;
      box.querySelector(".ad-no").textContent = T`Varbūt vēlāk`;
      document.body.appendChild(box);
      box.querySelector(".ad-no").onclick = () => (box.remove(), done(false));
      box.querySelector(".ad-yes").onclick = () => {
        if (progress.coins < price) return sound.play("refuse");
        progress.coins -= price;
        saveProgress();
        updateWallet();
        sound.play("levelUp");
        box.remove();
        done(true);
      };
    });
  }
  /** In a shop, with the purse full: the merchant's big kit (30k), then all the mines (60k). Once each, until bought. */
  async function merchantDeals() {
    progress.deals = progress.deals || {};
    const face = STORY.CAST[voiceCast].poses.offer || STORY.CAST[voiceCast].poses[Object.keys(STORY.CAST[voiceCast].poses)[0]];
    const who = T(STORY.CAST[voiceCast].name);
    // (refused: asked again a day later, never lost for good)
    const asked = (k) => Date.now() < (Number(progress.deals[k]) || 0) + DEAL_AGAIN_MS;
    if (progress.coins >= 30000 && !progress.deals.kit && !asked("kitAsked")) {
      progress.deals.kitAsked = Date.now();
      const yes = await dealOffer({ face, name: who, text: T`Redzu, kabata pilna. Lielais kosmosa komplekts tikai tev: 10 novas, 10 lāzeri, 10 varavīksnes, 5 uguns bumbas, 2 lielās laika kapsulas un 10 dimanti.`, price: DEAL_KIT.price, label: T`Pirkt` });
      if (yes) {
        progress.deals.kit = true;
        for (const [t, n] of Object.entries(DEAL_KIT.stock)) progress.stock[t] = (progress.stock[t] || 0) + n;
        for (const [pct, n] of Object.entries(DEAL_KIT.capsules)) progress.capsules[pct] = (progress.capsules[pct] || 0) + n;
        progress.gems += DEAL_KIT.gems;
        saveProgress();
        updateWallet();
        updateBank();
      }
    }
    if (progress.coins >= DEAL_MINES && !progress.minesOwned && !asked("minesAsked")) {
      progress.deals.minesAsked = Date.now();
      const yes = await dealOffer({ face, name: who, text: T`Visas raktuves visos sektoros, tavas. Tev vairs nav jārok: tikai uzspied un savāc monētas, kad šahta gatava.`, price: DEAL_MINES, label: T`Pirkt raktuves` });
      if (yes) progress.minesOwned = true;
    }
    saveProgress();
    renderStation();
  }
  /** At the arena, with 100k: Rex sells it. Its owner gets ARENA_OWNER_DAILY coins a day from it. */
  async function rexDeal() {
    progress.deals = progress.deals || {};
    if (progress.arenaOwner || progress.coins < DEAL_ARENA || Date.now() < (Number(progress.deals.arenaAsked) || 0) + DEAL_AGAIN_MS) return;
    progress.deals.arenaAsked = Date.now();
    saveProgress();
    const yes = await dealOffer({ face: STORY.CAST.rex.poses.offer, name: "Rex", text: T`Tev ir nauda, man ir arēna. Ņem to. Katru dienu tā tev nesīs ${ARENA_OWNER_DAILY} monētas, un es palikšu par vadītāju.`, price: DEAL_ARENA, label: T`Pirkt arēnu` });
    if (yes) {
      progress.arenaOwner = true;
      progress.arenaPaidDay = adChestToday();
      saveProgress();
      openArenaSheet();
    }
  }

  // ---------- once a day in the lobby: a free chest for an ad (balls, coins, diamonds) ----------
  const adChestToday = () => new Date().toISOString().slice(0, 10);
  $("lobbyAdChest").addEventListener("click", async () => {
    if (progress.adChestDay === adChestToday()) return;
    if (!(await watchAd())) return;
    progress.adChestDay = adChestToday();
    const coins = 300 + Math.floor(Math.random() * 6) * 100;
    const gems = 3 + Math.floor(Math.random() * 5);
    // balls: two or three of the kinds our ships carry, as far as the hold has room
    const cap = poolCap();
    const kinds = STOCK_TYPES.filter((t) => t !== "black" && (cap[t] || 0) > 0);
    const got = {};
    for (let k = 0; k < 2 + Math.floor(Math.random() * 2) && kinds.length; k++) {
      const t = kinds[Math.floor(Math.random() * kinds.length)];
      if ((progress.stock[t] || 0) < cap[t]) {
        progress.stock[t] = (progress.stock[t] || 0) + 1;
        got[t] = (got[t] || 0) + 1;
      }
    }
    progress.coins += coins;
    progress.gems += gems;
    saveProgress();
    updateWallet();
    updateBank();
    sound.play("levelUp");
    const balls = Object.entries(got).map(([t, n]) => `${n} ${n > 1 ? STOCK_PLURAL[t] : STOCK_NAME[t]}`);
    await adOfferShow(T`Lāde atvērta!`, [`+${coins} ${T`monētas`}`, `+${gems} ${T`dimanti`}`, ...balls]);
    renderLobby();
  });
  /** What came out of the chest, on a small card (a tap closes it). */
  /** A prize card. `pics` (one per row): the prize's own pictures instead of the chest – a won ball shows the ball. */
  function adOfferShow(title, rows, pics = null) {
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "ad-offer";
      const top = pics ? `<div class="ad-prize-pics">${[...new Set(pics)].map((src) => `<img alt="" src="${src}" />`).join("")}</div>` : `<img class="ad-chest-pic" alt="" src="assets/icons/loot-chest.webp" />`;
      box.innerHTML = `<div class="ad-offer-card">${top}<h3></h3><ul></ul><button type="button" class="btn primary ad-no"></button></div>`;
      box.querySelector("h3").textContent = title;
      box.querySelector("ul").innerHTML = rows.map((r, k) => (pics ? `<li class="with-pic"><img alt="" src="${pics[k]}" /><span></span></li>` : `<li></li>`)).join("");
      box.querySelectorAll("li").forEach((li, k) => ((li.querySelector("span") || li).textContent = rows[k]));
      box.querySelector(".ad-no").textContent = T`Lieliski!`;
      document.body.appendChild(box);
      box.querySelector(".ad-no").onclick = () => (box.remove(), done());
    });
  }
  function renderLobby() {
    if (scrollX) scrollTo(0, scrollY);
    $("lobbyAdChest").hidden = progress.adChestDay === adChestToday() || !progress.tutorialDone || !adsPossible();
    // (a free spin of the wheel waits: the shop tile glows)
    els.gemShopTile.classList.toggle("has-spin", Boolean(progress.tutorialDone) && wheelLeft().free);
    els.lobbyCoin.textContent = String(progress.coins);
    els.lobbyGem.textContent = String(progress.gems);
    // (old Brūss's red ship: inside, the lava room)
    const shipRoom = progress.ship;
    const room = LOBBY_ROOMS[shipRoom] ? shipRoom : "rattler";
    els.lobbyRoom.dataset.ship = room;
    // after the end: Brūss is gone from the room; old Brūss is there instead, busy with something
    document.body.classList.toggle("bruss-gone", Boolean(progress.brussGone));
    // what Brūss is up to: asleep, or (after a boss, a puzzle block, a gift from his path) awake, eating
    els.lobbyRoom.dataset.act = lobbyAct();
    // Pablo's mood: broke, he plays dead (nobody asks a dead fish for money); next to the "vicious fish" note,
    // or after pirates beat us, the piranha; rich (or just paid by Brūss's path), the money king
    const pact = pabloAct();
    if (pact) els.lobbyRoom.dataset.pact = pact;
    else delete els.lobbyRoom.dataset.pact;
    if (els.lobbyRoom.dataset.act === "window") {
      nextWindowNote();
      // (we come in when it is already written: a few seconds to read it, then it fades and he writes the next)
      // (he writes the end of it as we come in; the note then stays: one a visit)
      requestAnimationFrame(() => document.querySelectorAll(".bruss-win, .bruss-win *").forEach((e) => e.getAnimations().forEach((a) => (a.currentTime = 600))));
    }
    els.lobbyRoomImg.src = LOBBY_ROOMS[room];
    $("lobbyRoomWide").srcset = LOBBY_ROOMS[room].replace("assets/lobby/", "assets/wide/");
    // (a wide screen: the same room, blurred, fills the sides)
    els.lobbyScreen.style.setProperty("--room-pic", `url("${LOBBY_ROOMS[room]}")`);
    renderRoomThings(room);
    els.garageShip.src = shipArt(progress.ship, "top");
    const next = nextStop();
    const sector = Number(String(next).split(":")[0]); // forks and the stranger's ask are not level stops
    // the sky out of the window: the sector we are in (its own picture, and what flies past there)
    if (Number.isFinite(sector)) {
      els.lobbyRoom.dataset.sector = String(sector);
      els.lobbyRoom.style.setProperty("--sky", `url("assets/view/sky/window-${String(Math.min(9, sector) + 1).padStart(2, "0")}.webp")`);
      const obj = $("viewObj");
      const no = VIEW_OBJ[Math.min(9, sector)];
      obj.hidden = !no;
      if (no) {
        obj.src = `assets/view/obj/obj-${no}.webp`;
        obj.dataset.kind = no;
      }
    }
    // what stands near our ship on the map shows through the window too (nearer: bigger)
    {
      const near = starMap.nearby()[0];
      const img = $("viewNear");
      img.hidden = !near;
      if (near) {
        img.src = near.art;
        img.dataset.kind = near.kind;
        img.classList.toggle("close", near.d < 110);
      }
    }
    els.lobbySector.textContent = T`${sector + 1}. sektors · ${SECTORS.sectorFor(sector).name}`;
    const number = L.levelNumber(next, progress.routes);
    // only the number of the next level (nothing for a fork, a trap or the like)
    els.lobbyNext.textContent = number ? String(number) : "";
    els.lobbyNext.hidden = !number;
    renderPathChip();
    $("arenaTile").classList.toggle("locked", !progress.seen["scene:arenaWelcome"]);
  }

  // ---------- Brūss's path: every point ever scored climbs it ----------

  /**
   * Every point scored in a level (won or lost, not the arena's) adds to the
   * path. Its steps come closer together at first and further apart later
   * (it never ends); each step reached is a gift, taken with a tap: coins,
   * a time capsule, diamonds, an arena gladiator or a star map piece, a rare ball.
   */
  const PATH_RARE = ["blast", "tblast", "white", "chain"];
  const pathAt = (k) => 20000 * k + 500 * k * (k - 1); // points needed for step k (k from 1): ~20 000 a step, slowly more
  function pathStepOf(points) {
    let k = 0;
    while (pathAt(k + 1) <= points) k += 1;
    return k;
  }
  function pathGift(k) {
    const r = k % 5;
    if (r === 1) return { kind: "coins", n: 400 + 80 * k };
    if (r === 2) return { kind: "capsule", pct: k < 15 ? 50 : k < 30 ? 75 : 100 };
    if (r === 3) return { kind: "gems", n: 3 + Math.floor(k / 10) };
    if (r === 4) {
      // every other one: the next gladiator to the arena (while any are left), else a star map piece
      const g = k % 10 === 4 ? L.ARENA_GLADIATORS.find((x) => x.who !== "king" && !(progress.pathGladiators || []).includes(x.who) && !GLADIATOR_JOINS[x.who]?.()) : null;
      return g ? { kind: "gladiator", who: g.who } : { kind: "piece" };
    }
    return { kind: "ball", type: PATH_RARE[Math.floor(k / 5) % PATH_RARE.length], n: 1 + Math.floor(k / 20) };
  }
  function pathGiftLabel(g) {
    if (g.kind === "coins") return [T`${g.n} monētas`, "i-coin"];
    if (g.kind === "gems") return [T`${g.n} dimanti`, "i-gem"];
    if (g.kind === "capsule") return [T`Laika kapsula ${g.pct}%`, null, CAPSULE_IMG[g.pct]];
    if (g.kind === "gladiator") return [T`Arēnā jauns gladiators: ${T(STORY.CAST[g.who].name)}`, "i-tblast"];
    if (g.kind === "piece") return [T`Zvaigžņu kartes gabals`, "i-map"];
    return [`${g.n}× ${STOCK_NAME[g.type]}`, BAY_ICON[g.type] || "i-nova"];
  }
  /** Points into the path (after a level); a step reached shows on the lobby's chip. */
  function addPathPoints(n) {
    if (!(n > 0)) return;
    progress.pathPoints = (progress.pathPoints || 0) + Math.round(n);
  }
  const pathOwed = () => {
    // (the steps grew longer once: what was already taken counts up to the step reached now)
    const reached = pathStepOf(progress.pathPoints || 0);
    if ((progress.pathTaken || 0) > reached) progress.pathTaken = reached;
    return reached - (progress.pathTaken || 0);
  };
  function renderPathChip() {
    const pts = progress.pathPoints || 0;
    const k = pathStepOf(pts);
    const from = pathAt(k);
    const to = pathAt(k + 1);
    $("pathFill").style.transform = `scaleX(${Math.max(0, Math.min(1, (pts - from) / (to - from))).toFixed(3)})`;
    const short = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));
    $("pathText").textContent = `${short(pts - from)}/${short(to - from)}`;
    const chip = $("pathChip");
    chip.classList.toggle("owed", pathOwed() > 0);
    chip.querySelector(".path-badge").textContent = pathOwed() > 0 ? String(pathOwed()) : String(k + 1);
    chip.setAttribute("aria-label", T`Brūsa ceļš`);
  }
  function takePathGift(k) {
    if ((progress.pathTaken || 0) !== k - 1 || pathStepOf(progress.pathPoints || 0) < k) return;
    const g = pathGift(k);
    if (g.kind === "coins") {
      progress.coins += g.n;
      progress.kingUntil = Date.now() + 15 * 60 * 1000;
    }
    else if (g.kind === "gems") progress.gems += g.n;
    else if (g.kind === "capsule") progress.capsules[g.pct] = (progress.capsules[g.pct] || 0) + 1;
    else if (g.kind === "gladiator") progress.pathGladiators = [...(progress.pathGladiators || []), g.who];
    else if (g.kind === "piece") {
      progress.starPieces = (progress.starPieces || 0) + 1;
      if (progress.starPieces >= L.STAR_PIECES && !progress.starChestAt) {
        const next = nextStop() || "0:r1";
        progress.starChestAt = { id: `${L.parseStop(next).sector}:gw${(progress.starChests || 0) + 1}`, at: shipStop(next) || next };
      }
    } else stowSpecial(g.type, g.n);
    progress.pathTaken = k;
    treatBruss();
    saveProgress();
    updateWallet();
    sound.play(g.kind === "gems" ? "gem" : g.kind === "coins" ? "coin" : "artifact");
    pathGiftShow(g);
    const list = $("pathList");
    const keep = list.scrollTop;
    renderPath(k);
    list.scrollTop = keep;
    renderPathChip();
  }
  /** A gift taken: big in the middle of the screen, its number counting up, then away. */
  function pathGiftShow(g) {
    document.querySelector(".path-got")?.remove();
    const look = pathGiftLook(g);
    const box = document.createElement("div");
    box.className = "path-got";
    const sign = look.sign ? `<svg aria-hidden="true"><use href="#${look.sign}"/></svg>` : "";
    box.innerHTML = `<i class="pg-rays"></i><img class="pgot-img${look.face ? " face" : ""}" alt="" src="${look.img}" /><b class="pgot-n">${sign}<span></span></b>`;
    const n = box.querySelector(".pgot-n span");
    document.body.appendChild(box);
    const total = g.kind === "coins" || g.kind === "gems" || g.kind === "ball" ? g.n || 0 : 0;
    const end = look.word || "";
    if (total > 1) {
      const t0 = performance.now();
      const step = (now) => {
        const f = Math.min(1, (now - t0) / 1100);
        const v = Math.round(total * (1 - Math.pow(1 - f, 3)));
        n.textContent = g.kind === "ball" ? `${v}×` : String(v);
        if (f < 1 && box.isConnected) requestAnimationFrame(step);
        else n.textContent = end;
      };
      requestAnimationFrame(step);
    } else n.textContent = end;
    box.addEventListener("click", () => box.remove());
    setTimeout(() => box.classList.add("out"), 2300);
    setTimeout(() => box.remove(), 2900);
  }
  /** What a gift looks like on the path: the thing itself, or a chest with it inside (a small sign of what). */
  function pathGiftLook(g) {
    if (g.kind === "coins") return { img: "assets/icons/loot-bag.webp", sign: "i-coin", word: String(g.n) };
    if (g.kind === "gems") return { img: "assets/icons/loot-hoard.webp", sign: "i-gem", word: String(g.n) };
    if (g.kind === "capsule") return { img: CAPSULE_IMG[g.pct], word: `${g.pct}%` };
    if (g.kind === "piece") return { img: "assets/map/place-chest.webp", sign: "i-map", word: "" };
    if (g.kind === "gladiator") return { img: Object.values(STORY.CAST[g.who]?.poses || {})[0] || "assets/icons/loot-chest.webp", face: true, word: "" };
    return { img: "assets/icons/loot-chest.webp", sign: BAY_ICON[g.type] || "i-nova", word: `${g.n}×` };
  }
  /**
   * Brūss's path: the ship flies upwards through space, a winding road of
   * gifts left and right of it; the ones it has passed are taken with a tap.
   */
  const PATH_STEP = 150; // px between two gifts
  function renderPath(justTaken = null) {
    const pts = progress.pathPoints || 0;
    const reached = pathStepOf(pts);
    const taken = progress.pathTaken || 0;
    $("pathTitle").textContent = T`Brūsa ceļš`;
    const short = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));
    $("pathTotal").innerHTML = `<b>${short(pts)}</b>`;
    const list = $("pathList");
    const top = Math.max(reached + 5, 8);
    const H = (top + 1) * PATH_STEP + 120;
    // step k's place: 0 the start at the bottom in the middle, then left, right, left …
    const at = (k) => ({ x: k === 0 ? 50 : k % 2 ? 27 : 73, y: H - 70 - k * PATH_STEP });
    const seg = (k) => {
      const a = at(k), b = at(k + 1);
      return [a, { x: a.x, y: a.y - PATH_STEP * 0.55 }, { x: b.x, y: b.y + PATH_STEP * 0.55 }, b];
    };
    const bez = ([p0, p1, p2, p3], t) => {
      const l = (a, b) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const a = l(p0, p1), b = l(p1, p2), c = l(p2, p3), d = l(a, b), e = l(b, c), f = l(d, e);
      return { pt: f, first: [p0, a, d, f], dir: { x: e.x - d.x, y: e.y - d.y } };
    };
    const curve = (c) => `C${c[1].x} ${c[1].y} ${c[2].x} ${c[2].y} ${c[3].x} ${c[3].y}`;
    let road = `M${at(0).x} ${at(0).y}`;
    for (let k = 0; k < top; k++) road += curve(seg(k));
    // where the ship is: between the step reached and the next one
    const frac = Math.max(0, Math.min(1, (pts - pathAt(reached)) / (pathAt(reached + 1) - pathAt(reached))));
    const cut = bez(seg(reached), frac);
    let flown = `M${at(0).x} ${at(0).y}`;
    for (let k = 0; k < reached; k++) flown += curve(seg(k));
    flown += curve(cut.first);
    const parts = [
      `<svg class="path-road" viewBox="0 0 100 ${H}" preserveAspectRatio="none" style="height:${H}px" aria-hidden="true"><path class="pr-glow" d="${road}"/><path class="pr-dots" d="${road}"/><path class="pr-flown" d="${flown}"/></svg>`,
    ];
    for (let k = 1; k <= top; k++) {
      const g = pathGift(k);
      const look = pathGiftLook(g);
      const [label] = pathGiftLabel(g);
      const state = k <= taken ? "taken" : k <= reached && k === taken + 1 ? "ready" : k <= reached ? "waiting" : "ahead";
      const p = at(k);
      const side = k % 2 ? "l" : "r";
      parts.push(
        `<button type="button" class="path-step ${state} side-${side}${k === justTaken ? " just" : ""}" data-k="${k}" style="left:${p.x}%;top:${p.y}px" aria-label="${label}">` +
          `<i class="path-node">${k}</i>` +
          `<span class="path-gift"><img class="pg-img${look.face ? " face" : ""}" alt="" src="${look.img}" />` +
          `${look.sign || look.word ? `<em class="pg-sign">${look.sign ? `<svg aria-hidden="true"><use href="#${look.sign}"/></svg>` : ""}${look.word ? `<b>${look.word}</b>` : ""}</em>` : ""}` +
          `${state === "ready" ? `<em class="pg-take">${T`Paņemt`}</em>` : ""}</span>` +
          `<em class="path-pts">${short(pathAt(k))}</em>` +
        `</button>`,
      );
    }
    // the ship, nose along the road, a flame behind it
    // (it leans into the bends a little, but always flies upwards)
    const ang = Math.max(-35, Math.min(35, (Math.atan2(cut.dir.y, (cut.dir.x * list.clientWidth) / 100 || 0.0001) * 180) / Math.PI + 90));
    const ship = (SHIP_ART[progress.ship] || SHIP_ART.rattler).top;
    parts.push(`<div class="path-ship" style="left:${cut.pt.x}%;top:${cut.pt.y}px;--ang:${ang.toFixed(1)}deg"><i class="ps-flame"></i><img alt="" src="${ship}" /></div>`);
    list.innerHTML = `<div class="path-space" style="height:${H}px">${parts.join("")}</div>`;
    for (const b of list.querySelectorAll(".path-step.ready")) b.addEventListener("click", () => takePathGift(Number(b.dataset.k)));
    if (justTaken == null) {
      requestAnimationFrame(() => {
        const ready = list.querySelector(".path-step.ready");
        const y = ready ? parseFloat(ready.style.top) : cut.pt.y;
        list.scrollTop = Math.max(0, y - list.clientHeight * 0.55);
      });
    }
  }
  function openPath() {
    closeSheets();
    renderPath();
    $("pathSheet").hidden = false;
    sound.duck(true);
  }

  // ---------- the big shop (gems) ----------

  /**
   * Bought with gems, as often as wanted: coin packs, specials (only kinds
   * the ship can carry, up to its hold) and the bigger time capsules. Real
   * money for gems comes with the app version.
   */
  const GEM_SHOP = [
    { id: "coins500", kind: "coins", amount: 500, gems: 10 },
    { id: "coins1400", kind: "coins", amount: 1400, gems: 25 },
    { id: "coins3600", kind: "coins", amount: 3600, gems: 60 },
    { id: "rainbow", kind: "special", type: "rainbow", gems: 4 },
    { id: "nova", kind: "special", type: "nova", gems: 8 },
    { id: "laser", kind: "special", type: "laser", gems: 12 },
    { id: "fire", kind: "special", type: "fire", gems: 8 }, // as dear as a Nova (it takes its place)
    { id: "capsule25", kind: "capsule", pct: 25, gems: 4 },
    { id: "capsule50", kind: "capsule", pct: 50, gems: 8 },
    // the big capsules come late: 75% from sector 6, 100% from sector 8
    { id: "capsule75", kind: "capsule", pct: 75, gems: 12, from: 5 },
    { id: "capsule100", kind: "capsule", pct: 100, gems: 15, from: 7 },
  ];

  /**
   * The lobby's shop (for gems). With `focus` (an item id, from an empty place
   * in the garage) it scrolls to that item, makes it glow and, closed, goes
   * back to the garage.
   */
  let gemShopFromBay = false;
  function openGemShop(focus = null) {
    closeSheets();
    gemShopFromBay = typeof focus === "string";
    renderGemShop();
    els.gemShopSheet.hidden = false;
    els.gemShopSheet.querySelector(".sheet-card").scrollTop = 0;
    sound.duck(true);
    const card = gemShopFromBay && els.gemShopList.querySelector(`[data-item="${focus}"]`);
    if (card) {
      card.classList.add("wanted");
      requestAnimationFrame(() => card.scrollIntoView({ block: "center", behavior: "smooth" }));
    }
  }

  // ---------- real money (Apple's purchases; till they are connected, a test stand-in) ----------
  /** The App Store product ids (made in App Store Connect) and the prices shown till the store tells its own. */
  const PRODUCTS = {
    puka: { id: "com.andristruselis.spacesliders.ship.puka", price: "4,99 €" },
  };
  const Store = nativePlugin("NativePurchases");
  /** The store's own prices (in the player's currency) replace the ones written here. */
  function loadPrices() {
    if (!Store) return;
    Store.getProducts({ productIdentifiers: Object.values(PRODUCTS).map((p) => p.id), productType: "inapp" })
      .then(({ products }) => {
        for (const pr of products || []) {
          const key = Object.keys(PRODUCTS).find((k) => PRODUCTS[k].id === pr.identifier || PRODUCTS[k].id === pr.productIdentifier);
          if (key && pr.priceString) PRODUCTS[key].price = pr.priceString;
        }
        if (!els.gemShopSheet.hidden) renderGemShop();
      })
      .catch((err) => console.error(err));
  }
  /** Buys a product: true when paid. */
  async function buyProduct(key) {
    const P = PRODUCTS[key];
    try {
      if (Store) {
        const res = await Store.purchaseProduct({ productIdentifier: P.id, productType: "inapp", quantity: 1 });
        const ok = Boolean(res && (res.transactionId || res.productIdentifier));
        if (!ok) notice(T`Pirkums neizdevās. Pamēģini vēlāk.`, JSON.stringify(res || null).slice(0, 120));
        return ok;
      }
      if (!paymentsPossible() || isNativeApp()) {
        notice(T`Neizdevās sazināties ar ${STORE_NAME}.`);
        return false;
      }
      return await standInPurchase(P);
    } catch (err) {
      console.error(err);
      // (the player closing Apple's window is not a failure worth a word)
      const why = String((err && (err.message || err.code)) || err);
      if (/cannot find product|not found|unavailable/i.test(why)) notice(T`Pirkums ${STORE_NAME} vēl nav pieejams. Pamēģini vēlāk.`, why.slice(0, 120));
      else if (!/cancel/i.test(why)) notice(T`Pirkums neizdevās. Pamēģini vēlāk.`, why.slice(0, 120));
      return false;
    }
  }
  /** What was bought (one purchase that lasts): given to this device too. */
  function grantProduct(key) {
    if (key === "puka" && !progress.ships.includes("puka")) {
      progress.ships.push("puka");
      markShipSeen("puka");
      saveProgress();
      return true;
    }
    return false;
  }
  /** Settings → restore purchases (a new phone, the game installed again): Apple gives back what was bought. */
  async function restorePurchases() {
    if (!Store) return;
    sound.play("ui");
    let got = 0;
    try {
      await Store.restorePurchases();
      const { purchases } = await Store.getPurchases({ productType: "inapp" });
      for (const t of purchases || []) {
        const key = Object.keys(PRODUCTS).find((k) => PRODUCTS[k].id === t.productIdentifier);
        if (key && grantProduct(key)) got += 1;
      }
      notice(got ? T`Pirkumi atjaunoti.` : T`Nav ko atjaunot.`);
      if (got) sound.play("artifact");
    } catch (err) {
      console.error(err);
      notice(T`Neizdevās sazināties ar ${STORE_NAME}.`, String((err && err.message) || err).slice(0, 120));
    }
  }
  /** The test stand-in: says plainly it is a test, asks, and pays nothing. */
  function standInPurchase(P) {
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "ad-offer";
      box.innerHTML = `<div class="ad-offer-card"><h3></h3><p></p><button type="button" class="btn primary ad-yes"></button><button type="button" class="btn secondary ad-no"></button></div>`;
      box.querySelector("h3").textContent = T`TESTA PIRKUMS`;
      box.querySelector("p").textContent = T`Īstie maksājumi vēl nav pieslēgti. Nauda netiks ņemta.`;
      box.querySelector(".ad-yes").textContent = T`Pirkt · ${P.price}`;
      box.querySelector(".ad-no").textContent = T`Atcelt`;
      document.body.appendChild(box);
      box.querySelector(".ad-yes").onclick = () => (box.remove(), done(true));
      box.querySelector(".ad-no").onclick = () => (box.remove(), done(false));
    });
  }
  /** The premium ship: the shop's big card at the top (or "yours" once bought). */
  function renderPremiumShip() {
    const box = $("shopPremium");
    box.hidden = !paymentsPossible();
    if (box.hidden) return;
    const sh = SHIPS.find((x) => x.id === "puka");
    const own = progress.ships.includes("puka");
    const bays = STOCK_TYPES.filter((t) => sh.hold[t] > 0).map((t) => `<span class="pp-bay"><img alt="" src="assets/balls/special-${t}.webp" /><b>×${sh.hold[t]}</b></span>`).join("");
    box.innerHTML = `<span class="pp-tag"></span><div class="pp-art"><img alt="" src="${shipArt("puka", "top")}" /></div><div class="pp-info"><h3></h3><p></p><div class="pp-bays">${bays}</div><button type="button" class="pp-buy"></button></div>`;
    box.querySelector(".pp-tag").textContent = T`Tikai veikalā`;
    box.querySelector("h3").textContent = sh.name;
    box.querySelector("p").textContent = sh.blurb;
    const btn = box.querySelector(".pp-buy");
    btn.textContent = own ? T`Tavs ✓` : PRODUCTS.puka.price;
    btn.disabled = own;
    btn.onclick = async () => {
      if (progress.ships.includes("puka") || !(await buyProduct("puka"))) return;
      grantProduct("puka");
      sound.play("artifact");
      renderGemShop();
      await new Promise((done) => story({ kicker: T`Jauns kuģis!`, title: sh.name, text: sh.blurb, art: shipArt("puka", "top"), yes: T`Lidot ar to`, no: T`Paturēt savējo`, onYes: () => (chooseShip("puka"), done()), onNo: () => done() }));
      if (!els.lobbyScreen.hidden) renderLobby();
    };
  }

  /** The shop's pictures: big, like a real shop's (the bigger the pack, the bigger the heap). */
  const GEM_SHOP_PIC = {
    coins500: "assets/icons/coin.webp",
    coins1400: "assets/icons/loot-bag.webp",
    coins3600: "assets/icons/loot-hoard.webp",
  };
  const GEM_SHOP_TAG = { coins1400: T`Populārākais`, coins3600: T`Izdevīgākais` };
  function renderGemShop() {
    renderWheel();
    renderPremiumShip();
    els.gemShopGems.textContent = String(progress.gems);
    els.gemShopCoins.textContent = String(progress.coins);
    const wanted = els.gemShopList.querySelector(".wanted")?.dataset.item;
    els.gemShopList.innerHTML = "";
    const reached = L.parseStop(nextStop())?.sector || 0;
    const sections = [
      { title: T`Monētas`, kinds: ["coins"] },
      { title: T`Speciālās bumbas`, kinds: ["special"] },
      { title: T`Laika kapsulas`, kinds: ["capsule"] },
    ];
    for (const sec of sections) {
      const items = GEM_SHOP.filter((it) => sec.kinds.includes(it.kind) && !(it.kind === "special" && !specialHome(it.type).ship) && (it.from || 0) <= reached);
      if (!items.length) continue;
      const head = document.createElement("h3");
      head.className = "shop-section";
      head.innerHTML = `<span></span>`;
      head.firstChild.textContent = sec.title;
      els.gemShopList.appendChild(head);
      const grid = document.createElement("div");
      grid.className = "shop-grid";
      for (const it of items) {
        const tile = document.createElement("article");
        tile.className = `shop-tile tile-${it.kind}`;
        tile.dataset.item = it.id;
        const pic = it.kind === "coins" ? GEM_SHOP_PIC[it.id] : it.kind === "capsule" ? CAPSULE_IMG[it.pct] : `assets/balls/special-${it.type}.webp`;
        const amount = it.kind === "coins" ? String(it.amount) : it.kind === "capsule" ? `${it.pct}%` : STOCK_NAME[it.type];
        const home = it.kind === "special" ? specialHome(it.type) : null;
        const note = it.kind === "capsule" ? T`Kuģī: ${progress.capsules[it.pct] || 0}` : home ? T`Krātuvē: ${progress.stock[it.type] || 0}/${poolCap()[it.type] || 0}` : "";
        tile.innerHTML = `${GEM_SHOP_TAG[it.id] ? '<span class="shop-tag"></span>' : ""}<div class="shop-art"><img alt="" src="${pic}" /></div><b class="shop-amount"></b>${note ? '<small class="shop-note"></small>' : ""}<button type="button" class="shop-buy"><svg aria-hidden="true"><use href="#i-gem"/></svg><span></span></button>`;
        if (GEM_SHOP_TAG[it.id]) tile.querySelector(".shop-tag").textContent = GEM_SHOP_TAG[it.id];
        tile.querySelector(".shop-amount").textContent = amount;
        if (note) tile.querySelector(".shop-note").textContent = note;
        // (the long story stays one tap away: the tile's own title)
        tile.title = (it.kind === "coins" ? T`Monētas sektoru veikaliem un kuģiem.` : ITEM_TEXT[it.kind](it)[1]);
        const btn = tile.querySelector(".shop-buy");
        const full = Boolean(home) && home.room === 0;
        if (full || (it.kind === "capsule" && it.pct > capsuleCap())) {
          btn.classList.add("off");
          btn.innerHTML = "<span></span>";
          btn.firstChild.textContent = full ? T`Pilns` : T`Vajag uzlabojumu`;
          btn.disabled = true;
        } else {
          btn.querySelector("span").textContent = String(it.gems);
          btn.disabled = progress.gems < it.gems;
          btn.addEventListener("click", () => buyWithGems(it));
        }
        if (it.id === wanted) tile.classList.add("wanted");
        grid.appendChild(tile);
      }
      els.gemShopList.appendChild(grid);
    }
  }

  // ---------- the wheel of luck: one free spin a day, three more for an ad ----------
  const WHEEL_ADS = 3;
  /** Eight slices, clockwise from the top; `w` = how often it comes up. */
  const WHEEL = [
    { kind: "coins", n: 300, w: 16, pic: "assets/icons/coin.webp" },
    { kind: "gems", n: 5, w: 12, pic: "assets/icons/gem.webp" },
    { kind: "balls", n: 1, w: 14, pic: "assets/balls/special-rainbow.webp" },
    { kind: "coins", n: 800, w: 11, pic: "assets/icons/loot-pile.webp" },
    { kind: "capsule", pct: 25, n: 1, w: 9, pic: "assets/icons/sands-1.webp" },
    { kind: "gems", n: 15, w: 6, pic: "assets/icons/gem.webp" },
    { kind: "balls", n: 2, w: 10, pic: "assets/balls/special-nova.webp" },
    { kind: "coins", n: 1500, w: 6, pic: "assets/icons/loot-bag.webp" },
    { kind: "capsule", pct: 50, n: 1, w: 5, pic: "assets/icons/sands-2.webp" },
    { kind: "gems", n: 30, w: 3, pic: "assets/icons/gem.webp" },
    { kind: "balls", n: 3, w: 6, pic: "assets/balls/special-laser.webp" },
    { kind: "jackpot", n: 1, w: 2, pic: "assets/icons/loot-hoard.webp" },
  ];
  const WHEEL_STEP = 360 / WHEEL.length;
  const wheelDay = () => new Date().toISOString().slice(0, 10);
  /** Today's spins: { free: the free one is still there, ads: spins for an ad left }. */
  function wheelLeft() {
    const ads = adsPossible() ? WHEEL_ADS : 0;
    if (progress.wheelDay !== wheelDay()) return { free: true, ads };
    return { free: !progress.wheelFreeUsed, ads: Math.max(0, ads - (progress.wheelAds || 0)) };
  }
  const wheelLabel = (sl) => (sl.kind === "jackpot" ? T`DŽEKPOTS` : sl.kind === "capsule" ? `${sl.pct}%` : sl.kind === "balls" ? `×${sl.n}` : String(sl.n));
  let wheelTurn = 0;
  let wheelBusy = false;
  function renderWheel() {
    const wheel = $("wheel");
    if (!wheel.childElementCount) {
      wheel.innerHTML = WHEEL.map((sl, k) => `<span class="wheel-slice${sl.kind === "jackpot" ? " gold" : ""}" style="--a:${(k + 0.5) * WHEEL_STEP}deg"><img alt="" src="${sl.pic}" /><b></b></span>`).join("");
      wheel.querySelectorAll(".wheel-slice b").forEach((b, k) => (b.textContent = wheelLabel(WHEEL[k])));
      // the slices' colours (the jackpot gold)
      const cols = ["#7b2ff2", "#e2489a", "#3c7bff", "#f28c28", "#19b37a", "#c43ce0"];
      wheel.style.background = `conic-gradient(${WHEEL.map((sl, k) => `${sl.kind === "jackpot" ? "#ffcf3a" : cols[k % cols.length]} ${k * WHEEL_STEP}deg ${(k + 1) * WHEEL_STEP}deg`).join(", ")})`;
    }
    const left = wheelLeft();
    const btn = $("wheelBtn");
    btn.disabled = wheelBusy || (!left.free && !left.ads);
    btn.innerHTML = `${!left.free && left.ads ? '<span class="wb-play" aria-hidden="true"></span>' : ""}<span class="wb-main"></span><small></small>`;
    btn.querySelector(".wb-main").textContent = left.free ? T`Griezt` : left.ads ? T`Griezt vēlreiz` : T`Rīt atkal`;
    btn.querySelector("small").textContent = left.free ? T`bez maksas` : left.ads ? T`par reklāmu` : "";
    btn.classList.toggle("free", left.free);
    btn.classList.toggle("ad", !left.free && left.ads > 0);
    $("wheelNote").textContent = left.free ? T`Viens grieziens dienā ir par brīvu.` : left.ads ? T`Vēl ${left.ads} griezieni par reklāmu.` : T`Šodienas veiksme ir izsmelta.`;
  }
  /** The prize, put away; what to say about it. */
  function wheelGive(sl) {
    const lines = [];
    const pics = [];
    const say = (line, pic) => (lines.push(line), pics.push(pic));
    if (sl.kind === "coins" || sl.kind === "jackpot") {
      const n = sl.kind === "jackpot" ? 3000 : sl.n;
      progress.coins += n;
      say(`+${n} ${T`monētas`}`, n >= 1500 ? "assets/icons/loot-hoard.webp" : n >= 800 ? "assets/icons/loot-pile.webp" : "assets/icons/coin.webp");
    }
    if (sl.kind === "gems" || sl.kind === "jackpot") {
      const n = sl.kind === "jackpot" ? 50 : sl.n;
      progress.gems += n;
      say(`+${n} ${T`dimanti`}`, "assets/icons/gem.webp");
    }
    if (sl.kind === "balls") {
      // balls our ships carry, as far as the hold has room; none fits – coins instead
      const cap = poolCap();
      const kinds = STOCK_TYPES.filter((t) => t !== "black" && (cap[t] || 0) > (progress.stock[t] || 0));
      for (let k = 0; k < sl.n; k++) {
        const fit = kinds.filter((t) => (progress.stock[t] || 0) < cap[t]);
        if (!fit.length) {
          progress.coins += 400;
          say(`+400 ${T`monētas`}`, "assets/icons/coin.webp");
          continue;
        }
        const t = fit[Math.floor(Math.random() * fit.length)];
        stowSpecial(t, 1);
        say(`+1 ${STOCK_NAME[t]}`, `assets/balls/special-${t}.webp`);
      }
    }
    if (sl.kind === "capsule") {
      // (a capsule the ship cannot take yet: its price in diamonds instead)
      if (capsuleCap() >= sl.pct) {
        progress.capsules[sl.pct] = (progress.capsules[sl.pct] || 0) + 1;
        say(T`+1 laika kapsula (${sl.pct}%)`, CAPSULE_IMG[sl.pct]);
      } else {
        const n = sl.pct === 25 ? 4 : 8;
        progress.gems += n;
        say(`+${n} ${T`dimanti`}`, "assets/icons/gem.webp");
      }
    }
    return { lines, pics };
  }
  async function spinWheel() {
    if (wheelBusy) return;
    const left = wheelLeft();
    if (!left.free && !left.ads) return;
    if (!left.free && !(await watchAd())) return;
    if (progress.wheelDay !== wheelDay()) {
      progress.wheelDay = wheelDay();
      progress.wheelFreeUsed = false;
      progress.wheelAds = 0;
    }
    if (left.free) progress.wheelFreeUsed = true;
    else progress.wheelAds = (progress.wheelAds || 0) + 1;
    // the slice is drawn first (and saved with the spin), the wheel only shows it
    let r = Math.random() * WHEEL.reduce((a, sl) => a + sl.w, 0);
    let k = 0;
    while (r >= WHEEL[k].w) r -= WHEEL[k++].w;
    const { lines, pics } = wheelGive(WHEEL[k]);
    saveProgress();
    wheelBusy = true;
    renderWheel();
    const wheel = $("wheel");
    const jitter = (Math.random() - 0.5) * WHEEL_STEP * 0.6;
    // (turned by R, slice k's middle stands at k·45 + 22.5 + R: it must come to the pin at the top)
    const base = wheelTurn + 360 * 6;
    const rem = (((base + (k + 0.5) * WHEEL_STEP + jitter) % 360) + 360) % 360;
    wheelTurn = base + ((360 - rem) % 360);
    wheel.style.transform = `rotate(${wheelTurn}deg)`;
    // a click each time a slice edge passes the pin
    let last = null;
    const t0 = performance.now();
    const tick = () => {
      const m = getComputedStyle(wheel).transform;
      if (m && m !== "none") {
        const [a, b] = m.slice(7, -1).split(",").map(Number);
        const deg = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
        const slice = Math.floor(deg / WHEEL_STEP);
        if (last !== null && slice !== last) sound.play("tick");
        last = slice;
      }
      if (performance.now() - t0 < 5200) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await new Promise((done) => setTimeout(done, 5300));
    wheel.querySelectorAll(".wheel-slice")[k].classList.add("won");
    sound.play(WHEEL[k].kind === "jackpot" ? "artifact" : "win");
    updateWallet();
    updateBank();
    await adOfferShow(WHEEL[k].kind === "jackpot" ? T`DŽEKPOTS!` : T`Laimests!`, lines, pics);
    wheel.querySelectorAll(".wheel-slice.won").forEach((x) => x.classList.remove("won"));
    wheelBusy = false;
    renderWheel();
    renderGemShop();
    if (!els.lobbyScreen.hidden) renderLobby();
  }
  $("wheelBtn").addEventListener("click", spinWheel);

  function buyWithGems(it) {
    if (progress.gems < it.gems) return;
    if (it.kind === "special") {
      const home = specialHome(it.type);
      if (!home.ship || home.room === 0) return;
      stowSpecial(it.type, 1, home.ship);
    } else if (it.kind === "capsule") {
      if (it.pct > capsuleCap()) return;
      progress.capsules[it.pct] = (progress.capsules[it.pct] || 0) + 1;
    } else if (it.kind === "coins") {
      progress.coins += it.amount;
    }
    progress.gems -= it.gems;
    saveProgress();
    updateWallet();
    updateBank();
    sound.play(it.kind === "coins" ? "coin" : "gem");
    renderGemShop();
    if (!els.lobbyScreen.hidden) renderLobby();
  }

  function closeSheets() {
    els.menuSheet.hidden = true;
    els.puzzleSheet.hidden = true;
    els.mineSheet.hidden = true;
    els.shopSheet.hidden = true;
    els.gemShopSheet.hidden = true;
    $("pathSheet").hidden = true;
    els.stationSheet.hidden = true;
    els.resultSheet.hidden = true;
    els.storySheet.hidden = true;
    els.arenaSheet.hidden = true;
    sound.duck(overlayOpen());
  }

  /** The settings' language buttons: the chosen one lit; another reloads the game in it. */
  function renderLangPicker() {
    for (const btn of els.langPicker.querySelectorAll("[data-lang]")) {
      const on = btn.dataset.lang === I18N.lang;
      btn.setAttribute("aria-checked", String(on));
      btn.classList.toggle("on", on);
    }
  }

  /**
   * The page's own words (index.html) in the chosen language: every text and
   * label that has a translation is swapped once, at start.
   */
  function translatePage() {
    if (I18N.lang === "lv") return;
    document.documentElement.lang = I18N.lang;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const raw = node.nodeValue;
      const text = raw.trim();
      if (!text || node.parentElement?.closest("script, style")) continue;
      const out = T(text);
      if (out !== text) node.nodeValue = raw.replace(text, out);
    }
    for (const el of document.body.querySelectorAll("[aria-label], [title], [alt]")) {
      for (const attr of ["aria-label", "title", "alt"]) {
        const v = el.getAttribute(attr);
        if (v) el.setAttribute(attr, T(v));
      }
    }
  }

  function renderSoundToggles() {
    const rows = [
      [els.sfxToggle, progress.sfx, [T`Ieslēgti`, T`Izslēgti`]],
      [els.musicToggle, progress.music, [T`Ieslēgta`, T`Izslēgta`]],
      [els.feelToggle, progress.feel !== false, [T`Ieslēgta`, T`Izslēgta`]],
    ];
    for (const [btn, on, words] of rows) {
      btn.setAttribute("aria-pressed", String(on));
      btn.classList.toggle("on", on);
      btn.querySelector("b").textContent = on ? words[0] : words[1];
    }
  }

  /**
   * Start the voyage over: the route map, traps and the score record are
   * cleared; coins, gems, the hold, puzzles and settings stay. Two taps, so
   * it can't happen by accident.
   */
  let resetArmed = false;
  function armReset(on) {
    resetArmed = on;
    els.resetBtn.classList.toggle("armed", on);
    els.resetBtn.textContent = on ? T`Viss progress pazudīs. Spied vēlreiz` : T`Sākt spēli no jauna`;
  }
  function resetVoyage() {
    if (!resetArmed) {
      armReset(true);
      return;
    }
    // a new game, as for a new player: only the settings (sound, music, help) stay; the language is kept apart
    const keep = { sfx: progress.sfx, music: progress.music, feel: progress.feel, assist: progress.assist };
    progress = { ...loadProgress(true), ...keep };
    saveProgress();
    // start clean from the lobby: every screen is built from the new progress
    location.reload();
  }

  // ---------- the progress code ----------
  // (no accounts, no server: the whole save, squeezed into one line of text the
  // player keeps; pasted back on another device or browser, the voyage goes on)
  const CODE_HEAD = "SS1.";
  const b64url = (bytes) => {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const unb64url = (text) => {
    const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  };
  async function squeeze(bytes, way) {
    const stream = new Blob([bytes]).stream().pipeThrough(way === "in" ? new CompressionStream("deflate-raw") : new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function progressCode() {
    const json = new TextEncoder().encode(JSON.stringify(progress));
    if (typeof CompressionStream === "undefined") return "SS0." + b64url(json);
    return CODE_HEAD + b64url(await squeeze(json, "in"));
  }
  async function readProgressCode(raw) {
    const text = String(raw || "").replace(/\s+/g, "");
    let bytes;
    if (text.startsWith(CODE_HEAD)) bytes = await squeeze(unb64url(text.slice(CODE_HEAD.length)), "out");
    else if (text.startsWith("SS0.")) bytes = unb64url(text.slice(4));
    else throw new Error("not a code");
    const saved = JSON.parse(new TextDecoder().decode(bytes));
    if (!saved || typeof saved !== "object" || typeof saved.done !== "object") throw new Error("not a save");
    return saved;
  }
  /**
   * The progress code. With the cloud (src/data/cloud.js): a short code, BRUS-7K4Q-X2MP, the key to this
   * game's copy kept on the server (the copy follows the game by itself once the code exists). Without it:
   * the whole game written into one long code.
   */
  const CLOUD = window.SS_CLOUD && window.SS_CLOUD.url && window.SS_CLOUD.key ? window.SS_CLOUD : null;
  const CLOUD_KEY = "space-sliders.cloud-code";
  const CODE_ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const cloudCodeNow = () => {
    try {
      return localStorage.getItem(CLOUD_KEY) || "";
    } catch {
      return "";
    }
  };
  const cloudCodeSet = (code) => {
    try {
      localStorage.setItem(CLOUD_KEY, code);
    } catch {
      /* (no storage: the code lives this visit only) */
    }
  };
  const shortCode = (raw) => {
    const t = String(raw || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
    return t.length === 12 && [...t].every((c) => CODE_ABC.includes(c)) ? t : "";
  };
  const showCode = (code) => code.replace(/(.{4})(?=.)/g, "$1-");
  function newCloudCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    return [...bytes].map((x) => CODE_ABC[x % CODE_ABC.length]).join("");
  }
  async function cloudCall(fn, body) {
    const headers = { apikey: CLOUD.key, "Content-Type": "application/json" };
    if (CLOUD.key.startsWith("eyJ")) headers.Authorization = `Bearer ${CLOUD.key}`;
    const res = await fetch(`${CLOUD.url.replace(/\/$/, "")}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`cloud ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  async function cloudPut() {
    const code = cloudCodeNow();
    if (!CLOUD || !code) return;
    await cloudCall("save_progress", { p_code: code, p_data: await progressCode() });
  }
  let cloudTimer = 0;
  function cloudSoon() {
    if (!CLOUD || !cloudCodeNow()) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(() => cloudPut().catch(() => {}), 15000);
  }
  // (leaving the page: what was waiting goes now)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && cloudTimer) {
      clearTimeout(cloudTimer);
      cloudTimer = 0;
      cloudPut().catch(() => {});
    }
  });

  /** The progress code's window: your code to copy, and a place to type one. */
  async function openCodeBox() {
    const box = document.createElement("div");
    box.className = "ad-offer code-box";
    box.innerHTML = `<div class="ad-offer-card code-card">
      <h3></h3><p class="code-note"></p>
      ${CLOUD ? `<output class="code-short"></output>` : `<textarea class="code-mine" readonly rows="4" spellcheck="false"></textarea>`}
      <button type="button" class="btn primary code-copy"></button>
      <p class="code-sub"></p>
      ${CLOUD ? `<input class="code-theirs" type="text" maxlength="40" spellcheck="false" autocomplete="off" autocapitalize="characters" />` : `<textarea class="code-theirs" rows="3" spellcheck="false" autocomplete="off"></textarea>`}
      <button type="button" class="btn secondary code-load"></button>
      <small class="code-error" hidden></small>
      <button type="button" class="sheet-close" aria-label="">✕</button>
    </div>`;
    const $$ = (q) => box.querySelector(q);
    $$("h3").textContent = T`Progresa kods`;
    $$(".code-note").textContent = T`Saglabā šo kodu. Ar to turpināsi citā ierīcē vai pārlūkā.`;
    $$(".code-copy").textContent = T`Kopēt`;
    $$(".code-sub").textContent = T`Ir kods?`;
    $$(".code-theirs").placeholder = CLOUD ? "XXXX-XXXX-XXXX" : T`Ielīmē kodu šeit`;
    $$(".code-load").textContent = T`Turpināt ar šo kodu`;
    $$(".sheet-close").setAttribute("aria-label", T`Aizvērt`);
    $$(".sheet-close").onclick = () => box.remove();
    box.addEventListener("click", (e) => e.target === box && box.remove());
    document.body.appendChild(box);
    const err = $$(".code-error");
    const fail = (text) => {
      err.textContent = text;
      err.hidden = false;
    };
    let mineText = "";
    if (CLOUD) {
      // this game's short code (made the first time), and its copy sent up now
      let code = cloudCodeNow();
      if (!shortCode(code)) cloudCodeSet((code = newCloudCode()));
      mineText = showCode(code);
      const out = $$(".code-short");
      out.textContent = mineText;
      out.classList.add("saving");
      $$(".code-copy").disabled = true;
      try {
        await cloudPut();
        out.classList.remove("saving");
        $$(".code-copy").disabled = false;
      } catch {
        out.classList.remove("saving");
        out.classList.add("offline");
        fail(T`Kosmoss neatbild. Kods vēl nav saglabāts, pamēģini vēlāk.`);
      }
    } else {
      const mine = $$(".code-mine");
      mine.value = mineText = await progressCode();
      mine.addEventListener("focus", () => mine.select());
    }
    $$(".code-copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(mineText);
      } catch {
        $$(".code-mine")?.select();
        document.execCommand?.("copy");
      }
      $$(".code-copy").textContent = T`Nokopēts`;
    };
    let armed = null;
    $$(".code-load").onclick = async () => {
      err.hidden = true;
      const typed = $$(".code-theirs").value;
      let saved;
      let code = "";
      try {
        code = CLOUD ? shortCode(typed) : "";
        if (code) {
          $$(".code-load").disabled = true;
          const data = await cloudCall("load_progress", { p_code: code }).finally(() => ($$(".code-load").disabled = false));
          if (!data) throw new Error("no such code");
          saved = await readProgressCode(data);
        } else saved = await readProgressCode(typed);
      } catch (e) {
        fail(String(e?.message || "").startsWith("cloud") ? T`Kosmoss neatbild. Pamēģini vēlāk.` : T`Šis kods neder. Brūss pārbaudīja divreiz.`);
        armed = null;
        $$(".code-load").textContent = T`Turpināt ar šo kodu`;
        $$(".code-load").classList.remove("armed");
        return;
      }
      // two taps: this progress is about to be replaced by the code's
      if (armed !== typed) {
        armed = typed;
        $$(".code-load").textContent = T`Šī ierīce aizmirsīs savu progresu. Spied vēlreiz`;
        $$(".code-load").classList.add("armed");
        return;
      }
      // (from now on this game keeps the code it came from: both places save into one copy)
      if (code) cloudCodeSet(code);
      progress = saved;
      saveProgress();
      clearTimeout(cloudTimer);
      cloudTimer = 0;
      if (Prefs) await Prefs.set({ key: STORAGE_KEY, value: JSON.stringify(progress) }).catch(() => {});
      try {
        sessionStorage.setItem("space-sliders.skipSplash", "1");
      } catch {
        /* (no storage: the splash once more) */
      }
      location.reload();
    };
  }

  // ---------- keyboard ----------

  els.board.addEventListener("keydown", (event) => {
    if (state.status !== "playing") return;
    if (event.key === "b" || event.key === "B") {
      event.preventDefault();
      toggleBank();
      return;
    }
    const count = state.feeds.length;
    if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
      keyAim = keyAim === null ? 0 : (keyAim + step + count) % count;
      handleAim(keyAim);
    } else if ((event.key === "Enter" || event.key === " ") && keyAim !== null) {
      event.preventDefault();
      handleFire(keyAim);
    }
  });
  els.board.addEventListener("blur", () => {
    if (view.aimed === null) view.clearPreview();
  });

  // ---------- buttons ----------

  els.restartBtn.addEventListener("click", restart);
  $("undoBtn").addEventListener("click", () => undoShot());
  // audio may only start after a user gesture
  const unlockAudio = () => sound.unlock();
  document.addEventListener("pointerdown", unlockAudio, true);
  document.addEventListener("keydown", unlockAudio, true);
  /**
   * The app sent to the background (swiped up) and back. While away the phone stops our clock, our
   * animations and the speaker, and may take back the graphics. Leaving a level puts it on pause (the
   * menu), so nothing runs on unseen; coming back the clock starts from now and the board is drawn
   * again from the true state.
   */
  document.addEventListener("visibilitychange", () => {
    sound.suspend(document.hidden);
    if (document.hidden) {
      const quiet = els.menuSheet.hidden && els.continueSheet.hidden && els.storySheet.hidden && els.comic.hidden && els.roomIntro.hidden && els.mapScreen.hidden && els.lobbyScreen.hidden && els.resultSheet.hidden && !coaching && !specialCoach;
      if (state && state.status === "playing" && !arena && !tutorial.active && quiet) {
        try {
          openMenu();
        } catch (err) {
          console.error(err);
        }
      }
      return;
    }
    lastFrame = performance.now();
    // (the field slept while the app was away: drawn again)
    view.canvas?.kick();
    try {
      if (state && !inFlight) {
        view.sync(state);
        updateHud();
        if (state.mode === "timed") updateTimebar();
      }
    } catch (err) {
      console.error(err);
    }
  });
  els.sfxToggle.addEventListener("click", () => {
    progress.sfx = !progress.sfx;
    sound.setSfx(progress.sfx);
    sound.play("ui");
    saveProgress();
    renderSoundToggles();
  });
  els.feelToggle.addEventListener("click", () => {
    progress.feel = progress.feel === false;
    feel.setOn(progress.feel);
    feel.play("armed");
    saveProgress();
    renderSoundToggles();
  });
  /**
   * Test mode: the latest sector begun goes back under the clouds (and the
   * next tap the one before it), to test a sector again without winning
   * everything up to it. When we entered a sector, a copy of the progress
   * was put aside: that copy comes back. An older save has no copy: then
   * everything of that sector and beyond is cleared by hand (as well as it can be).
   */
  const SNAP_KEY = (s) => `${STORAGE_KEY}.snap.${s}`;
  /** Entering a sector for the first time: put a copy of the progress aside. */
  function snapshotSector(id) {
    const s = L.parseStop(id || "")?.sector;
    if (typeof s !== "number" || Object.keys(progress.done).some((k) => L.parseStop(k)?.sector === s)) return;
    try {
      if (!localStorage.getItem(SNAP_KEY(s))) localStorage.setItem(SNAP_KEY(s), JSON.stringify(progress));
    } catch {
      /* no storage: no copy */
    }
  }
  /**
   * Test mode: a copy before the sector's boss (in the last sector: before
   * the first of the hero tentacles, its talks and all), to fight it again.
   */
  const BOSS_KEY = `${STORAGE_KEY}.snap.boss`;
  const bossGate = (id) => {
    const p = L.parseStop(id || "");
    if (!p) return false;
    return p.sector === L.FINALE_SECTOR ? id === `${p.sector}:ht1` || (id === `${p.sector}:boss` && !localBossSnap(p.sector)) : id === `${p.sector}:boss`;
  };
  function localBossSnap(s) {
    try {
      const snap = JSON.parse(localStorage.getItem(BOSS_KEY) || "null");
      return snap && snap.sector === s ? snap : null;
    } catch {
      return null;
    }
  }
  function snapshotBoss(id) {
    if (!bossGate(id) || progress.done[id]) return;
    const s = L.parseStop(id).sector;
    if (localBossSnap(s)) return;
    try {
      localStorage.setItem(BOSS_KEY, JSON.stringify({ sector: s, progress }));
    } catch {
      /* no storage: no copy */
    }
  }
  function rewindBoss() {
    const all = (() => {
      try {
        return JSON.parse(localStorage.getItem(BOSS_KEY) || "null");
      } catch {
        return null;
      }
    })();
    if (!all) return;
    const keep = Object.fromEntries(KEEP_ON_REWIND.map((k) => [k, progress[k]]));
    for (const k of Object.keys(progress)) delete progress[k];
    Object.assign(progress, JSON.parse(JSON.stringify(all.progress)), keep);
    applyLooks();
    offRoad = null;
    mapFx = { raid: false, reveal: null, king: null };
    saveProgress();
    updateWallet();
    updateBank();
    renderSoundToggles();
    closeSheets();
    openMap();
    setMessage(T`Bosis atkal gaida.`, "good");
  }
  /** The latest sector with anything done in it (the one a rewind takes back), or null. */
  function rewindTarget() {
    const sectors = Object.keys(progress.done).map((k) => L.parseStop(k)?.sector).filter((x) => typeof x === "number");
    return sectors.length ? Math.max(...sectors) : null;
  }
  // the settings stay as they are; only the voyage goes back
  const KEEP_ON_REWIND = ["cheat", "cheatUnlocked", "sfx", "music", "feel", "lang", "assist", "mapSpeed", "tutorialDone", "mapVersion"];
  function rewindSector() {
    const s = rewindTarget();
    if (s === null) return;
    let snap = null;
    try {
      snap = JSON.parse(localStorage.getItem(SNAP_KEY(s)) || "null");
    } catch {
      snap = null;
    }
    if (snap) {
      const keep = Object.fromEntries(KEEP_ON_REWIND.map((k) => [k, progress[k]]));
      for (const k of Object.keys(progress)) delete progress[k];
      Object.assign(progress, snap, keep);
      applyLooks();
    } else clearSectorsFrom(s);
    // the arena is sector 5's: going back there, its fights start again from nothing
    if (s <= L.POLICE_SECTOR) {
      resetArena();
      // (the sector's copy is taken at its first level, after the police already stopped us: they wait again)
      delete progress.police;
      for (const k of Object.keys(progress.seen)) if (/^scene:police/.test(k)) delete progress.seen[k];
    }
    // the copies of this sector and beyond are spent
    try {
      for (let k = s; k < 12; k++) localStorage.removeItem(SNAP_KEY(k));
      const b = JSON.parse(localStorage.getItem(BOSS_KEY) || "null");
      if (b && b.sector >= s) localStorage.removeItem(BOSS_KEY);
    } catch {
      /* fine */
    }
    progress.seen[`chapter:${s}`] = true; // (no chapter card again on the way back in)
    offRoad = null;
    mapFx = { raid: false, reveal: null, king: null };
    saveProgress();
    updateWallet();
    updateBank();
    renderSoundToggles();
    closeSheets();
    openMap();
    setMessage(T`${s + 1}. sektors atiestatīts.`, "good");
  }
  /** Back before the arena: no ticks, no streak, no gladiators, no Maximus (the best score stays). */
  function resetArena() {
    for (const k of ["arenaWins", "arenaStreak", "arenaNet", "arenaBonus", "gladiator"]) delete progress[k];
    for (const k of Object.keys(progress.seen)) if (/^(scene:(arena|rex)|arena)/.test(k)) delete progress.seen[k];
    if (Array.isArray(progress.ships) && progress.ships.includes("maximus")) {
      progress.ships = progress.ships.filter((x) => x !== "maximus");
      if (!progress.ships.includes(progress.ship)) progress.ship = progress.ships.includes("breaker") ? "breaker" : progress.ships[0];
    }
  }
  /** An older save with no copy: everything of sector s and beyond is taken out by hand. */
  function clearSectorsFrom(s) {
    // a stop id ("3:r2", "4:shop:map"…) of sector s or beyond
    const late = (key) => {
      const [head, rest] = String(key).split(/:(.*)/);
      return rest !== undefined && /^\d+$/.test(head) && Number(head) >= s;
    };
    // tables keyed by the sector number itself
    const BY_SECTOR = ["sieges", "siegeFreed", "siegeAt", "portals", "light", "realm", "radio"];
    const basesGone = Object.keys(progress.done).filter((k) => late(k) && /:p\d+b$/.test(k)).length;
    // every table keyed by stop ids ("3:r2", "4:shop:map"…) or by sector numbers
    for (const [key, value] of Object.entries(progress)) {
      if (key === "seen" || !value || typeof value !== "object" || Array.isArray(value)) continue;
      for (const k of Object.keys(value)) if (late(k) || (BY_SECTOR.includes(key) && /^\d+$/.test(k) && Number(k) >= s)) delete value[k];
    }
    // what was seen there: its chapter cards, its places, its scenes
    const SCENES = { 2: /^scene:(guard|lair|lavaRaid|amurs|villain3|barNoPirates)/, 3: /^scene:(crack|villain4|fake|siege)/, 4: /^scene:(police|merchantOldMaps|kaiJail|kaiCave|kaiRobbed|cave|heldFreed|shark|heist|rex)/, 5: /^scene:king/ };
    for (const k of Object.keys(progress.seen)) {
      const m = /^(chapter|bar|king):(\d+)/.exec(k);
      if (m && Number(m[2]) >= s) delete progress.seen[k];
      for (const [sec, re] of Object.entries(SCENES)) if (Number(sec) >= s && re.test(k)) delete progress.seen[k];
    }
    progress.skulls = Math.max(0, (progress.skulls || 0) - basesGone);
    if (s <= L.POLICE_SECTOR) {
      delete progress.police;
      delete progress.oldMapsGiven;
      delete progress.jailAt;
      delete progress.cave;
      // Āmurs's job undone: pirates only if the stranger's ship is still ours
      if (progress.sharkJob && !progress.ships.includes("stranger")) progress.pirateStatus = false;
      delete progress.sharkJob;
      delete progress.sharkRearm;
      delete progress.arenaBan;
      delete progress.rexBet;
      delete progress.bypassShown;
      delete progress.routes[`${L.POLICE_SECTOR}:by`];
      if (progress.lavaAtArena) {
        progress.lavaAtArena = false;
        if (!progress.ships.includes("stranger")) progress.ships.push("stranger");
        markShipSeen("stranger");
      }
    }
    if (s <= 2) {
      // the stranger's ship was taken in sector 3: not any more
      progress.guardPaid = false;
      progress.pirateStatus = false;
      progress.ships = progress.ships.filter((x) => x !== "stranger");
      if (!progress.ships.includes(progress.ship)) progress.ship = progress.ships[0];
    }
  }
  els.musicToggle.addEventListener("click", () => {
    progress.music = !progress.music;
    sound.setMusic(progress.music);
    saveProgress();
    renderSoundToggles();
  });
  els.mapShopBtn.addEventListener("click", openShop);
  // while something flies on the map: held down, everything goes three times faster; let go, normal again
  const mapSpeedBtn = $("mapSpeed");
  const showMapSpeed = () => {
    mapSpeedBtn.classList.toggle("on", starMap.speed > 1);
    mapSpeedBtn.textContent = starMap.speed > 1 ? "⏩ ×3" : "⏩";
  };
  starMap.setSpeed(1);
  delete progress.mapSpeed;
  showMapSpeed();
  const speedUp = (on) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    if ((starMap.speed > 1) === on) return;
    starMap.setSpeed(on ? 3 : 1);
    showMapSpeed();
    if (on) sound.play("tap");
  };
  mapSpeedBtn.addEventListener("pointerdown", (event) => {
    mapSpeedBtn.setPointerCapture?.(event.pointerId);
    speedUp(true)(event);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) mapSpeedBtn.addEventListener(type, speedUp(false));
  mapSpeedBtn.addEventListener("click", (event) => event.stopPropagation());
  mapSpeedBtn.addEventListener("contextmenu", (event) => event.preventDefault());
  els.shopSheet.addEventListener("click", (event) => {
    if (event.target === els.shopSheet || event.target.closest("[data-close]")) {
      els.shopSheet.hidden = true;
      sound.duck(overlayOpen());
      if (!els.lobbyScreen.hidden) renderLobby();
    }
  });
  els.stationSheet.addEventListener("click", (event) => {
    if (event.target === els.stationSheet || event.target.closest("[data-close]")) leaveStation();
  });
  els.storyYes.addEventListener("click", () => answerStory(true));
  els.stationRetry.addEventListener("click", () => {
    const st = stationOf(stationId);
    if (!st.retry) return;
    closeSheets();
    closeMap();
    startTrap(st.retry, true);
  });
  els.storyNo.addEventListener("click", () => answerStory(false));
  els.resetBtn.addEventListener("click", resetVoyage);
  $("codeBtn")?.addEventListener("click", openCodeBox);
  $("lobbyCodeBtn")?.addEventListener("click", openCodeBox);

  // ---------- Christmas: Santa flies past (the lobby's window, the map), and a tap on him is a gift ----------
  // (from the 1st of December to Epiphany; one gift a day)
  const santaSeason = () => {
    const d = new Date();
    return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
  };
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
  document.body.classList.toggle("xmas", santaSeason());
  function santaGift(event) {
    event.stopPropagation();
    if (!santaSeason()) return;
    if (progress.santaDay === todayKey()) {
      notice(T`Salavecis tev šodien jau iedeva. Viņš skaita.`, T`Rīt viņš lidos atkal.`);
      return;
    }
    progress.santaDay = todayKey();
    const cap = poolCap();
    const room = STOCK_TYPES.filter((t) => cap[t] > progress.stock[t]);
    let gift = "";
    if (room.length && Math.random() < 0.5) {
      const t = room[Math.floor(Math.random() * room.length)];
      gift = storeSpecials({ [t]: 1 });
      sound.play("gem");
    }
    if (!gift) {
      const coins = 20 + 5 * Math.floor(Math.random() * 9);
      progress.coins += coins;
      gift = T`+${coins} monētas`;
      sound.play("coin");
    }
    saveProgress();
    updateWallet();
    notice(T`Ho-ho-ho! Dāvana no Salaveča.`, gift);
  }
  for (const id of ["santaWin", "santaMap"]) $(id)?.addEventListener("click", santaGift);
  // the lucky dice over the board: the mouse brushes one, and it swings (and slowly settles).
  // (They let every click through: the brush is found by where the mouse is, over the die itself, not its string.)
  {
    const dice = [...document.querySelectorAll(".die")];
    const inside = new Set();
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || !dice[0]?.offsetParent) return;
      for (const die of dice) {
        const r = die.getBoundingClientRect();
        const over = e.clientX > r.left + r.width * 0.1 && e.clientX < r.right - r.width * 0.1 && e.clientY > r.top + r.height * 0.5 && e.clientY < r.bottom - r.height * 0.04;
        if (over && !inside.has(die)) {
          die.classList.remove("kick");
          void die.offsetWidth;
          die.classList.add("kick");
        }
        if (over) inside.add(die);
        else inside.delete(die);
      }
    }, { passive: true });
    for (const die of dice) {
      die.addEventListener("animationend", (e) => {
        if (e.animationName.startsWith("dieKick")) die.classList.remove("kick");
      });
    }
  }
  els.langPicker.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-lang]");
    if (btn) I18N.setLang(btn.dataset.lang);
  });
  els.menuBtn.addEventListener("click", toMap);
  els.realmBack.addEventListener("click", () => (caveOpen ? leaveCave() : leaveRealm()));
  els.capsuleSlot.addEventListener("click", () => {
    const pct = state && state.capsule;
    setMessage(pct ? T`Laika kapsula +${pct}%: kad laiks beigsies, tā piepildīs iesvītroto joslas daļu.` : T`Te ielāde laika kapsulu. Tās pārdod veikalos; lielākām vajag kuģa uzlabojumu.`, "info");
  });
  els.mineRefill.addEventListener("click", refillCrystal);
  els.mapMenuBtn.addEventListener("click", openLobby);
  els.lobbyPlayBtn.addEventListener("click", () => {
    if (document.querySelector(".iris-veil.on")) return;
    // "Lidot": the map opens in a circle in the middle of the lobby and grows over it
    closeLobby();
    openMap();
    iris();
    wait(IRIS_MS).then(() => {
      if (!progress.done["0:r1"] && !progress.seen["scene:intro"]) runIntro();
    });
  });
  els.comic.addEventListener("click", comicNext);
  els.comicSkip.addEventListener("click", (event) => {
    event.stopPropagation();
    comicEnd(undefined);
  });
  els.garageTile.addEventListener("click", openShop);
  els.gemShopTile.addEventListener("click", () => openGemShop());
  $("pathChip").addEventListener("click", () => openPath());
  els.puzzleTile.addEventListener("click", () => openPuzzles());
  // the arena straight from the lobby (once we have been there)
  $("arenaTile").addEventListener("click", () => {
    // (not found on the map yet: it shakes, a buzz, and stays shut)
    const tile = $("arenaTile");
    if (tile.classList.contains("locked")) {
      tile.classList.remove("shake");
      void tile.offsetWidth;
      tile.classList.add("shake");
      feel.play("refuse");
      sound.play("bossWall");
      return;
    }
    if (arenaBanned()) return void playScene("rexBanned");
    closeLobby();
    openMap();
    arenaEntrance();
  });
  els.settingsBtn.addEventListener("click", openMenu);
  for (const sheet of [els.puzzleSheet, els.gemShopSheet, els.mineSheet, $("pathSheet")]) {
    sheet.addEventListener("click", (event) => {
      if (event.target === sheet || event.target.closest("[data-close]")) {
        sheet.hidden = true;
        sound.duck(overlayOpen());
        if (!els.lobbyScreen.hidden) renderLobby();
        // came from an empty place in the garage: back to the garage, filled
        if (sheet === els.gemShopSheet && gemShopFromBay) openShop();
        gemShopFromBay = false;
      }
    });
  }
  // ---------- a swipe to the right closes the open page (a shop, the garage, the puzzles…), the way phones go back ----------
  {
    // (every shop of the game is the station page: the level shops, the outposts, the bars, the shops at the sector's end)
    const SWIPE_SHEETS = ["menuSheet", "mineSheet", "puzzleSheet", "pathSheet", "gemShopSheet", "shopSheet", "stationSheet", "arenaSheet"];
    let sw = null;
    const openSheet = () => SWIPE_SHEETS.map((id) => $(id)).filter((el) => el && !el.hidden).pop() || null;
    // (a strip that scrolls sideways keeps its own swipes)
    const sideScroller = (el) => {
      for (let n = el; n && n !== document.body && !n.classList.contains("sheet-card"); n = n.parentElement) if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
      return false;
    };
    document.addEventListener(
      "touchstart",
      (e) => {
        const sheet = openSheet();
        if (!sheet || e.touches.length !== 1 || !els.storySheet.hidden || document.querySelector(".ad-offer") || sideScroller(e.target)) return void (sw = null);
        const t = e.touches[0];
        sw = { sheet, card: sheet.querySelector(".sheet-card"), x: t.clientX, y: t.clientY, t: performance.now(), dx: 0, on: false };
      },
      { passive: true },
    );
    document.addEventListener(
      "touchmove",
      (e) => {
        if (!sw) return;
        const t = e.touches[0];
        const dx = t.clientX - sw.x;
        const dy = t.clientY - sw.y;
        if (!sw.on) {
          if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) return void (sw = null); // a scroll up or down
          if (dx < 14) return;
          sw.on = true;
          sw.card.style.transition = "none";
        }
        sw.dx = Math.max(0, dx);
        sw.card.style.transform = `translateX(${sw.dx}px)`;
        sw.card.style.opacity = String(Math.max(0.35, 1 - sw.dx / 500));
      },
      { passive: true },
    );
    const end = () => {
      if (!sw) return;
      const { sheet, card, dx, t, on } = sw;
      sw = null;
      if (!on) return;
      const fast = dx > 50 && dx / (performance.now() - t) > 0.6;
      card.style.transition = "transform 0.22s ease-out, opacity 0.22s ease-out";
      if (dx > Math.min(120, innerWidth * 0.3) || fast) {
        card.style.transform = `translateX(${innerWidth}px)`;
        card.style.opacity = "0";
        setTimeout(() => {
          card.style.transition = card.style.transform = card.style.opacity = "";
          // one step back: a page inside the page first (the garage's arsenal, a puzzle block), else the whole page
          const inner = [sheet.querySelector(".garage-panel-back"), sheet.querySelector(".puzzle-back")].find((b) => b && b.offsetParent);
          (inner || sheet.querySelector(".sheet-close, #arenaClose"))?.click();
        }, 200);
      } else {
        card.style.transform = "";
        card.style.opacity = "";
        setTimeout(() => (card.style.transition = ""), 240);
      }
    };
    document.addEventListener("touchend", end, { passive: true });
    document.addEventListener("touchcancel", end, { passive: true });
  }
  els.assistPicker.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-assist]");
    if (!btn) return;
    progress.assist = btn.dataset.assist;
    saveProgress();
    renderAssistPicker();
  });
  els.menuSheet.addEventListener("click", (event) => {
    if (event.target === els.menuSheet || event.target.closest("[data-close]")) closeSheets();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && (!els.menuSheet.hidden || !els.puzzleSheet.hidden || !els.gemShopSheet.hidden || !els.shopSheet.hidden)) closeSheets();
    else if (event.key === "Escape" && !els.mapScreen.hidden) closeMap();
  });
  // Android's back button: one step back (a window, the map), from the lobby the phone's home screen
  const AppPlugin = nativePlugin("App");
  if (AppPlugin && window.Capacitor.getPlatform() === "android") {
    const seen = (el) => Boolean(el && el.offsetParent !== null);
    AppPlugin.addListener("backButton", () => {
      if (document.getElementById("splash") || document.querySelector(".lang-first")) return;
      const offer = document.querySelector(".ad-offer");
      if (offer) return void (offer.querySelector(".ad-no") || offer.querySelector("button"))?.click();
      const panelBack = $("garagePanelBack");
      if (seen(panelBack)) return void panelBack.click();
      const sheets = [...document.querySelectorAll(".sheet:not([hidden])")];
      if (sheets.length) return void sheets[sheets.length - 1].querySelector("[data-close]")?.click();
      if (!els.realmScreen.hidden) return void $("realmBack")?.click();
      if (!els.mapScreen.hidden) return void closeMap();
      if (!els.lobbyScreen.hidden) return void AppPlugin.minimizeApp();
      $("menuBtn")?.click();
    });
  }

  // Read-only hook for automated browser tests (tools/qa).
  // the studio's mark lifting: the lobby begins (what Brūss is doing starts as it is seen)
  window.addEventListener("splashdawn", () => {
    if (!els.lobbyScreen.hidden) renderLobby();
  }, { once: true });
  // the iPhone app: once the studio's mark and the language are behind us, the ads' consent (where asked) and the store's prices
  if (AdMob || Store) {
    const ready = () => {
      if (document.getElementById("splash") || document.querySelector(".lang-first")) return void setTimeout(ready, 700);
      startAds();
      loadPrices();
    };
    setTimeout(ready, 1200);
  }
  /** Settings: "privacy choices" (Europe, as the consent asks) and "restore purchases" (the iPhone app). */
  function renderPrivacyButtons() {
    const priv = $("privacyBtn");
    const rest = $("restoreBtn");
    if (priv) priv.hidden = !privacyChoices;
    if (rest) rest.hidden = !Store;
  }
  $("privacyBtn")?.addEventListener("click", () => {
    sound.play("ui");
    AdMob?.showPrivacyOptionsForm().catch((err) => console.error(err));
  });
  $("restoreBtn")?.addEventListener("click", restorePurchases);
  renderPrivacyButtons();
  window.SlidersGame = {
    get inFlight() {
      return inFlight;
    },
    get state() {
      return state;
    },
    get busy() {
      return inFlight > 0;
    },
    get progress() {
      return progress;
    },
    get view() {
      return view;
    },
    crackScreen,
    coachChip,
    finaleEnd: () => finaleEnd(),
    finaleDash: () => finaleDash().then(() => finaleLight10()),
    startAnomaly: (id) => startAnomaly(id),
    diamondsStolen: () => diamondsStolen(),
    beckon: (id) => starMap.beckon(id),
    get arena() {
      return arena;
    },
    arenaEnd: () => arenaEnd(),
    startArena: (k) => startArena(k),
    becomeGladiator: () => becomeGladiator(),
    gladiatorBroke: () => gladiatorBroke(),
    startStop,
    fire: (i) => handleFire(i),
    nearby: (d) => starMap.nearby(d),
    // (tests: jump to the friends' part, or straight on to the two of us)
    openStation: (id) => openStation(id),
    finaleJump: (to) => {
      if (to === "allies") finaleAllies();
      if (to === "alone") {
        if (finalePhase === "fight") finaleAllies().then(() => setTimeout(() => finaleDry(document.querySelector(".finale-row")), 500));
      }
      return finalePhase;
    },
    finalePhase: () => finalePhase,
    finaleEyeTest: async () => {
      finaleEyeOpen();
      await finaleEyeFinish();
    },
    flyThenStart,
    openMap: () => openMap(),
    revealOnMap: (ids) => {
      mapFx.reveal = ids;
      openMap();
    },
    showMapPieces: (n) => showMapPieces(n),
    openRealm,
    startLevel,
    startTrap,
    startAnomaly,
    startPirate,
    nextStop,
    startPuzzle,
    toggleBank,
    openLobby,
  };

  // a game, not a page: no pinch or double-tap zoom (iOS ignores the viewport's no-zoom)
  document.addEventListener("gesturestart", (e) => e.preventDefault());
  document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });

  translatePage();
  // (an old save's one shared store: shared out to the ships it belongs on)
  if (progress.arsenal) {
    mergeArsenal();
    saveProgress();
  }

  // the game always opens in the lobby; "LIDOT" fades into the map
  // (a brand new player gets the story there; tapping planet 1 starts the guided level)
  if (progress.tutorialDone) startStop(nextStop(), 0, { quiet: true });
  openLobby();
  crashWatch();
  eyeLife();

  /**
   * The monster's eye is alive: now and then it looks left and right, and it
   * blinks (half, closed, half). Hurt (its 2nd and 3rd pictures) it only
   * blinks. The pictures are the user's; both halves change together.
   */
  function eyeLife() {
    for (const n of ["left", "right", "half", "closed"]) new Image().src = `assets/balls/rift-eye-1-${n}.webp`;
    const halves = () => document.querySelectorAll('body[data-boss="eye"] .ball.blk-boss');
    const look = (v) => halves().forEach((el) => (v ? (el.dataset.look = v) : delete el.dataset.look));
    const later = (ms) => new Promise((r) => setTimeout(r, ms));
    const blink = async () => {
      look("half");
      await later(70);
      look("closed");
      await later(110);
      look("half");
      await later(70);
      look("");
    };
    const glance = async () => {
      const first = Math.random() < 0.5 ? "left" : "right";
      look(first);
      await later(900);
      look("");
      await later(250);
      look(first === "left" ? "right" : "left");
      await later(900);
      look("");
    };
    (async function live() {
      for (;;) {
        await later(2200 + Math.random() * 2600);
        if (document.hidden || !halves().length || !state || state.status !== "playing") continue;
        const fresh = halves()[0].dataset.stage === "1" || !halves()[0].dataset.stage;
        if (fresh && Math.random() < 0.4) await glance();
        else await blink();
      }
    })();
  }

  /**
   * The phone closed the game behind our back (it ran out of memory, or a
   * script broke): the next start says where it happened, with the errors
   * caught, so it can be copied and sent. While the game runs it leaves a
   * note every few seconds; a normal exit (the app sent to the background)
   * takes the note away.
   */
  function crashWatch() {
    const RUN = "space-sliders.run";
    const ERR = "space-sliders.errors";
    const read = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k) || "null");
      } catch (e) {
        return null;
      }
    };
    const write = (k, v) => {
      try {
        if (v === null) localStorage.removeItem(k);
        else localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        /* (no storage: nothing to note) */
      }
    };
    const screen = () => (!els.mapScreen.hidden ? "map" : !els.lobbyScreen.hidden ? "lobby" : !els.comic.hidden ? "comic" : state && state.status === "playing" ? "level" : "result");
    const prev = read(RUN);
    const prevTrail = trailBefore;
    const errors = read(ERR) || [];
    window.addEventListener("error", (e) => {
      const list = read(ERR) || [];
      list.push({ t: Date.now(), msg: String(e.message || e.error || "error").slice(0, 200), at: `${(e.filename || "").split("/").pop()}:${e.lineno || 0}`, stop: stopId || null, screen: screen() });
      write(ERR, list.slice(-6));
    });
    window.addEventListener("unhandledrejection", (e) => {
      // (the phone not lending us its speaker for a moment is no error of ours)
      if (/audio device|NotAllowedError|InvalidStateError/i.test(String((e.reason && (e.reason.message || e.reason.name)) || e.reason))) return;
      const list = read(ERR) || [];
      list.push({ t: Date.now(), msg: String((e.reason && (e.reason.stack || e.reason.message)) || e.reason || "rejection").slice(0, 200), at: "promise", stop: stopId || null, screen: screen() });
      write(ERR, list.slice(-6));
    });
    const beat = () => {
      if (document.hidden) return;
      write(RUN, { at: Date.now(), stop: stopId || null, next: nextStop(), screen: screen(), mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null });
    };
    beat();
    setInterval(beat, 4000);
    document.addEventListener("visibilitychange", () => (document.hidden ? write(RUN, null) : beat()));
    window.addEventListener("pagehide", () => write(RUN, null));
    const crashed = prev && Date.now() - prev.at < 3 * 60 * 1000;
    if (!crashed && !errors.length) return;
    write(ERR, null);
    // back where it was: the map, not the lobby
    if (crashed && progress.tutorialDone && prev.screen !== "lobby") {
      closeLobby();
      openMap();
    }
    const lines = [];
    if (crashed) lines.push(T`Spēle iepriekš negaidīti aizvērās.` + ` [${prev.screen} · ${prev.stop || "-"} → ${prev.next || "-"}${prev.mem ? ` · ${prev.mem}MB` : ""}]`);
    if (crashed && prevTrail.length) lines.push(prevTrail.join("\n"));
    for (const e of errors) lines.push(`${new Date(e.t).toLocaleTimeString()} ${e.screen} ${e.stop || "-"}: ${e.msg} (${e.at})`);
    const box = document.createElement("div");
    box.className = "crash-note";
    box.innerHTML = `<div class="crash-card"><b></b><pre></pre><div class="crash-btns"><button type="button" class="crash-copy"></button><button type="button" class="crash-ok"></button></div></div>`;
    box.querySelector("b").textContent = T`Kas notika`;
    box.querySelector("pre").textContent = lines.join("\n");
    box.querySelector(".crash-copy").textContent = T`Kopēt`;
    box.querySelector(".crash-ok").textContent = T`Labi`;
    box.querySelector(".crash-copy").addEventListener("click", () => navigator.clipboard?.writeText(lines.join("\n")).catch(() => {}));
    box.querySelector(".crash-ok").addEventListener("click", () => box.remove());
    document.body.appendChild(box);
  }
})();
