/*
 * Space Sliders — the story: who speaks, and what they say.
 *
 * The cast: Brūss (a grey British Shorthair cat in a flight suit), Pablo (a
 * red betta fish in a round aquarium, Brūss's friend, who ended up here only
 * because he was right beside him), Nezināmais (the Unknown: a masked
 * cyborg nobody knows, who never reveals himself) and Kais (a sly winged trickster who
 * lures them into a trap).
 *
 * What the player is never told until the very end: Nezināmais is Brūss from
 * another time. He pulled Brūss across dimensions so that every trap and
 * every chase would train him for the real enemy, whom they face together
 * at the end. Lines here may hint at it, never say it.
 *
 * A scene is a list of lines: { who, pose, text }. Pictures are written out
 * in full so the one-file build can inline them.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SlidersStory = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CAST = {
    bruss: {
      name: "Brūss",
      color: "#0f6f8f",
      side: "left",
      poses: {
        grumpy: "assets/cast/bruss-grumpy.webp",
        angry: "assets/cast/bruss-angry.webp",
        sly: "assets/cast/bruss-sly.webp",
        surprised: "assets/cast/bruss-surprised.webp",
        yawn: "assets/cast/bruss-yawn.webp",
        sleep: "assets/cast/bruss-sleep.webp",
        blank: "assets/cast/bruss-blank.webp",
      },
    },
    pablo: {
      name: "Pablo",
      color: "#cf3a1c",
      side: "right",
      poses: {
        calm: "assets/cast/pablo-calm.webp",
        angry: "assets/cast/pablo-angry.webp",
        happy: "assets/cast/pablo-happy.webp",
        scared: "assets/cast/pablo-scared.webp",
        greedy: "assets/cast/pablo-greedy.webp",
        cry: "assets/cast/pablo-cry.webp",
      },
    },
    unknown: {
      name: "Nezināmais",
      color: "#a3122b",
      side: "right",
      poses: {
        calm: "assets/cast/unknown-calm.webp",
        angry: "assets/cast/unknown-angry.webp",
        nervous: "assets/cast/unknown-nervous.webp",
        offer: "assets/cast/unknown-offer.webp",
        panic: "assets/cast/unknown-panic.webp",
        threat: "assets/cast/unknown-threat.webp",
        unmask: "assets/cast/unknown-unmask.webp",
      },
    },
    kaija: {
      name: "Kais",
      color: "#c25f0c",
      side: "right",
      poses: {
        tear: "assets/cast/kaija-tear.webp",
        scheme: "assets/cast/kaija-scheme.webp",
        laugh: "assets/cast/kaija-laugh.webp",
        sad: "assets/cast/kaija-sad.webp",
        panic: "assets/cast/kaija-panic.webp",
        cry: "assets/cast/kaija-cry.webp",
        plead: "assets/cast/kaija-plead.webp",
        idea: "assets/cast/kaija-idea.webp",
      },
    },
  };

  // Brūss: calm, dry, hard to impress. Pablo: all energy, all exclamation
  // marks. Nezināmais calls Brūss "runci" (tomcat), never "kaķi".
  // the merchant: a rusty robot with a screen for a face, in every shop
  CAST.merchant = {
    name: "Tirgotājs",
    color: "#c2410c",
    side: "right",
    poses: {
      offer: "assets/cast/merchant-offer.webp",
      sly: "assets/cast/merchant-sly.webp",
      excited: "assets/cast/merchant-excited.webp",
      shock: "assets/cast/merchant-shock.webp",
      meh: "assets/cast/merchant-meh.webp",
      grab: "assets/cast/merchant-grab.webp",
      fight: "assets/cast/merchant-fight.webp",
      flee: "assets/cast/merchant-flee.webp",
      error: "assets/cast/merchant-error.webp",
    },
  };

  // the first pirate captain: a fly in a stolen coat
  CAST.bzz = {
    name: "Kapteinis Bzz",
    color: "#7c2d5a",
    side: "right",
    poses: {
      sly: "assets/cast/bzz-sly.webp",
      angry: "assets/cast/bzz-angry.webp",
      cry: "assets/cast/bzz-cry.webp",
      panic: "assets/cast/bzz-panic.webp",
    },
  };

  // the second captain (sector 2): a lizard who flatters while he counts your coins
  CAST.lurs = {
    name: "Kapteinis Lūrs",
    color: "#4f7d1a",
    side: "right",
    poses: {
      angry: "assets/cast/lizard-angry.webp",
      shock: "assets/cast/lizard-shock.webp",
      sly: "assets/cast/lizard-sly.webp",
      coin: "assets/cast/lizard-coin.webp",
    },
  };

  // the third captain (sector 3): a loud hammerhead who laughs at his own jokes
  CAST.amurs = {
    name: "Kapteinis Āmurs",
    color: "#2f5f8a",
    side: "right",
    poses: {
      angry: "assets/cast/shark-angry.webp",
      shock: "assets/cast/shark-shock.webp",
      laugh: "assets/cast/shark-laugh.webp",
      grin: "assets/cast/shark-grin.webp",
    },
  };

  // the light girl: she waits at the end of the white road (sector 7) with the second light ship
  CAST.goddess = {
    name: "Gaismas meitene",
    color: "#b08a1a",
    side: "right",
    poses: {
      calm: "assets/cast/goddess.webp",
      offer: "assets/cast/goddess-offer.webp",
      sad: "assets/cast/goddess-sad.webp",
      warm: "assets/cast/goddess-warm.webp",
    },
  };

  // the arena's owner: a big tyrannosaur in a red coat with the arena's badge
  CAST.rex = {
    name: "Rex",
    color: "#8a1f2a",
    side: "right",
    poses: {
      welcome: "assets/cast/rex-welcome.webp",
      offer: "assets/cast/rex-offer.webp",
      sly: "assets/cast/rex-sly.webp",
      laugh: "assets/cast/rex-laugh.webp",
      angry: "assets/cast/rex-angry.webp",
    },
  };

  // the bartender of "Violetā Varde": a one-eyed round robot in a bow tie
  CAST.bartender = {
    name: "Bārmenis",
    color: "#6b3fb0",
    side: "right",
    poses: {
      cheers: "assets/cast/bartender-cheers.webp",
      polish: "assets/cast/bartender-polish.webp",
      shake: "assets/cast/bartender-shake.webp",
    },
  };

  // the robbed trader, not from these parts: a being of living fire with a stone mask
  CAST.stranger = {
    name: "Svešzemnieks",
    color: "#8a6a2a",
    side: "right",
    poses: {
      calm: "assets/cast/stranger-calm.webp",
      angry: "assets/cast/stranger-angry.webp",
      happy: "assets/cast/stranger-happy.webp",
      scared: "assets/cast/stranger-scared.webp",
    },
  };

  // the guard at the border of sector 3: a red cyborg bull with a nose ring
  CAST.guard = {
    name: "Sektora sargs",
    color: "#b02a3a",
    side: "right",
    poses: {
      stop: "assets/cast/guard-stop.webp",
      angry: "assets/cast/guard-angry.webp",
      offer: "assets/cast/guard-offer.webp",
      explain: "assets/cast/guard-explain.webp",
    },
  };

  // the guard from the border, unmasked in sector 5 as a police agent
  CAST.agent = { ...CAST.guard, name: "Aģents Bullis" };

  // the galactic police of sector 5: a green parrot inspector (agent Bullis, the guard, is his partner)
  CAST.parrot = {
    name: "Inspektors Vanillo",
    color: "#1f9e4a",
    side: "right",
    poses: {
      badge: "assets/cast/parrot-badge.webp",
      fine: "assets/cast/parrot-fine.webp",
      talk: "assets/cast/parrot-talk.webp",
    },
  };

  // the keeper of the mines: an old bearded miner with a lamp on his helmet and a mug of coffee
  CAST.keeper = {
    name: "Raktuvju sargs",
    color: "#c07a1a",
    side: "right",
    poses: {
      coffee: "assets/cast/keeper-coffee.webp",
      stop: "assets/cast/keeper-stop.webp",
      wink: "assets/cast/keeper-wink.webp",
      sleep: "assets/cast/keeper-sleep.webp",
    },
  };

  // the pirate king: he looks at who broke his base and never says a word
  CAST.king = {
    name: "Pirātu karalis",
    color: "#7a1fa2",
    side: "right",
    poses: {
      crossed: "assets/cast/king-crossed.webp",
      clasp: "assets/cast/king-clasp.webp",
      offer: "assets/cast/king-offer.webp",
      point: "assets/cast/king-point.webp",
    },
  };

  // Bea, the pirate king without the mask (sector 8): the king's armour and cape, the mask in her hands
  CAST.bea = {
    name: "Bea",
    color: "#7a1fa2",
    side: "right",
    poses: {
      calm: "assets/cast/bea-calm.webp",
      cry: "assets/cast/bea-cry.webp",
      offer: "assets/cast/bea-offer.webp",
      point: "assets/cast/bea-point.webp",
      hatchet: "assets/cast/bea-hatchet.webp",
    },
  };
  // Nezināmais with the mask off (sector 10): this dimension's Brūss, older, scarred, half machine
  CAST.oldBruss = {
    name: "Šīs dimensijas Brūss",
    color: "#a3122b",
    side: "right",
    poses: {
      calm: "assets/cast/oldbruss-calm.webp",
      offer: "assets/cast/oldbruss-offer.webp",
      threat: "assets/cast/oldbruss-threat.webp",
      nervous: "assets/cast/oldbruss-nervous.webp",
    },
  };

  const SCENES = {
    // the very first time the map opens
    intro: [
      { who: "pablo", pose: "scared", text: "Brūs! Mosties! Mēs laikam esam KOSMOSĀ!" },
      { who: "bruss", pose: "yawn", text: "Ja tās nav vakariņas, es guļu." },
      { who: "pablo", pose: "happy", text: "Izpētīju, kas un kā! Šaušu es, vadīsi tu!" },
      { who: "unknown", pose: "threat", text: "Beidzot pamodāties. Nebij viegli dabūt jūs šurp." },
      { who: "unknown", pose: "offer", text: "Tiekamies vēlāk, runčuk." },
    ],
    // right after the intro: his ship has flown off to the first boss
    introChase: [
      { who: "pablo", pose: "scared", text: "Aizlaidās!? Kur mēs esam!?" },
      { who: "bruss", pose: "grumpy", text: "Viņš vienīgais zina, kas te notiek. Ķeram." },
    ],
    // we reach the first boss, where he has been waiting
    bossMeet: [
      { who: "unknown", pose: "calm", text: "Iepazīstieties ar Rījēju. Uzvariet viņu, tad runāsim." },
      { who: "pablo", pose: "scared", text: "Jēzu, Jēzu, kas te notiek? Kas ir Rījējs?!" },
      { who: "bruss", pose: "blank", text: "Atkal aizlaidās!" },
    ],
    // the first trap of the voyage: he laughs at the road we picked
    trap: [
      { who: "unknown", pose: "offer", text: "Nepareizais ceļš, runci. Slēdzeni atvērs tikai enerģija." },
      { who: "pablo", pose: "angry", text: "Es taču teicu, ka pa otru pusi!" },
      { who: "bruss", pose: "grumpy", text: "Neteici." },
    ],
    // the first trap broken
    trapBroken: [
      { who: "unknown", pose: "angry", text: "Ok, tas bij ātrāk, nekā gaidīju." },
      { who: "bruss", pose: "sly", text: "Mēs pat neiesvīdām." },
    ],
    // sector 1's boss beaten
    boss1: [
      { who: "pablo", pose: "happy", text: "Es nesapratu, šitam bij jābūt grūti?!" },
      { who: "unknown", pose: "angry", text: "Paveicās. Nākamais sektors būs grūtāks." },
      { who: "bruss", pose: "blank", text: "Pagaidi, eu, ko mēs te darām?" },
    ],
    // sector 2: the boss is next, and he has been gone a long time
    villain2Call: [
      { who: "pablo", pose: "calm", text: "Sen nav redzēts mūsu draugs. Mēs pareizi lidojam?" },
      { who: "bruss", pose: "grumpy", text: "Šķiet, ka tur tālumā es kaut ko redzu." },
    ],
    villain2Hello: [
      { who: "unknown", pose: "offer", text: "Pietrūku, runci?" },
      { who: "pablo", pose: "scared", text: "Kā velnu piemin, velns klāt!" },
      { who: "unknown", pose: "threat", text: "Nākamais boss ir mans mīlulis. Gaidīšu jūs pie viņa." },
    ],
    villain2Meet: [
      { who: "bruss", pose: "grumpy", text: "Šoreiz tu neaizbēgsi!" },
      { who: "unknown", pose: "calm", text: "Neesmu aizmucis. Vispirms mans mīlulis." },
    ],
    // the merchant raised the map's price: once the coins are there, Pablo will not let it go
    mapRemind: [
      { who: "pablo", pose: "greedy", text: "Brūss! Ir nauda! Aidā uz veikalu pēc KARTES!" },
      { who: "bruss", pose: "grumpy", text: "Tev tak nepatīk tas Tirgonis." },
      { who: "pablo", pose: "angry", text: "Man patīk dārgumu kartes!!!" },
    ],
    // a treasure map still on a shelf: now and then Pablo brings it up
    mapLook: [
      { who: "pablo", pose: "greedy", text: "Brūs, tajā veikalā joprojām stāv dārgumu karte! Aizlidojam???" },
    ],
    mapLookBar: [
      { who: "pablo", pose: "greedy", text: "Brūs, bārā joprojām ir dārgumu karte! Aizlidojam?" },
    ],
    mapLookBarPoor: [
      { who: "pablo", pose: "greedy", text: "Brūs, bārā joprojām ir dārgumu karte! Aizlidojam?" },
      { who: "bruss", pose: "grumpy", text: "Mums nav naudas!!!" },
    ],
    mapLookPoor: [
      { who: "pablo", pose: "greedy", text: "Brūs, tajā veikalā joprojām stāv dārgumu karte! Aizlidojam???" },
      { who: "bruss", pose: "grumpy", text: "Mums joprojām nav naudas!!!" },
    ],
    // helping Kais: any other place on the map is refused
    missionFirst: [
      { who: "pablo", pose: "angry", text: "Nekas nav svarīgāks par pašreizējo misiju!" },
    ],
    // leaving the shop with the treasure map still on the shelf
    mapLeave: [
      { who: "pablo", pose: "angry", text: "Brūs! KARTE! Mēs nevaram aiziet bez kartes! Nopērc to! LŪDZU!" },
    ],
    mapLeavePoor: [
      { who: "pablo", pose: "angry", text: "Brūs! KARTE! Mēs nevaram aiziet bez kartes! Nopērc to! LŪDZU!" },
      { who: "bruss", pose: "blank", text: "Mums nav naudas, tu mantkārīgā piraņa." },
    ],
    mapRemindAgain: [
      { who: "pablo", pose: "angry", text: "Karte, Brūss! Nauda ir, karte gaida! Kāpēc mēs vēl neesam veikalā?!" },
    ],
    // sector 2's boss beaten
    boss2: [
      { who: "pablo", pose: "happy", text: "Vēl viens!" },
      { who: "unknown", pose: "angry", text: "Nav slikti. Manas cerības attaisnojas, hahaa." },
      { who: "bruss", pose: "blank", text: "Kādas cerības?" },
    ],
    // the end of every sector from the 3rd: he shows up, mocks, and is gone
    boss3: [
      { who: "unknown", pose: "offer", text: "Trīs sektori, runci. Izskatās, ka tu proti lidot." },
      { who: "bruss", pose: "grumpy", text: "Panāc tuvāk, un redzēsi, ko es protu." },
      { who: "unknown", pose: "calm", text: "Vēlāk, hahaa." },
    ],
    boss4: [
      { who: "unknown", pose: "calm", text: "Jūs mani patīkami pārsteidzat." },
      { who: "pablo", pose: "angry", text: "Mums joprojām ir jautājumi?!" },
      { who: "unknown", pose: "offer", text: "Tev zivtel, te vispār nebij jābūt." },
    ],
    boss5: [
      { who: "unknown", pose: "offer", text: "Policija, sūdzības… bet jūs joprojām lidojat." },
      { who: "bruss", pose: "sly", text: "Tu gan no viņiem labi slēpies." },
      { who: "unknown", pose: "threat", text: "Es neslēpjos. Mani neviens nemeklē." },
    ],
    boss6: [
      { who: "unknown", pose: "calm", text: "Palikusi tikai grabaža. Un tomēr esat šeit." },
      { who: "pablo", pose: "scared", text: "Viņš atkal smejas!" },
      { who: "unknown", pose: "offer", text: "Nē, zivtiņ. Man gribas raudāt." },
    ],
    boss7: [
      { who: "unknown", pose: "angry", text: "Tu atradi vairāk, nekā es cerēju." },
      { who: "bruss", pose: "grumpy", text: "Tad pastāsti." },
      { who: "unknown", pose: "calm", text: "Pēc diviem sektoriem. Ja tiksi." },
    ],
    boss8: [
      { who: "unknown", pose: "calm", text: "Briesmonis krita. Jūs kļūstat spēcīgāki." },
      { who: "pablo", pose: "angry", text: "Mēs tevi tik un tā noķersim!" },
      { who: "unknown", pose: "offer", text: "Es uz to ceru." },
    ],
    boss9: [
      { who: "unknown", pose: "threat", text: "Vēl viens sektors. Tad varbūt uzzināsi visu." },
      { who: "bruss", pose: "sly", text: "Kāpēc ne tagad?" },
      { who: "unknown", pose: "calm", text: "Jo tagad vēl neesi gatavs." },
    ],
    boss10: [
      { who: "pablo", pose: "happy", text: "Es nesapratu, kā, bet izskatās, ka mēs uzvarējām!" },
      { who: "oldBruss", pose: "calm", text: "Jūs esat malači." },
    ],
    // the very end, on the map: the hole is still open; Brūss flies into it in the old rattler
    // the five tentacles gone: before the black hole, a short word
    // lost three times in a row, then five (before the mask comes off: the stranger; after: this world's Brūss)
    loseStreak3: [{ who: "unknown", pose: "angry", text: "Saņemies! Tas tev nav Candy Crush spēlēt!!!" }],
    loseStreak5: [{ who: "unknown", pose: "calm", text: "Es iešu pagulēt. Pasauc, kad tev sāks sanākt!" }],
    loseStreak3Old: [{ who: "oldBruss", pose: "threat", text: "Saņemies! Tas tev nav Candy Crush spēlēt!!!" }],
    loseStreak5Old: [{ who: "oldBruss", pose: "calm", text: "Es iešu pagulēt. Pasauc, kad tev sāks sanākt!" }],
    finaleReady: [
      { who: "oldBruss", pose: "calm", text: "Nice, tu esi mežonis." },
      { who: "bruss", pose: "surprised", text: "Vaaaa, nē nu šitādu mošķi es savā dimensijā atcerētos." },
      { who: "oldBruss", pose: "threat", text: "Aiziet, piebeigsim viņu, kamēr viņš nesaprot, kas te notiek." },
    ],
    finaleEnd: [
      { who: "pablo", pose: "scared", text: "Ko? Tas vēl kustas!?" },
      { who: "oldBruss", pose: "nervous", text: "Plaisa… tā nav aizvērusies." },
      { who: "pablo", pose: "angry", text: "Viņš atkal lien ārā no melnā cauruma!" },
      { who: "oldBruss", pose: "nervous", text: "No šīs puses to aizvērt nevar. Kādam jāielido iekšā." },
      { who: "oldBruss", pose: "threat", text: "…Paldies jums par visu. Tik tālu bez jums es nebūtu ticis. Mans laiks ir pienācis." },
      { who: "pablo", pose: "scared", text: "Jābūt citai izejai…" },
      { who: "pablo", pose: "calm", text: "…Brūs? Kur tu paliki? Aptur to savu trako brāli!" },
      { who: "bruss", pose: "sly", text: "Esmu. Vecajā Grabulī." },
      { who: "bruss", pose: "grumpy", text: "Es tikšu ar viņu galā." },
      { who: "oldBruss", pose: "nervous", text: "Nē! Tā ir mana pasaule. Man tas ir jādara!" },
      { who: "bruss", pose: "blank", text: "Tieši tāpēc tev te jāpaliek. Tev te vēl būs daudz darba." },
      { who: "bruss", pose: "sly", text: "Pablo. Izskatās, ka šejienes Brūsam būs vajadzīga tava palīdzība." },
      { who: "pablo", pose: "cry", text: "Nē. Nē, nē! BRŪS!" },
      { who: "bruss", pose: "sly", text: "Tiekamies otrā pusē, zivs." },
    ],
    // in the light
    finaleCry: [
      // (only a voice in the light: no face yet)
      { who: "pablo", pose: "scared", dark: true, text: "Brūūūūs… Brūūūūūs…" },
      { who: "pablo", pose: "scared", text: "Kāds viņu redz??? Kas notika???" },
      { who: "bea", pose: "cry", text: "Brūs!!! Atbildi!!!" },
    ],
    // after the light: the fleet, no crack, no rattler
    finaleAfter: [
      { who: "oldBruss", pose: "nervous", text: "Vai kāds redz Grabuli???" },
      { who: "bea", pose: "cry", text: "Kur viņš palika???" },
      { who: "pablo", pose: "cry", text: "Viņš mūs visus izglāba…" },
    ],
    // the border of sector 3: pay the toll or go back (ends with the choice)
    guardMeet: [
      { who: "guard", pose: "stop", text: "Stāt! Tālāk tikai ar drošības naudu. Trīs simti. Vai… to zivi. Izskatās pēc jūras gailīša." },
      { who: "pablo", pose: "scared", text: "BRŪS! Tu taču nedomā par to?!" },
      { who: "bruss", pose: "sly", text: "Ļauj man pasapņot, Pablo." },
    ],
    // the old rattler: not in his sector
    guardShip: [
      { who: "guard", pose: "angry", text: "Ar ŠO? Ar tādām grabažām lido tikai pirāti!" },
      { who: "guard", pose: "stop", text: "Ja gribat viesoties manā sektorā, sagādājiet normālu kuģi." },
    ],
    guardShipBuy: [
      { who: "pablo", pose: "calm", text: "Šķiet, ka Tirgotājs mūsu sektorā pārdod kuģi!" },
      { who: "bruss", pose: "grumpy", text: "Kāda starpība ar ko lidot." },
    ],
    guardShipSwap: [
      { who: "bruss", pose: "sly", text: "Iegādāsimies un atgriezīsimies." },
    ],
    guardAgain: [
      { who: "guard", pose: "explain", text: "Ooo, kāds kuģis. Vēl Trīs simti. Vai zivs." },
      { who: "pablo", pose: "scared", text: "Brūs, mani tas bullis sāk kaitināt!" },
    ],
    guardPaid: [
      { who: "guard", pose: "offer", text: "Samaksāts. Pirātu te nav. Garantēju." },
      { who: "pablo", pose: "calm", text: "Vai te lidoja sarkans kuģis?" },
      { who: "guard", pose: "explain", text: "Es neatceros, ko brokastīs ēdu, kur nu vēl sarkanu kuģi. Nākamais!" },
    ],
    // leaving sector 3: he has heard about the lair
    guardRefund: [
      { who: "guard", pose: "explain", text: "Hmm, jūs atradāt pirātu slēptuvi? Te, simts atpakaļ. Pārējo es jau… ieguldīju." },
      { who: "pablo", pose: "angry", text: "Ieguldīji? Kā tad!" },
    ],
    guardLeave: [
      { who: "bruss", pose: "grumpy", text: "Mēs atgriezīsimies." },
    ],
    guardPoor: [
      { who: "pablo", pose: "calm", text: "Mums nav tik daudz monētu." },
      { who: "bruss", pose: "blank", text: "Raktuves. Pirāti. Lādes. Lidosim meklēt." },
    ],
    // sector 2: Kais asks for help (ends with the choice)
    kaijaAsk: [
      { who: "kaija", pose: "tear", text: "Palīgāāāā! Pirāti nolaupīja manu ģimeni! Tepat viņi ir. Lūdzu, palīdziet!" },
      { who: "bruss", pose: "grumpy", text: "Aizdomīgs tipiņš." },
      { who: "pablo", pose: "angry", text: "Viņam ir nelaime! Mēs nevaram aizlidot!" },
    ],
    // the "rescue" was a trap: Kais robs them
    kaijaRobbery: [
      { who: "kaija", pose: "laugh", text: "Paldies par kravu! Mana ģimene to novērtēs… Ā, pag, man taču nav ģimenes! Ha-ha-haaa!" },
      { who: "bruss", pose: "blank", text: "……" },
      { who: "pablo", pose: "angry", text: "Man jau likās, ka viņš aizdomīgs!" },
      { who: "bruss", pose: "blank", text: "……………" },
    ],
    // sector 3: his chest was bait; he takes everything again
    kaijaRaid: [
      { who: "kaija", pose: "laugh", text: "Ha-ha! Paldies, ka atvērāt lādi! Tagad atdodiet visu!" },
      { who: "pablo", pose: "angry", text: "Tu pats mums iedevi to karti!" },
      { who: "bruss", pose: "grumpy", text: "Tu man sit ārā korķus." },
    ],
    // sector 2: they spot him again (ends with the choice)
    kaijaSpotted: [
      { who: "pablo", pose: "angry", text: "Kas tad te?!" },
      { who: "kaija", pose: "panic", text: "Ak nē-nē-nē! Tie esat JŪS?!" },
      { who: "bruss", pose: "sly", text: "Labdien, cienītais. Mums jāaprunājas." },
    ],
    // Kais's room won (all twelve waves): he panics, flees, and later leads us to the map himself
    kaijaShock: [
      { who: "kaija", pose: "panic", text: "Desmitais vilnis?! Neviens vēl nav ticis tik tālu!" },
      { who: "kaija", pose: "cry", text: "Kas jūs tādi esat?!" },
      { who: "bruss", pose: "sly", text: "Kaķis un zivs. Turpini, Pablo." },
    ],
    kaijaFlees: [
      { who: "kaija", pose: "panic", text: "Labi, labi! Krava jūsu! Es… es pazūdu!" },
      { who: "pablo", pose: "happy", text: "Aizbēga!" },
      { who: "bruss", pose: "grumpy", text: "Galaktika ir maza. Satiksimies." },
    ],
    kaijaFollow: [
      { who: "pablo", pose: "angry", text: "Eeee, Brūs, piebremzē, reku mūsu draugs!" },
      { who: "kaija", pose: "plead", text: "Nešaujiet! Es jums kaut ko parādīšu. Dārgumu karti!" },
      { who: "kaija", pose: "idea", text: "Sekojiet man. Es zinu, kur tā ir." },
      { who: "bruss", pose: "grumpy", text: "Es jau sāku pierast." },
    ],
    waveFollow: [
      { who: "kaija", pose: "plead", text: "Vēl mazliet! Esam gandrīz klāt!" },
      { who: "pablo", pose: "angry", text: "Tev labāk mums nemelot!" },
    ],
    kaijaGivesMap: [
      { who: "kaija", pose: "sad", text: "Te tā ir. Dārgumu karte. Tā ved pie lādes šī sektora sākumā." },
      { who: "kaija", pose: "scheme", text: "Tā ir mana pateicība. Godavārds." },
      { who: "pablo", pose: "greedy", text: "Ņemam! Karte izskatās super vērtīga. Paldies!" },
    ],
    // we take the stranger's ship by force: pirates now
    lavaRaidStart: [
      { who: "stranger", pose: "angry", text: "Jūs?! Jūs taču mani izglābāt! Jūs esat pirāti?!" },
      { who: "pablo", pose: "greedy", text: "Mēs nevaram laist garām tādu kuģi!" },
      { who: "bruss", pose: "sly", text: "Nekā personīga." },
    ],
    lavaRaidWon: [
      { who: "stranger", pose: "scared", text: "Ņemiet! Ņemiet, tikai lieciet mani mierā!" },
      { who: "pablo", pose: "happy", text: "Mēs esam PIRĀTI!" },
      { who: "bruss", pose: "grumpy", text: "Kā teiksi." },
      { who: "pablo", pose: "greedy", text: "Uguns Šķēps ir mūsu garāžā! Varam ar to lidot!" },
    ],
    barNoPirates: [
      { who: "bartender", pose: "shake", text: "Stop. Pirātus mēs neapkalpojam." },
      { who: "pablo", pose: "angry", text: "Mēs esam labie pirāti!" },
      { who: "bartender", pose: "shake", text: "Tinaties prom. Ārā." },
    ],
    guardPirate: [
      { who: "guard", pose: "angry", text: "TU! Pretīgais pirāts! Tu nozagi svešzemnieka kuģi!" },
      { who: "guard", pose: "stop", text: "Sods par izdarīto vēl sekos! Viss tiek piefiksēts!" },
      { who: "pablo", pose: "scared", text: "Ouuu… sorry." },
    ],
    // Kais robbed us: his golden ship over ours, and off to the next sector
    kaiAway: [
      { who: "kaija", pose: "laugh", text: "Paldies par sponsorēšanu! Tiekamies nākamajā sektorā!" },
      { who: "pablo", pose: "angry", text: "Kādreiz es tev nokodīšu asti!" },
      { who: "bruss", pose: "blank", text: "…" },
    ],
    // 30k in the purse: Kais flies in and sells his ship
    kaiSells: [
      { who: "kaija", pose: "scheme", text: "Psst, kaķi! Dzirdu, kā tavā makā šķind trīsdesmit tūkstoši." },
      { who: "kaija", pose: "idea", text: "Pārdodu savu kuģi. Zelts, samts, šampanietis. Kolekcijas eksemplārs!" },
      { who: "pablo", pose: "angry", text: "Tas ir tas pats kuģis, ar ko tu mūs apzagi!" },
      { who: "kaija", pose: "laugh", text: "Tieši tāpēc tik dārgs. Ar vēsturi!" },
    ],
    kaiSellsAgain: [{ who: "kaija", pose: "scheme", text: "Atkal es! Zelta Kauliņš vēl gaida. Cena tā pati, sirdsapziņa arī." }],
    kaiSold: [
      { who: "kaija", pose: "laugh", text: "Ha! Pārdevu jums par jūsu pašu naudu!" },
      { who: "bruss", pose: "grumpy", text: "Šoreiz viņam pat nevajadzēja zagt. Paši atdevām." },
      { who: "pablo", pose: "greedy", text: "Bet mums ir šampanietis!" },
    ],
    kaiNotSold: [{ who: "kaija", pose: "sad", text: "Nu ko. Rīt būšu atkal. Un parīt." }],
    kaiRaidWon: [
      { who: "kaija", pose: "panic", text: "Ak nē! Atkal?! Es vēl atgriezīšos!" },
      { who: "bruss", pose: "sly", text: "Kā teiksi." },
    ],
    kaiRaidLost: [
      { who: "kaija", pose: "laugh", text: "Ha-ha-haaa! Paldies par visu!" },
      { who: "bruss", pose: "grumpy", text: "Nopietni?" },
    ],
    // sector 4: the time trap, and the false merchant (Kais with the merchant's face, made with AI)
    // sector 4: the black crack under 62, its three black rooms, and Nezināmais's first test
    crackAhead: [
      { who: "pablo", pose: "scared", text: "Brūs… kas tā par plaisu zem planētas?" },
      { who: "bruss", pose: "blank", text: "Neizskatās labi. Mēs nevaram lidot garām?" },
    ],
    villain4Test: [
      { who: "unknown", pose: "calm", text: "Melnās plaisas. Manas draudzenes." },
      { who: "unknown", pose: "offer", text: "Šis ir tavs pirmais pārbaudījums, runci. Neliec man vilties." },
      { who: "bruss", pose: "grumpy", text: "Kā tu to dari? Kāpēc tu mani tik nenormāli besī?" },
    ],
    crackMeet: [
      { who: "pablo", pose: "scared", text: "Kas, pie visiem svētajiem ūdeņiem, ir TAS?!" },
      { who: "bruss", pose: "surprised", text: "Melnums. Rij visu, kam pieskaras." },
      { who: "bruss", pose: "sly", text: "Bet izskatās, ka viņu var saspridzināt." },
    ],
    crackWon: [
      { who: "pablo", pose: "happy", text: "Plaisa aizvērās!" },
      { who: "bruss", pose: "sly", text: "Priekšpostenis. Laikam visu laiku te stāvēja." },
    ],
    crackMonsterMeet: [
      { who: "pablo", pose: "scared", text: "Atkal tas melnums! Un tagad starp bumbām!" },
      { who: "bruss", pose: "grumpy", text: "Bumbas traucē. Mums arī noderēs." },
    ],
    crackMonsterWon: [
      { who: "pablo", pose: "calm", text: "Ceļš šķeļas. Pa kreisi viss melns…" },
      { who: "bruss", pose: "blank", text: "Tur ir lielā plaisa. Vispirms tā." },
    ],
    crackBigMeet: [
      { who: "pablo", pose: "scared", text: "Tas ir milzīgs! Un tas kustas!" },
      { who: "bruss", pose: "sly", text: "Jo lielāks, jo vairāk vietas sprādzieniem." },
    ],
    crackBigWon: [
      { who: "pablo", pose: "happy", text: "Lielā plaisa pazuda!" },
      { who: "bruss", pose: "grumpy", text: "Nu tad atpakaļ uz krustojumu. Bosu neviens neatcēla." },
    ],
    villain4Meet: [
      { who: "unknown", pose: "calm", text: "Tu uzvarēji melno anomāliju. Divreiz. Apsveicu, runci." },
      { who: "unknown", pose: "threat", text: "Šoreiz nebūs tik viegli." },
    ],
    // sector 5's boss: past the police, the villain himself waits
    villain5Meet: [
      { who: "unknown", pose: "calm", text: "Policija, Rex, Kais… Jūs esat normāli?" },
      { who: "unknown", pose: "offer", text: "Jūs te neesat, lai vārītu sūdus!" },
      { who: "bruss", pose: "angry", text: "Panāc šurp. Parunāsim." },
      { who: "unknown", pose: "threat", text: "Parunā ar manu sargu. Es paskatīšos." },
    ],
    fakeCall: [
      { who: "merchant", pose: "offer", text: "Ksss… te tirgotājs! Man ir slepena noliktava aiz tām raktuvēm. Lielā izpārdošana, tikai šodien!", glitch: { who: "kaija", pose: "laugh", times: 1 } },
      { who: "pablo", pose: "greedy", text: "Izpārdošana? Tur noteikti viss ir lētāk!" },
      { who: "bruss", pose: "grumpy", text: "Hmm… vai viņš tikko noraustījās?" },
      { who: "merchant", pose: "sly", text: "Tie ir… traucējumi. Lidojiet!", glitch: { who: "kaija", pose: "laugh", times: 1 } },
    ],
    fakeReveal: [
      { who: "kaija", pose: "laugh", text: "Ha-ha-haaa! Tirgotājs? Es uzliku viņa seju ar mākslīgo intelektu! Un jūs noticējāt!", glitch: { who: "merchant", pose: "sly" } },
      { who: "pablo", pose: "angry", text: "Nu nopietni?! Atkal tu!" },
      { who: "kaija", pose: "idea", text: "Neticiet visam, ko redzat, čabulīši! Paldies! Ha-haa!", glitch: { who: "merchant", pose: "sly" } },
      { who: "bruss", pose: "grumpy", text: "Šito, Pablo, nevienam nestāstām. Kauns." },
    ],
    fakeRevealWon: [
      { who: "kaija", pose: "panic", text: "Kā?! Jūs izturējāt?! Mana labākā AI seja!", glitch: { who: "merchant", pose: "sly" } },
      { who: "pablo", pose: "angry", text: "KAIS?! Tu biji tirgotājs?!" },
      { who: "kaija", pose: "sad", text: "Neticiet visam, ko redzat… Sī jū!", glitch: { who: "merchant", pose: "sly" } },
      { who: "bruss", pose: "sly", text: "Tam džekam fantāzija strādā." },
    ],
    // sector 5: the galactic police (the bull from the border), the old maps, the arena
    policeStop: [
      { who: "parrot", pose: "badge", text: "Galaktiskā policija! Inspektors Vanillo. Jūs esat aizturēti!" },
      { who: "pablo", pose: "angry", text: "Par ko?! Mēs neko nedarījām!" },
      { who: "parrot", pose: "fine", text: "Pret jums ir sūdzība no tirgoņa. Trešais sektors. Desmit tūkstoši, citādi no sektora neizlidosiet." },
      { who: "guard", pose: "explain", text: "Un es to apstiprinu." },
      { who: "pablo", pose: "scared", text: "Kas tad te? Sargs, kurš garantēja drošību sektorā?!" },
      { who: "guard", pose: "explain", text: "Slepenais aģents. Labais, ne?" },
      { who: "parrot", pose: "badge", text: "Aģents Bullis, mans partneris. Sen strādājam kopā." },
    ],
    // no ship was stolen: our fire friend complained anyway (he says we took his black radio)
    policeWhy: [
      { who: "bruss", pose: "grumpy", text: "Kas par sūdzību?" },
      { who: "parrot", pose: "fine", text: "Svešzemnieks saka, ka jūs nozagāt viņa melno radio." },
      { who: "pablo", pose: "angry", text: "Pats mums iedeva radio! Lai ņem atpakaļ!" },
      { who: "parrot", pose: "talk", text: "Radio viņam nevajag. Viņam vajag desmit tūkstošus." },
      { who: "bruss", pose: "blank", text: "Protams, ka viņam vajag naudu. Vai te ir kāds, kurš nemēģina mūs piešmaukt?" },
    ],
    policeTheft: [
      { who: "agent", pose: "angry", text: "Par nozagto Uguns Šķēpu. Es visu redzēju, pirāti!" },
      { who: "pablo", pose: "scared", text: "Tad lai ņem to kuģi atpakaļ! Mums to nevajag!" },
      { who: "parrot", pose: "talk", text: "Kuģi viņam nevajag. Viņam vajag desmit tūkstošus." },
      { who: "bruss", pose: "grumpy", text: "Nu bet protams. Ieberziens." },
    ],
    policeMaps: [
      { who: "parrot", pose: "talk", text: "Naudas nav? Pelniet. Sods gaidīs pie sektora izejas." },
      { who: "pablo", pose: "scared", text: "Desmit tūkstoši… Mēs nekad tik daudz neesam turējuši rokās." },
    ],
    // sector 5: the road has brought us up to the arena
    arenaNear: [
      { who: "pablo", pose: "greedy", text: "Brūs, skaties! Arēna! Mēs būsim BAGĀTI!" },
      { who: "bruss", pose: "blank", text: "Vai nabagi. Parasti iznāk otrais." },
    ],
    // sector 5: we have kept away from his shop a while, so the merchant calls
    merchantOldMaps: [
      { who: "merchant", pose: "offer", text: "Ksss… Dzirdēju par jūsu nelaimi ar policiju. Sen neesat iegriezušies!" },
      { who: "merchant", pose: "sly", text: "Man ir trīs kartes, ko atdošu Jums pa lēto, bet būsiet man parādā." },
      { who: "bruss", pose: "grumpy", text: "Pa lēto. Protams." },
    ],
    policeShort: [
      { who: "parrot", pose: "fine", text: "Nav desmit tūkstošu? Lādes, arēna… čop čop." },
    ],
    // paid with the warehouse's money: the police smell it
    policeSuspect: [
      { who: "parrot", pose: "fine", text: "Desmit tūkstoši. Tieši tad, kad kāds uzlauza noliktavu. Interesanti." },
      { who: "agent", pose: "angry", text: "Ir lielas aizdomas, ka pie tās laupīšanas esat vainīgi jūs." },
      { who: "parrot", pose: "talk", text: "Pierādījumu mums nav. Ņemam naudu, bet jūs tinieties prom no mana sektora!" },
      { who: "bruss", pose: "sly", text: "Nomierinieties, inspektora kungs. Sī jū." },
    ],
    policePaid: [
      { who: "parrot", pose: "badge", text: "Nu tad beidzot, lieta slēgta. Brīvi!" },
      { who: "stranger", pose: "happy", text: "Desmit tūkstoši! Ha-haaa! Muļķi!" },
      { who: "kaija", pose: "laugh", text: "Es taču teicu, ka šitie ir no citas galaktikas, visam tic, ha-haa." },
      { who: "pablo", pose: "angry", text: "KAIS?! Nu tu nopietni?!" },
      { who: "bruss", pose: "grumpy", text: "Njā, labais. Izskatās, ka mūsu draugam ir jauns komandas biedrs." },
    ],
    // sectors 6–10: the king's trap, the last diamond, the monster and Bea, the crew, the unmasking, the end
    kingTrap: [
      { who: "bzz", pose: "sly", text: "Ooo, kādi cilvēki, un bez apsardzes." },
      { who: "lurs", pose: "coin", text: "Bāzes sagrāvāt. Arēnā mūs pazemojāt." },
      { who: "amurs", pose: "laugh", text: "Ha-haa. Viss beigsies te!" },
      { who: "king", pose: "crossed", text: "Jūs esat nonākuši – galamērķī." },
      { who: "pablo", pose: "scared", text: "Izskatās, ka būs jācīnās ar visiem kopā." },
      { who: "bruss", pose: "grumpy", text: "Labi. Vismaz nebūs jāmeklē." },
    ],
    kingFortress: [
      { who: "amurs", pose: "laugh", text: "Mūsu galvenā bāze! Te jums nav izredžu! HA!" },
      { who: "king", pose: "point", text: "Nokārtosim mūsu nelielo starpgadījumu." },
    ],
    // the king's base lost: night; then, on the black, the old rattler, and the crew comes to
    kingWake: [
      { who: "pablo", pose: "scared", dark: true, text: "Brūs… Brūs! Atjēdzies!" },
      { who: "bruss", pose: "blank", dark: true, text: "Kas tas bija? Kas notika?" },
      { who: "pablo", pose: "scared", text: "Mēs pamatīgi atrāvāmies, večuk. Mūs aptīrīja. Un ne jau vienkārši – šoreiz pa pilnu programmu." },
      { who: "bruss", pose: "sly", text: "Nu vismaz grabuli atstāja." },
    ],
    kingTakes: [
      { who: "lurs", pose: "coin", text: "Karalis saka: viss jūsu tagad ir viņa. Nauda. Dimanti. Kuģi." },
      { who: "pablo", pose: "angry", text: "Viņš nekad neko nesaka!" },
      { who: "lurs", pose: "sly", text: "Tas, ka viņš klusē, tieši to arī nozīmē." },
      { who: "bruss", pose: "grumpy", text: "Vismaz grabuli atstāja." },
      { who: "pablo", pose: "calm", text: "Labāk būtu visu savākuši. Kauns ar tādu lidot." },
    ],
    // a black ship without a flag, in fast, firing
    diamondRaid: [
      { who: "pablo", pose: "scared", text: "Brūs! Melns kuģis! Bez karoga! Šauj uz mums!" },
      { who: "bruss", pose: "angry", text: "Vairogi! Kur ir vairogi?!" },
    ],
    diamondsGone: [
      { who: "pablo", pose: "scared", text: "Nooo, nu nopietni?! Atkal aplaupīja?" },
      { who: "bruss", pose: "grumpy", text: "Kuģis bez karoga. Kā viņi zināja, kad uzbrukt?" },
      { who: "pablo", pose: "angry", text: "Te kaut kas nav tīrs. Neko citu kā dimantus viņiem nevajadzēja." },
    ],
    // the next shop after the diamonds were stolen: the merchant asks
    diamondsAsked: [
      { who: "merchant", pose: "meh", text: "Ksss… Nu? Kur dimanti?" },
      { who: "bruss", pose: "grumpy", text: "Nozagti. Melns kuģis, bez karoga." },
      { who: "merchant", pose: "meh", text: "Kāda nelaime. Nav dimantu, nav darījuma." },
      { who: "pablo", pose: "angry", text: "Nav dimantu, nav darījuma… 100 punkti, viņš te ir iesaistīts!" },
    ],
    newSignal: [
      { who: "pablo", pose: "happy", text: "Uztvērējs kaut ko atrada! Vēl viens signāls!" },
      { who: "bruss", pose: "sly", text: "Vienalga." },
    ],
    portalMeet: [
      { who: "merchant", pose: "shock", text: "Jūs? Kāda sagadīšanās." },
      { who: "pablo", pose: "angry", text: "TU! Tas melnais kuģis bija TAVS!" },
      { who: "merchant", pose: "sly", text: "Ou, te būs kāds pārpratums! Tikko aizņēmos." },
      { who: "merchant", pose: "offer", text: "Vajag aktivizēt tos trīs dimantus. Vienam man netikt galā." },
      { who: "merchant", pose: "excited", text: "Palīdziet, un samaksāšu divkārši. Godavārds." },
      { who: "bruss", pose: "grumpy", text: "Ha-haaa, godavārds. Dzirdēji Pablo?" },
      { who: "pablo", pose: "greedy", text: "Divkārši! Brūs, DIVKĀRŠI!" },
    ],
    // all three diamonds lit: the portal's heart opens
    diamondsLit: [
      { who: "merchant", pose: "excited", text: "Visi trīs aktivizēti! Kaut kas atveras!" },
      { who: "pablo", pose: "scared", text: "Tā jābūt?" },
    ],
    // the anomaly at its heart beaten: a black ship comes out, and the merchant is at its wheel
    merchantGrab: [
      { who: "pablo", pose: "happy", text: "Kuģis! No portāla izlidoja kuģis!" },
      { who: "merchant", pose: "grab", text: "Mans kuģis. Beidzot, cik es ilgi viņu meklēju. Es tagad valdīšu pār melnumu!" },
      { who: "bruss", pose: "blank", text: "…Ok, a samaksa?" },
      { who: "merchant", pose: "error", text: "Ha-haaa, kāda samaksa. Ardievu!" },
      { who: "bruss", pose: "grumpy", text: "Njā, kāpēc es neesmu pārsteigts?" },
      { who: "merchant", pose: "fight", text: "Nāciet šurp, nožēlojamie putekļi!" },
    ],
    merchantFlee: [
      { who: "merchant", pose: "flee", text: "Nē… Mans kuģis! Mani plāni!" },
      { who: "pablo", pose: "greedy", text: "Kas tagad tirgos bumbas?" },
      { who: "bruss", pose: "sly", text: "Man ir aizdomas, ka tā siltā vietiņa ilgi nebūs tukša." },
    ],
    // the last road before the boss: Kais and the stranger, running from the monster
    kaiFlee: [
      { who: "kaija", pose: "panic", text: "Stooop! Grieziet atpakaļ! Tur priekšā…" },
      { who: "stranger", pose: "scared", text: "Tas iznīcināja visu pirātu floti." },
      { who: "kaija", pose: "plead", text: "Aizmirsīsim visas mūsu nesaskaņas. Tagad ir svarīgākas lietas." },
      { who: "pablo", pose: "angry", text: "Aizmirst? Es atceros katru monētu!" },
      { who: "bruss", pose: "sly", text: "Atkal gribi mūs piemānīt?" },
      { who: "kaija", pose: "panic", text: "Nē! Jūs esat traki!" },
      { who: "bruss", pose: "blank", text: "Briesmonis, kas ēd pirātus. Lidojam paskatīties." },
    ],
    monsterSeen: [
      { who: "pablo", pose: "scared", text: "Nekā sev! Kais nemeloja!" },
      { who: "bruss", pose: "sly", text: "Rij pirātu bāzi. Man viņš patīk." },
    ],
    beaUnmask: [
      { who: "king", pose: "clasp", text: "…" },
      { who: "bea", pose: "calm", text: "Paldies." },
      { who: "pablo", pose: "scared", text: "Viņš RUNĀ! Viņš ir… VIŅA!" },
      { who: "bea", pose: "offer", text: "Ar masku es izskatos draudošāk." },
      { who: "bea", pose: "calm", text: "Te mēs kara cirvi aprokam. Paldies, ka izglābāt." },
      { who: "bea", pose: "point", text: "Pirāti! Atdodiet viņiem visu, ko atņēmām. Visu." },
      { who: "lurs", pose: "coin", text: "Es jau domāju, ka tās ir beigas. No kurienes tas briesmonis uzradās?" },
      { who: "bea", pose: "calm", text: "Izlīda no tā melnā cauruma. Tālāk vairs nekā nav — tur viss ir melns!" },
      { who: "bea", pose: "offer", text: "Agrāk tur bija apdzīvotas teritorijas, bet tagad nekā. Mans kuģis tagad ir jūsu." },
      { who: "pablo", pose: "greedy", text: "Galeons! Ar lielgabaliem! BRŪS!" },
      { who: "bruss", pose: "sly", text: "Mēs atkal esam pirāti?" },
    ],
    homeFade1: [
      { who: "pablo", pose: "calm", text: "Brūs… tu atceries, no kurienes mēs te nokļuvām?" },
      { who: "bruss", pose: "blank", text: "…Es … es neatceros." },
    ],
    crewGathers: [
      { who: "bea", pose: "offer", text: "Tālāk mana flote neies. Bet uz mani varat paļauties." },
      { who: "kaija", pose: "scheme", text: "Jūs viņu iznīcinājāt? Kā?" },
      { who: "merchant", pose: "offer", text: "Šamējie nav ar plikām rokām ņemami." },
      { who: "bruss", pose: "grumpy", text: "Jūsu abu draudzība mani, maigi izsakoties, nedaudz biedē." },
    ],
    homeFade2: [
      { who: "pablo", pose: "calm", text: "Brūs, mums mājās bija akvārijs ar pili… bija?" },
      { who: "bruss", pose: "blank", text: "Varbūt… vai arī nē…" },
    ],
    unmask: [
      { who: "unknown", pose: "calm", text: "Tad beidzot tā stunda ir situsi un maskas var krist." },
      { who: "unknown", pose: "unmask", text: "Da-daaaaa." },
      { who: "pablo", pose: "scared", text: "Brūs? Tev ir dvīņubrālis?" },
      { who: "oldBruss", pose: "calm", text: "Esmu Brūss. Tikai esmu no šīs dimensijas. Kad atnāca melnais caurums, viss te mainījās." },
      { who: "oldBruss", pose: "nervous", text: "Jau šķita, ka gals klāt. Artefakts uz pāris minūtēm atvēra tavu pasauli." },
      { who: "oldBruss", pose: "nervous", text: "Sapratu: ja man blakus būs vēl viens tāds kā es, es varēšu izglābt šo pasauli." },
      { who: "oldBruss", pose: "nervous", text: "Zivs paķērās līdzi nejauši." },
      { who: "pablo", pose: "angry", text: "Oooo, nu paldies tev! Skaties, lai man nejauši nesanāk iezvinģelēt pa tavu pretīgo ģīmi." },
      { who: "bruss", pose: "grumpy", text: "Un visi tie slazdi?" },
      { who: "oldBruss", pose: "offer", text: "Treniņš. Man vajadzēja tevi stipru." },
      { who: "bruss", pose: "blank", text: "Un mājas? Kāpēc mēs tās vairs neatceramies?" },
      { who: "oldBruss", pose: "nervous", text: "Piedodiet. Jo ilgāk kāds ir citā dimensijā, jo ātrāk vecā dimensija pazūd no prāta." },
      { who: "oldBruss", pose: "nervous", text: "Bet man liekas, ka visi, kas bija jūsu pasaulē, ir arī šeit!" },
      { who: "bruss", pose: "grumpy", text: "…Viss te man šķiet pazīstams… Labi, tiksim galā ar to briesmoni." },
    ],
    ending: [
      { who: "bartender", pose: "cheers", text: "Pienu? Siltu? Uz mājas rēķina." },
      { who: "pablo", pose: "calm", text: "Brūs… es vispār vairs neko neatceros, kopš te ieradāmies." },
      { who: "bruss", pose: "blank", text: "Njā. Liekas, ka esam mājās." },
      { who: "oldBruss", pose: "offer", text: "Tagad te ir divi Brūsi. Vienam būs jāmaina vārds." },
      { who: "bruss", pose: "sly", text: "Tev." },
    ],
    // caught at the end of the chase
    kaijaCaught: [
      { who: "kaija", pose: "cry", text: "Padodos! Monētas jau iztērēju: par tām nopirku dārgumu karti." },
      { who: "kaija", pose: "plead", text: "Ņem, tā ved pie dārgumiem, kādus jūs vēl nebūsiet redzējuši!" },
      { who: "bruss", pose: "grumpy", text: "Kāpēc lai es tev ticu?" },
      { who: "kaija", pose: "sad", text: "Man vairs nav, ko zaudēt. Piedod." },
      { who: "pablo", pose: "calm", text: "Ņemam! Bet es no viņa nenolaidīšu ne aci!" },
    ],
    // the wreck's last stone breaks
    wreck: [
      { who: "pablo", pose: "happy", text: "Kas tas par sasodīti labu kuģi?!" },
      { who: "bruss", pose: "surprised", text: "Kāda starpība, ar ko lidot?" },
    ],

    // ---- the pirates (Kapteinis Bzz): each scene once ----
    pirateAttack: [
      { who: "bzz", pose: "sly", text: "Bzz… pilns kuģis ar zeltu un neviena sarga!" },
      { who: "bruss", pose: "grumpy", text: "Pirāts Muša? Esmu redzējis visu." },
    ],
    pirateWave: [
      { who: "bzz", pose: "angry", text: "Vēl kuģus! VĒL! Bzzzz!" },
    ],
    pirateFled: [
      { who: "bzz", pose: "panic", text: "Atkāpties! Visi uz bāzi!" },
      { who: "bruss", pose: "sly", text: "Bēdz, bēdz. Mēs zinām, kur tu dzīvo." },
    ],
    pirateRobbed: [
      { who: "bzz", pose: "sly", text: "Paldies par ziedojumu! Bzz-ha-ha!" },
      { who: "pablo", pose: "cry", text: "Tās bija MŪSU monētas!" },
      { who: "bruss", pose: "angry", text: "Viņa bāze nav tālu." },
    ],
    pirateBase: [
      { who: "bzz", pose: "cry", text: "Jūs atradāt manu bāzi?! Tas nav godīgi!" },
      { who: "bruss", pose: "grumpy", text: "Tu esi pārliecināts, ka pareizi lieto vārdu „godīgi“?" },
    ],
    // back at the base after losing to it: they laugh (one of three, every time)
    pirateTaunt1: [{ who: "bzz", pose: "sly", text: "Bzz-ha! Atkal jūs? Nu, veiksmi! Jums viņu vajadzēs." }],
    pirateTaunt2: [{ who: "bzz", pose: "angry", text: "Bzzz… Kad jums būs gana?!" }],
    pirateTaunt3: [{ who: "bzz", pose: "sly", text: "Atnācāt atdot vēl monētas? Cik laipni! Bzz!" }],
    pirateBaseFell: [
      { who: "bzz", pose: "panic", text: "Mana bāze! Karalis būs neapmierināts!" },
      { who: "pablo", pose: "calm", text: "Kāds karalis?" },
    ],
    // ---- Kapteinis Lūrs (sector 2): each scene once ----
    lursAttack: [
      { who: "lurs", pose: "sly", text: "Kādi jauki ciemiņi! Es tikai paskaitīšu jūsu monētas. Un paturēšu." },
      { who: "bruss", pose: "grumpy", text: "Ķirzaka. Kas te notiek?" },
    ],
    lursWave: [
      { who: "lurs", pose: "angry", text: "Vairāk kuģu! Labprātīgi viņi nepadosies!" },
    ],
    lursFled: [
      { who: "lurs", pose: "shock", text: "Atkāpjamies! Tas bija taktisks plāns!" },
      { who: "bruss", pose: "sly", text: "…Taktisks plāns? Tiešām?" },
    ],
    lursRobbed: [
      { who: "lurs", pose: "coin", text: "Jūsu monētas pie manis jūtas daudz labāk." },
      { who: "bruss", pose: "angry", text: "Ja būsiet kaut kapeiku iztērējuši, runāsiet ar Pablo!!!" },
    ],
    // the captain himself waits in ambush (his crews' raid came first)
    lursAmbush: [
      { who: "lurs", pose: "sly", text: "Šoreiz es jūs sagaidīju pats. Mani zēni bija pārāk jauki." },
      { who: "pablo", pose: "scared", text: "Tu arī izskaties samērā… jauks!" },
    ],
    lursTaunt1: [{ who: "lurs", pose: "sly", text: "Ak, atkal mani mīļie klienti! Veiksmi! Ha-ha!" }],
    lursTaunt2: [{ who: "lurs", pose: "coin", text: "Jūs atkal? Es jūs jau ierakstīju grāmatā kā ienākumus." }],
    lursTaunt3: [{ who: "lurs", pose: "sly", text: "Cik jauki, ka atgriezāties. Man jau sāka beigties nauda!" }],
    lursBase: [
      { who: "lurs", pose: "shock", text: "Kā jūs atradāt manu slēptuvi?! Es to nomaskēju par asteroīdu!" },
      { who: "pablo", pose: "calm", text: "Tam asteroīdam ir karogs." },
    ],
    lursBaseFell: [
      { who: "lurs", pose: "angry", text: "Mani dārgumi! Karalis par to uzzinās…" },
      { who: "bruss", pose: "blank", text: "Nē… ne jau karalis. Ha-haaa." },
    ],
    // ---- the little police station at the end of sector 5 ----
    precinctAsk: [
      { who: "parrot", pose: "talk", text: "Pirāti paši atnāca uz iecirkni. Atnesiet desmit tūkstošus, un lieta slēgta." },
      { who: "pablo", pose: "scared", text: "Mēs? Nē. Mēs tikai garām." },
      { who: "bruss", pose: "blank", text: "…" },
    ],
    // the fine at the exit still unpaid: that first
    precinctFineFirst: [
      { who: "parrot", pose: "fine", text: "Vispirms sods pie sektora izejas. Desmit tūkstoši." },
      { who: "parrot", pose: "talk", text: "Par noliktavu parunāsim pēc tam. Tā ir cita lieta." },
      { who: "pablo", pose: "scared", text: "Divas lietas?! Mēs esam īsti noziedznieki…" },
    ],
    precinctOffer: [
      { who: "parrot", pose: "fine", text: "Noliktava. Desmit tūkstoši. Jūsu ķepu nospiedumi ir visur." },
      { who: "parrot", pose: "talk", text: "Sods pie izejas bija par citu lietu. Šis ir par noliktavu." },
      { who: "parrot", pose: "talk", text: "Samaksājiet, un lieta slēgta." },
    ],
    precinctPraise: [
      { who: "parrot", pose: "badge", text: "Šajos tumšajos laikos godīgs ceļotājs ir retums." },
      { who: "pablo", pose: "angry", text: "Desmit tūkstoši par godīgumu?!" },
      { who: "bruss", pose: "sly", text: "Uznāca miegs." },
    ],
    precinctHonest: [
      { who: "parrot", pose: "badge", text: "Viss kārtībā, kapteini. Lidojiet uzmanīgi." },
    ],
    // ---- Rex and his gladiator (after the title) ----
    arenaGladWelcome: [
      { who: "rex", pose: "welcome", text: "Gavilējiet!!! Gladiators ir arēnā!!!" },
      { who: "bruss", pose: "sly", text: "Es tikai garām skrienot." },
    ],
    rexGladOffer: [
      { who: "rex", pose: "offer", text: "Kabata tukša, gladiator? Gadās arī labākajiem." },
      { who: "rex", pose: "sly", text: "Tev vēl ir tas lavas kuģis…" },
    ],
    rexGladBye: [
      { who: "rex", pose: "welcome", text: "…" },
      { who: "rex", pose: "welcome", text: "Ej, gladiator. Arēnas durvis tev vienmēr vaļā." },
      { who: "bruss", pose: "blank", text: "…" },
    ],
    rexGladBetWon: [
      { who: "rex", pose: "angry", text: "Atkal. Tas jau kļūst par ieradumu." },
      { who: "pablo", pose: "greedy", text: "Ieradums ar desmit tūkstošiem!" },
    ],
    rexGladBetLost: [
      { who: "rex", pose: "sly", text: "Uguns Šķēps paliek pie manis. Ar cieņu, gladiator." },
      { who: "bruss", pose: "blank", text: "…" },
    ],
    // ---- Kapteinis Lūrs again (sector 4): he attacks on the road, then flees to his base ----
    lursAgainAttack: [
      { who: "lurs", pose: "sly", text: "Atkal jūs! Šoreiz es atnācu ar grāmatvedi." },
      { who: "pablo", pose: "scared", text: "Grāmatvedis ir ar lielgabalu!" },
    ],
    lursAgainWave: [{ who: "lurs", pose: "angry", text: "Vēl kuģus! Rēķins vēl nav samaksāts!" }],
    lursAgainFled: [
      { who: "lurs", pose: "shock", text: "Slēpjamies! Uz bāzi!" },
      { who: "bruss", pose: "sly", text: "Nekur Tu vairs neaizmuksi." },
    ],
    lursAgainRobbed: [
      { who: "lurs", pose: "coin", text: "Ierakstīšu jūsu vārdus sarkanā krāsā." },
    ],
    lursAgainBase: [
      { who: "lurs", pose: "shock", text: "Jūs atradāt arī šo slēptuvi?!" },
      { who: "pablo", pose: "calm", text: "Karogs. Atkal." },
    ],
    lursAgainBaseFell: [
      { who: "lurs", pose: "angry", text: "Otrā kolekcija! Karalis mani pakārs!" },
      { who: "bruss", pose: "blank", text: "Pie karoga." },
    ],
    // ---- Kapteinis Āmurs (sector 3): each scene once ----
    amursTaunt1: [{ who: "amurs", pose: "laugh", text: "HA! Atkal lidojošie dārgumi! Veiksmi, sīkie!" }],
    amursTaunt2: [{ who: "amurs", pose: "grin", text: "Jūs NEKAD nemācāties? Ha-HA! Uz priekšu!" }],
    amursTaunt3: [{ who: "amurs", pose: "laugh", text: "Vēlreiz? Labi, vēlreiz! Man paliek garlaicīgi. HA-haa!" }],
    amursAttack: [
      { who: "amurs", pose: "laugh", text: "HA! Kaķis un zivs! Pusdienas pašas atlidoja!" },
      { who: "bruss", pose: "grumpy", text: "Prieks, ka vismaz pašam ir smieklīgi." },
    ],
    amursWave: [
      { who: "amurs", pose: "angry", text: "Sitiet viņus! Ar āmuru!" },
    ],
    amursFled: [
      { who: "amurs", pose: "shock", text: "Mana flote… Visi uz bāzi!" },
      { who: "bruss", pose: "sly", text: "Uz kurieni?" },
    ],
    amursRobbed: [
      { who: "amurs", pose: "laugh", text: "HA-HA! Paldies par pusdienām! Tas ir, par monētām!" },
      { who: "bruss", pose: "angry", text: "Mana nervu sistēma ir bojāta. Kur ir viņu bāze?" },
    ],
    amursBase: [
      { who: "amurs", pose: "angry", text: "Pēdējais, kas te ienāca, tagad kalpo par enkuru!" },
      { who: "bruss", pose: "grumpy", text: "Mēs ilgi neuzkavēsimies." },
    ],
    amursBaseFell: [
      { who: "amurs", pose: "shock", text: "Karalis mani pārvērtīs par zupu!" },
      { who: "pablo", pose: "calm", text: "Haizivju zupa? Hmmm." },
    ],
    // ---- the merchant's radio call (sector 2, after the captain's ambush): the black diamonds ----
    // whoever found the rusty key in the dear map's chest: anger first, then he offers to buy it
    merchantCall: [
      { who: "merchant", pose: "offer", text: "Ksss… te tirgotājs! Dzirdat?" },
      { who: "pablo", pose: "angry", text: "TU! Divi tūkstoši par karti, un lādē sarūsējusi atslēga!" },
      { who: "merchant", pose: "meh", text: "Kartes es pērku aizzīmogotas! Lai izlīgtu, atslēgu nopirkšu. Divi tūkstoši!" },
    ],
    // they say yes, and he takes a closer look at the key
    merchantLook: [
      { who: "merchant", pose: "sly", text: "Parādiet tuvāk… Hmm. Nē. Trīs simti." },
      { who: "pablo", pose: "angry", text: "Tu tikko teici divi tūkstoši!" },
      { who: "merchant", pose: "offer", text: "Tas bija, pirms es to apskatīju." },
    ],
    merchantSold: [
      { who: "merchant", pose: "excited", text: "Lielisks darījums! Tas ir… godīgs. Jā." },
    ],
    merchantKept: [
      { who: "merchant", pose: "meh", text: "Paturiet. Vecas atslēgas reizēm kaut ko atslēdz." },
    ],
    // whoever never had the key: he just calls
    merchantHello: [
      { who: "merchant", pose: "offer", text: "Ksss… te tirgotājs! Dzirdat?" },
      { who: "bruss", pose: "blank", text: "Ja tā ir reklāma, es izslēdzu." },
    ],
    // the job, for everyone
    merchantJob: [
      { who: "merchant", pose: "offer", text: "Man vajag trīs melnos dimantus. Samaksāšu ļoti, ļoti labi." },
    ],
    // whoever bought his dear map: Brūss is not having it, the merchant swears it pays this time
    merchantDoubt: [
      { who: "bruss", pose: "grumpy", text: "Viņa pēdējā prece bija ļoti dārga papīra lapa." },
      { who: "merchant", pose: "shock", text: "Nepaveicās! Šoreiz, godavārds, būs ienesīgi!" },
    ],
    merchantJobWhere: [
      { who: "pablo", pose: "greedy", text: "Kur tie dimanti?" },
      { who: "merchant", pose: "meh", text: "Nezinu. Bet trešajā sektorā, bārā \"Violetā Varde\", sēž aplaupīts tirgonis. Savāds tips. Viņš kaut ko zina." },
      { who: "bruss", pose: "sly", text: "Bārs. Beidzot saprātīgs uzdevums. Un sarkanu kuģi neesi redzējis?" },
      { who: "merchant", pose: "meh", text: "Ja viņš neko nepērk, man viņš neinteresē." },
    ],
    // ---- the black diamonds: the bar "Violetā Varde", the stranger, the anomalies ----
    // sector 5: the pirates' jail beside a freed place, and Kais in it
    kaiJail: [
      { who: "pablo", pose: "scared", text: "Oooo… kas tad te?" },
      { who: "kaija", pose: "plead", text: "Mīļie! Pirāti mani ieslodzīja! Izlaidiet mani, lūdzu, lūdzu!" },
      { who: "bruss", pose: "sly", text: "HA! Kais lūdz palīdzību. Šo es ierakstīšu kuģa žurnālā." },
      { who: "kaija", pose: "idea", text: "Man ir karte! Uz kristālu alu! Es jums to atdošu!" },
      { who: "bruss", pose: "sly", text: "Ha-ha-ha! Tava karte. Kā tava lāde? Kā tavs \"drošais\" ceļš? No tevis mēs vēl neko neesam dabūjuši." },
      { who: "pablo", pose: "calm", text: "Brūs… mums tik un tā vairs nav ko zaudēt." },
      { who: "bruss", pose: "grumpy", text: "Taisnība. Labi, Kais. Bet ja tas atkal ir slazds, es smiešos pirmais." },
    ],
    kaiJailFree: [
      { who: "kaija", pose: "laugh", text: "Brīvs! Te, karte. Tā ved uz kristālu alu. Pati nopirku, godavārds!" },
      { who: "bruss", pose: "sly", text: "Ha-ha! \"Godavārds.\" No Kaia. Pablo, pieraksti. Un kāpēc pats neaizlidoji?" },
      { who: "kaija", pose: "scheme", text: "Man bija… citas darīšanas. Lidojiet, lidojiet!" },
    ],
    // where the map leads: no cave, a trap
    kaiCaveTrap: [
      { who: "kaija", pose: "laugh", text: "Ha-ha-haaa! Alas te nav! Es to pirku, bet atrast nevarēju. Tāpēc te ir slazds!" },
      { who: "pablo", pose: "angry", text: "KAIS! Mēs tevi izglābām!" },
      { who: "kaija", pose: "scheme", text: "Bizness ir bizness, mīļie!" },
    ],
    // robbed by Kais at the very start of the sector: the crew can only laugh
    kaiRobbedLaugh: [
      { who: "pablo", pose: "scared", text: "Viss… Viņš paņēma VISU." },
      { who: "bruss", pose: "sly", text: "Ha… ha-ha-ha! Tik dziļās ziepēs mēs vēl nekad neesam bijuši." },
      { who: "pablo", pose: "calm", text: "Brūs, kāpēc tu smejies?" },
      { who: "bruss", pose: "sly", text: "Jo tālāk būs vēl lielākas. HA!" },
    ],
    // after the trap: the map rumbles, and the cave is there after all
    caveOpens: [
      { who: "pablo", pose: "scared", text: "Brūs… kaut kas te nav kā vajag!" },
      { who: "bruss", pose: "surprised", text: "Zeme atvērās. Tur lejā ir ala." },
      { who: "kaija", pose: "panic", text: "KO?! Tur tiešām ir ala?! Es to meklēju mēnešiem! Netaisnīgi!" },
      { who: "pablo", pose: "happy", text: "Paldies par karti, Kais!" },
    ],
    // the first time down in the crystal cave
    caveFirst: [
      { who: "bruss", pose: "blank", text: "Tumšs. Kaut kas te dzīvo." },
      { who: "pablo", pose: "greedy", text: "Izskatās, ka briesmoņi sargā raktuvju kristālus!" },
    ],
    // Āmurs calls when we are broke (the old chests dug out, the arena lost, the police still waiting): a job
    sharkCall: [
      { who: "rex", pose: "laugh", text: "HA-HA-HAAA! Es esmu arēnas saimnieks, un es domāju, ka man ir problēmas ar azartspēlēm. Bet jums, draugi, ir vēl lielākas! HA!" },
      { who: "rex", pose: "sly", text: "Dzirdēju, ka policijai jāsamaksā desmit tūkstoši. Kur jūs tādu naudu dabūsiet?" },
      { who: "rex", pose: "offer", text: "Man jums ir darbiņš. Jāuzlauž vienas noliktavas aizsargsistēma. Samaksāšu desmit tūkstošus." },
      { who: "pablo", pose: "scared", text: "Brūs… tas ir pirātu darbs." },
      { who: "bruss", pose: "grumpy", text: "Desmit tūkstoši ir desmit tūkstoši." },
    ],
    // the second time (we said no, got some coins, lost them again)
    sharkCallAgain: [
      { who: "rex", pose: "laugh", text: "HA! Atkal tukšas kabatas? Arēna jūs mīl, draugi!" },
      { who: "rex", pose: "sly", text: "Noliktava vēl gaida. Desmit tūkstoši. Pēdējo reizi piedāvāju!" },
    ],
    sharkYes: [
      { who: "rex", pose: "laugh", text: "HA! Zināju! Noliktava ir atzīmēta jūsu kartē." },
      { who: "rex", pose: "sly", text: "Trīs aizsardzības. Pēdējā ir trauksme: tur jāpaspēj. Nesabojājiet!" },
    ],
    // the job taken: we are pirates now (if we were not yet)
    sharkPirate: [
      { who: "pablo", pose: "scared", text: "Tagad mēs esam pirāti…" },
      { who: "bruss", pose: "sly", text: "Pirāti ar parādu policijai. Skan pareizi." },
    ],
    sharkNo: [
      { who: "rex", pose: "sly", text: "Kā gribat. Bet nauda pati neatnāks. HA!" },
    ],
    sharkNoAgain: [
      { who: "rex", pose: "angry", text: "Tad meklējiet paši! Rex vairs nezvanīs!" },
    ],
    // the warehouse's alarm beaten: Āmurs pays
    heistDone: [
      { who: "rex", pose: "laugh", text: "HA! Tīrs darbs! Te jūsu desmit tūkstoši." },
      { who: "pablo", pose: "happy", text: "Tagad varam samaksāt policijai!" },
      { who: "bruss", pose: "sly", text: "Ar pirātu naudu. Ironiski." },
    ],
    // all three beaten three times: the arena's owner comes out
    rexChallenge: [
      { who: "rex", pose: "welcome", text: "Trīs cīnītāji, katrs uzvarēts trīs reizes. Iespaidīgi, kaķi!" },
      { who: "rex", pose: "sly", text: "Es esmu Rex, šīs arēnas saimnieks. Uzvari mani, un tu būsi gladiators." },
      { who: "rex", pose: "laugh", text: "Līdz šim vēl neviens nav uzvarējis. HA-HA-HA!" },
      { who: "bruss", pose: "sly", text: "Viss kādreiz notiek pirmo reizi." },
    ],
    // Rex beaten: he keeps his word
    rexBeaten: [
      { who: "rex", pose: "angry", text: "NEIESPĒJAMI! Manā arēnā! Mani!" },
      { who: "rex", pose: "offer", text: "…Labi. Tu piesaistīji manu uzmanību, kaķi. Tagad tu esi gladiators. Un mans kuģis Maximus ir tavs." },
      { who: "pablo", pose: "happy", text: "Gladiatori! Brūs, mēs esam gladiatori!" },
      { who: "bruss", pose: "sly", text: "Skan labi. Īpaši ar jaunu kuģi." },
    ],
    // the warehouse's money lost in the arena as well: Rex throws us out, and shows his way round the police
    rexThrowsOut: [
      { who: "rex", pose: "angry", text: "Atkal tukšs?! Arī noliktavas nauda?! Tu esi parādos līdz ausīm, kaķi!" },
      { who: "rex", pose: "angry", text: "Ārā no manas arēnas! Kamēr neesi ticis cauri sestajam sektoram, šeit nerādies!" },
      { who: "pablo", pose: "scared", text: "Un policija? Mums nav desmit tūkstošu…" },
      { who: "rex", pose: "sly", text: "Policija… Labi. Man ir savs slepenais apvedceļš. Garām policijai, taisni līdz sektora bosam." },
      { who: "rex", pose: "offer", text: "Ej pa to un pazūdi. Un kādu laiku te nerādies." },
      { who: "bruss", pose: "sly", text: "Skaidrs. Mūkam." },
    ],
    // a gladiator without coins, the police still waiting: no ban, just the way round
    rexGladBypass: [
      { who: "rex", pose: "sly", text: "Gladiators bez naudas un ar policiju uz astes. Kauns manai arēnai." },
      { who: "rex", pose: "offer", text: "Labi. Man ir slepens apvedceļš. Garām policijai, taisni līdz sektora bosam." },
      { who: "bruss", pose: "sly", text: "Tu esi labāks, nekā izskaties, Rex." },
      { who: "rex", pose: "angry", text: "Pazūdi, pirms pārdomāju!" },
    ],
    // the way out given before, said again
    rexBypassReminder: [{ who: "rex", pose: "sly", text: "Naudas nav, policija gaida. Mans apvedceļš ir kartē, tas mirgo. Lido garām policijai!" }],
    rexHeistReminder: [{ who: "rex", pose: "sly", text: "Noliktava vēl gaida kartē. Tur ir tieši desmit tūkstoši. Ej un paņem!" }],
    // every gladiator beaten three times: the arena's champion
    arenaChampion: [
      { who: "rex", pose: "welcome", text: "Visi gladiatori. Katrs trīs reizes. Pūlis ir traks!" },
      { who: "rex", pose: "offer", text: "Tu esi arēnas čempions, kaķi. Pirmais manā mūžā." },
      { who: "pablo", pose: "happy", text: "Čempioni! Brūs, mēs esam arēnas čempioni!" },
      { who: "bruss", pose: "sly", text: "Beidzot kaut kas, ko nevar nozagt." },
    ],
    // tapping the closed arena
    rexBanned: [{ who: "rex", pose: "angry", text: "Es teicu: kamēr neesi ticis cauri sestajam sektoram, šeit nerādies!" }],
    // on the bypass's first step: his last bet
    rexLastChance: [
      { who: "rex", pose: "sly", text: "Eu, pirāt! Pagaidi." },
      { who: "rex", pose: "offer", text: "Gribi pēdējo iespēju nopelnīt desmit tūkstošus? Trīs raundi ar mani." },
      { who: "rex", pose: "laugh", text: "Uzvarēsi – nauda tava. Zaudēsi – tavs Lavas kuģis paliek man. HA-HA!" },
    ],
    rexBetWon: [
      { who: "rex", pose: "angry", text: "Atkal?! Ņem savu naudu un pazūdi man no acīm!" },
      { who: "bruss", pose: "sly", text: "Ar prieku." },
    ],
    rexBetDraw: [{ who: "rex", pose: "sly", text: "Neizšķirts. Nekas tavs, nekas mans. Ej nu!" }],
    rexBetLost: [
      { who: "rex", pose: "laugh", text: "HA-HA-HA! Uguns Šķēps tagad ir mans. Tas būs kā aksesuārs manai arēnai." },
      { who: "pablo", pose: "scared", text: "Mūsu kuģis…" },
      { who: "bruss", pose: "grumpy", text: "Cerams, signalizācija ir pieslēgta." },
    ],
    // taking the Fire Spear back from beside his arena
    rexRaidStart: [
      { who: "bruss", pose: "sly", text: "Skaties. Mūsu kuģis ir tepat." },
      { who: "pablo", pose: "scared", text: "Brūs, ja Rex mūs pieķers…" },
    ],
    rexRaidWon: [
      { who: "rex", pose: "angry", text: "MANS KUĢIS! Pirāti! Zagļi! Es jūs atradīšu!" },
      { who: "bruss", pose: "sly", text: "Mūkam, Pablo!" },
      { who: "pablo", pose: "happy", text: "Mūkam, tas ir atkal mūsu!" },
    ],
    // a move after we stole the Fire Spear back: Rex on the radio
    rexRadio: [
      { who: "rex", pose: "angry", text: "Kaķi! Tā bija kļūda. No Rex vēl neviens nav uzdrošinājies zagt!" },
      { who: "rex", pose: "angry", text: "Es jūs atradīšu. Visā galaktikā!" },
      { who: "bruss", pose: "sly", text: "Pirāti, Rex. Mēs esam pirāti. Tas ir mūsu darbs." },
      { who: "pablo", pose: "happy", text: "Un tagad – mūkam!" },
    ],
    // into the arena: the first visit of a day, Rex greets us
    arenaWelcome: [
      { who: "rex", pose: "welcome", text: "Laipni lūgts arēnā! Te tu vari piepildīt savus sapņus vai arī visu pazaudēt, ha haaaa." },
      { who: "rex", pose: "sly", text: "Trīs cīnītāji, trīs likmes. Izvēlies, ar ko cīnīsies. Un neraudi, ja zaudēsi." },
    ],
    // the first time in the arena: the bartender offers the training
    trainAsk: [{ who: "bartender", pose: "polish", text: "Pirmo reizi arēnā? Uzspēlē ar mani bez naudas. Visu paskaidrošu." }],
    // two arena matches lost in a row: at the next one's start
    arenaStupid: [{ who: "bruss", pose: "sleep", text: "Stulba spēle…" }],
    // the training: the bar's robot explains the arena as it happens
    trainStart: [
      { who: "bartender", pose: "polish", text: "Sveiks treniņā. Te nav naudas, tikai kauns." },
      { who: "bartender", pose: "polish", text: "Šaujam pa kārtai. Pie tava vārda trīs bumbiņas: tie ir tavi garām šāvieni." },
      { who: "bartender", pose: "cheers", text: "Kamēr kaut ko uzspridzini, gājiens tavs. Šāvieni nebeidzas, kamēr netrāpi garām." },
      { who: "bartender", pose: "shake", text: "Un pulkstenis: gājienam 30 sekundes. Šauj!" },
    ],
    trainHit: [{ who: "bartender", pose: "cheers", text: "Redzi? Uzspridzināji, un gājiens joprojām tavs. Šauj vēl!" }],
    trainMiss: [{ who: "bartender", pose: "shake", text: "Garām! Viena bumbiņa nodzisa. Trīs garām, un gājiens pāriet man." }],
    trainSlot: [{ who: "bartender", pose: "cheers", text: "Četras vai vairāk vienā grupā! Pie tava pulksteņa gaida speciālā bumba. Pieskaries tai, un tā ir rokā." }],
    trainBot: [{ who: "bartender", pose: "polish", text: "Tagad šauju es. Skaties un mācies. Vai vismaz skaties." }],
    trainRound: [{ who: "bartender", pose: "polish", text: "Otrais raunds. Punkti skaitās kopā. Kuram beigās vairāk, tas uzvar." }],
    trainWon: [
      { who: "bartender", pose: "cheers", text: "Tu esi gatavs. Īstajās cīņās liek likmi: uzvari, un dabū to atpakaļ divkāršu." },
      { who: "pablo", pose: "greedy", text: "Divkāršu!" },
    ],
    trainLost: [
      { who: "bartender", pose: "polish", text: "Zaudēji robotam ar tauriņu. Labi, ka te nebija naudas." },
      { who: "bartender", pose: "shake", text: "Mēģini vēlreiz. Es nekur neeju." },
    ],
    arenaWelcomeBack: [{ who: "rex", pose: "welcome", text: "Atkal tu, kaķi! Pūlis tevi atceras. Izvēlies pretinieku!" }],
    // back at the arena in a ship it won't let in (robbed, a rattler again)
    rexJunkShip: [
      { who: "rex", pose: "sly", text: "Arēna tevi atceras, kaķi. Bet ar TĀDU grabuli te piedalīties ir nožēlojami." },
      { who: "rex", pose: "offer", text: "Negribu bojāt šovu!" },
      { who: "pablo", pose: "angry", text: "Grabulis?! Tas ir antīks!" },
    ],
    // ...and no heavy ship bought yet: he says where one stands
    rexJunkShipShop: [
      { who: "rex", pose: "sly", text: "Arēna tevi atceras, kaķi. Bet ar TĀDU grabuli te piedalīties ir nožēlojami." },
      { who: "rex", pose: "offer", text: "Negribu bojāt šovu! Iegriezies 4. sektora veikalā. Tur stāv Lauzējs. Īsts kuģis." },
      { who: "pablo", pose: "greedy", text: "Īsts kuģis maksā īstu naudu, Brūs." },
      { who: "bruss", pose: "blank", text: "…" },
    ],
    // the night after the king: the light girl, for a moment, and gone
    goddessCall: [
      { who: "goddess", pose: "warm", text: "Sekojiet gaismai." },
      { who: "pablo", pose: "scared", text: "…Kas tā bija?" },
      { who: "bruss", pose: "blank", text: "Kurai gaismai?" },
      { who: "pablo", pose: "calm", text: "Kaut kas pazīstams..." },
    ],
    goddessCallAgain: [
      { who: "goddess", pose: "warm", text: "Sekojiet gaismai." },
      { who: "pablo", pose: "scared", text: "…Atkal viņa." },
      { who: "bruss", pose: "blank", text: "Kurai gaismai?" },
    ],
    // the light girl: the first trap broken in one go
    goddessTrap1: [
      { who: "goddess", pose: "warm", text: "Tie tiešām esat jūs? Mjusa…" },
      { who: "pablo", pose: "scared", text: "…" },
      { who: "bruss", pose: "blank", text: "Kas?" },
    ],
    // after Pablo's aquarium of light
    goddessAqua: [
      { who: "goddess", pose: "warm", text: "Šis vecais akvārijs… šodien taču svētdiena…" },
      { who: "pablo", pose: "scared", text: "…Svētdiena?" },
      { who: "bruss", pose: "blank", text: "…" },
    ],
    // after Brūss's cape of light
    goddessCape: [
      { who: "goddess", pose: "sad", text: "Mana sirds lēnām dzisa… kopš atkal jūs satiku…" },
      { who: "bruss", pose: "surprised", text: "Atkal?" },
      { who: "pablo", pose: "calm", text: "…Kaut kas pazīstams." },
    ],
    // a trap broken, but not in one go: she whispers, once
    goddessHintFirst: [{ who: "goddess", pose: "calm", text: "Dažas slēdzenes atdod vairāk… ja tās uzlauž vienā elpas vilcienā. Priekšpostenī var mēģināt vēlreiz." }],
    goddessHint: [{ who: "goddess", pose: "calm", text: "Slazds uzlauzts… bet ne vienā elpas vilcienā. Priekšpostenī var mēģināt vēlreiz." }],
    // the light ship found
    goddessLightShip: [{ who: "goddess", pose: "warm", text: "Rūpīgāk apskatiet karti… ceļš atpakaļ var dot vairāk gaismas." }],
    // a light portal opened: one word more each time
    goddessPortal1: [{ who: "goddess", pose: "warm", text: "Rūpējieties viens par otru… un es arī…" }],
    goddessPortal2: [{ who: "goddess", pose: "warm", text: "Jūs esat mana gaisma…" }],
    goddessPortal3: [{ who: "goddess", pose: "sad", text: "Es raudu… katru vakaru…" }],
    goddessPortal4: [{ who: "goddess", pose: "calm", text: "Es rūpēšos par klusumu un jums…" }],
    goddessPortal5: [{ who: "goddess", pose: "warm", text: "Kad jūs satieku… laiks apstājas…" }],
    goddessPortal6: [{ who: "goddess", pose: "calm", text: "Lai kur jūs dotos… esmu blakus…" }],
    goddessPortal7: [{ who: "goddess", pose: "offer", text: "…Galvenais, nepadodieties…" }],
    goddessPortal8: [{ who: "goddess", pose: "warm", text: "Jūsu gaišais prāts… ir visa pasaule…" }],
    goddessPortal9: [{ who: "goddess", pose: "sad", text: "Ja nebūtu noticis tā… melnums pārņemtu manu sirdi…" }],
    // sector 7: beside the road, something glimmers
    whiteBeam: [
      { who: "pablo", pose: "scared", text: "Brūs… tur sānos kaut kas spīd." },
      { who: "bruss", pose: "sly", text: "Gaisma. Viņa teica sekot. Sekojam." },
    ],
    // at the end of the white road: the light girl, in riddles
    goddessMeet: [
      { who: "goddess", pose: "warm", text: "Tu lido ar grabuli un vēl ceri. Tas ir skaisti." },
      { who: "goddess", pose: "sad", text: "Gaisma nav kuģis. Kuģis ir tikai trauks." },
      { who: "goddess", pose: "offer", text: "Ņem. Neturi to par stipru." },
      { who: "pablo", pose: "scared", text: "Viņa runā mīklās. Man bail." },
    ],
    starsFound: [
      { who: "bruss", pose: "sly", text: "Andors. Labs vārds." },
      { who: "bruss", pose: "blank", text: "…Es viņu kaut kur esmu redzējis." },
      { who: "pablo", pose: "calm", text: "Kur?" },
      { who: "bruss", pose: "grumpy", text: "Neatceros. Lidojam." },
    ],
    // back in the arena after stealing the Fire Spear
    rexDream: [
      { who: "rex", pose: "angry", text: "Es sapņoju? Zagļi manā arēnā?!" },
      { who: "rex", pose: "sly", text: "Labi. Pūlis jūs mīl. Palieciet." },
      { who: "rex", pose: "angry", text: "Bet par manu kuģi būs jāmaksā. Piecpadsmit tūkstoši. Es neaizmirstu." },
      { who: "bruss", pose: "sly", text: "Piecpadsmit tūkstoši???" },
    ],
    // the Fire Spear paid for
    rexPaid: [
      { who: "rex", pose: "laugh", text: "Piecpadsmit tūkstoši! Nu, tā jau var runāt." },
      { who: "rex", pose: "welcome", text: "Kuģis tavs. Esam kvit, kaķi." },
      { who: "pablo", pose: "calm", text: "Mēs tiešām samaksājām parādu?" },
      { who: "bruss", pose: "grumpy", text: "Nestāsti to nevienam." },
    ],
    // a bar held by pirates, freed
    barFreed: [
      { who: "bartender", pose: "cheers", text: "Beidzot! Viņi dzēra, nemaksāja un dauzīja glāzes." },
      { who: "bartender", pose: "polish", text: "Paldies, ka atbrīvojāt. Šodien piens uz mana rēķina." },
      { who: "bruss", pose: "sly", text: "Piens? Kas par rasismu." },
    ],
    // (freed while the stranger waits inside: the bartender sends us in)
    barFreedStranger: [
      { who: "bartender", pose: "polish", text: "Ienāciet. Stūrī sēž viens savāds lavas tips. Viņš jūs gaida." },
    ],
    // a place on the road held by pirates, freed
    heldFreed: [
      { who: "pablo", pose: "happy", text: "Aizlaidās! Vieta brīva!" },
      { who: "bruss", pose: "sly", text: "Pirāti atstāj mantas, kad bēg. Skaties apkārt." },
    ],
    barHello: [
      { who: "bartender", pose: "cheers", text: "Laipni lūdzam! Pa kreisi degviela, pa labi viss pārējais." },
      { who: "bruss", pose: "sly", text: "Iesaiņo man divus." },
      { who: "pablo", pose: "calm", text: "Mēs meklējam tipu ar sarkanu kuģi!" },
      { who: "bartender", pose: "polish", text: "Te katrs otrais kādu meklē. Pienu?" },
    ],
    barMeet: [
      { who: "bartender", pose: "polish", text: "Tas savādais tips? Stūrī. Trešo dienu pie vienas glāzes." },
      { who: "stranger", pose: "scared", text: "Pirāti paņēma visu. Kuģi, kravu. Viss, ko zinu par dimantiem, ir manā kuģī." },
      { who: "pablo", pose: "calm", text: "Bet sargs solīja, ka pirātu te nav!" },
      { who: "stranger", pose: "angry", text: "Mans kuģis raida signālu. Tas jūs aizvedīs pie viņiem." },
      { who: "bartender", pose: "cheers", text: "Ņemiet viņu līdzi. Viņš biedē klientus." },
      { who: "bruss", pose: "blank", text: "Labi. Kāp iekšā." },
    ],
    barMeetFree: [
      { who: "stranger", pose: "scared", text: "Mans kuģis stāvēja pirātu slēptuvē…" },
      { who: "pablo", pose: "happy", text: "To mēs jau sagrāvām!" },
      { who: "stranger", pose: "happy", text: "Tad tas ir brīvs! Paldies. Ņemiet šo uztvērēju." },
    ],
    // the first post of the lair: so much for "no pirates in sector 3"
    lairFound: [
      { who: "stranger", pose: "angry", text: "Signāls ved šurp. Pieci sardzes posteņi, tad piestātne." },
      { who: "pablo", pose: "angry", text: "Drošības nodeva! Tas bullis mūs apkrāpa!" },
      { who: "bruss", pose: "sly", text: "Vai arī pats nezināja. Buļļi daudz nedomā." },
    ],
    strangerRide: [
      { who: "stranger", pose: "angry", text: "Tur, pie piestātnes, mans kuģis! Aiziet, nebremzējiet!" },
    ],
    shipBack: [
      { who: "stranger", pose: "happy", text: "Mans kuģis! Te, uztvērējs. Tas ķer melno anomāliju signālus. Kur tās, tur var būt dimanti." },
      { who: "bruss", pose: "sly", text: "Iekšā tumšs? Beidzot varēs pagulēt." },
      { who: "pablo", pose: "calm", text: "Un Nezināmo tu zini?" },
      { who: "stranger", pose: "calm", text: "Man rūp mans kuģis. Pārējie lai lido, kur grib." },
      { who: "bruss", pose: "grumpy", text: "Šeit nevienam neviens neinteresē." },
    ],
    // the first anomaly empties the ship's hold
    anomalyDrain: [
      { who: "pablo", pose: "scared", text: "Krātuve TUKŠA! Visas Varavīksnes, visas Novas!" },
      { who: "bruss", pose: "grumpy", text: "Anomālija tās izsūca." },
      { who: "pablo", pose: "angry", text: "Uz visiem laikiem?!" },
      { who: "bruss", pose: "sly", text: "Tikai šeit iekšā. Kad izlidosim, tās atgriezīsies." },
    ],
    diamond1: [
      { who: "pablo", pose: "happy", text: "Melnais dimants! Interesanti, interesanti!" },
      { who: "bruss", pose: "blank", text: "Viens ir. Vēl divi." },
    ],
    diamond2: [
      { who: "pablo", pose: "happy", text: "Otrais! Vēl viens!" },
      { who: "bruss", pose: "sly", text: "Tirgotāj, skaiti naudu." },
    ],
    diamond3: [
      { who: "pablo", pose: "happy", text: "Visi trīs! Zvanam tirgotājam!" },
      { who: "bruss", pose: "yawn", text: "Pēc pusdienām." },
    ],
    anomalyFind: [
      { who: "pablo", pose: "angry", text: "Nekāda dimanta! Tukša bedre!" },
    ],
    // a pirate base has fallen: the king comes to look at who did it, and leaves without a word
    pirateKing: [
      { who: "pablo", pose: "calm", text: "Ēē… labdien? Tā bija jūsu bāze? Mēs to tikai mazliet… sagrāvām." },
      { who: "king", pose: "crossed", text: "…" },
      { who: "bruss", pose: "sly", text: "Mums būs divi dubultā čīzburgera komplekti ar fantu." },
      { who: "pablo", pose: "scared", text: "Brūs, tu esi traks???" },
      { who: "king", pose: "point", text: "…" },
    ],
    // in the third sector he comes again: Brūss still waits for his order
    pirateKing3: [
      { who: "king", pose: "crossed", text: "…" },
      { who: "bruss", pose: "grumpy", text: "Atkal jūs? Kur mans pasūtījums?" },
      { who: "king", pose: "point", text: "…" },
      { who: "bruss", pose: "angry", text: "Es gaidu jau veselu sektoru! Un fantu bez ledus!" },
      { who: "pablo", pose: "scared", text: "Kas te notiek???" },
    ],
    // in the fourth: old friends by now
    pirateKing4: [
      { who: "pablo", pose: "calm", text: "Eee, sen neesam redzējušies?" },
      { who: "king", pose: "crossed", text: "…" },
      { who: "bruss", pose: "angry", text: "Kur ir mani čīzburgeri????" },
      { who: "king", pose: "point", text: "…" },
    ],
    // he comes again: still no word, he only watches, and Pablo cannot stand it
    pirateKingAgain: [
      { who: "pablo", pose: "scared", text: "Viņš atkal mūs vēro!" },
      { who: "king", pose: "crossed", text: "…" },
      { who: "pablo", pose: "scared", text: "Tā jau bija sabrukusi!" },
      { who: "king", pose: "point", text: "…" },
      { who: "pablo", pose: "angry", text: "Kāpēc viņš skatās uz MANI?! Es esmu tikai zivs!" },
      { who: "bruss", pose: "blank", text: "Viņš skaita, cik bāzes vēl palikušas." },
    ],
    // the secret road to a chest: Pablo reads the map
    secretStart: [
      { who: "pablo", pose: "greedy", text: "Karte rāda slepenu ceļu! Trīs planētas, galā lāde! DĀRGUMI!" },
      { who: "bruss", pose: "grumpy", text: "Vai arī vēl viens slazds." },
    ],
    secretNear: [
      { who: "pablo", pose: "happy", text: "Es jau redzu lādi!" },
      { who: "bruss", pose: "sly", text: "Tev ir problēmas." },
    ],
    // the safe: found in a chest, and later the day it saves the coins
    gotPocket: [
      { who: "pablo", pose: "happy", text: "Seifs! Ja mūs aplaupīs, tās monētas viņi nedabūs!" },
      { who: "bruss", pose: "sly", text: "Te tas noderēs." },
    ],
    // the other finds of the chests: Pablo says what they are
    gotSands: [
      { who: "pablo", pose: "happy", text: "Laika smiltis! Katrs jauns vilnis tagad piepilda laiku!" },
      { who: "bruss", pose: "sly", text: "Būs vairāk laika pagulēt." },
    ],
    gotKey: [
      { who: "pablo", pose: "scared", text: "Kas tas tāds?" },
      { who: "pablo", pose: "scared", text: "Johaidī, mēs esam piečakarēti!" },
    ],
    gotLightCore: [
      { who: "pablo", pose: "happy", text: "Gaismas kuģis kļūst spēcīgāks!" },
    ],
    // digging in the first chest: the pirates hear the gold
    chestGreed1: [
      { who: "pablo", pose: "scared", text: "Ššš! Pirāti sadzirdēja zelta šķindoņu! Jo vairāk raksim, jo vairāk viņu nāks." },
      { who: "bruss", pose: "sly", text: "Nu neko darīt." },
    ],
    chestGreedNear: [
      { who: "pablo", pose: "scared", text: "Brūs, vēl mazliet, un nāks VISA flote! Varbūt pietiek rakt?" },
    ],
    chestGreed2: [
      { who: "pablo", pose: "scared", text: "Viss, Brūs! Ārā gaida vesela flote! Vairāk rakt nav jēgas!" },
      { who: "pablo", pose: "angry", text: "Ja zaudēsim, viņi paņems VISU!" },
    ],
    pabloLight: [
      { who: "pablo", pose: "happy", text: "Brūs! Skaties! Mans akvārijs… tas ir no ŪDENS un GAISMAS!" },
      { who: "bruss", pose: "surprised", text: "Tu peldi gaisā. Burbulī." },
      { who: "pablo", pose: "calm", text: "Eleganti. Es jūtos… brīvs!" },
      { who: "bruss", pose: "sly", text: "Labi. Tikai nepārplīsti." },
    ],
    brussLight: [
      { who: "bruss", pose: "surprised", text: "Kas… tas ir uz manis?" },
      { who: "pablo", pose: "happy", text: "Brūs! Tu izskaties kā īsts gaismas bruņinieks!" },
      { who: "bruss", pose: "sly", text: "Vizieris rāda visu. Piemēram, ka tev ir izsalcis skatiens." },
      { who: "bruss", pose: "grumpy", text: "Labi. Paturēšu. Bet apmetnis nedaudz kaitina." },
    ],
    // sector 3: Nezināmais waits by its boss
    villain3Meet: [
      { who: "unknown", pose: "calm", text: "Trešais sektors. Tu vēl esi dzīvs, runci. Interesanti." },
      { who: "bruss", pose: "grumpy", text: "Tu mūs vēro jau trīs sektorus. Ko tu gribi?" },
      { who: "unknown", pose: "offer", text: "Lai tu kļūsti stiprāks. Pārējo uzzināsi vēlāk." },
    ],
    villain3Pirate: [
      { who: "unknown", pose: "offer", text: "Ha. Pirāts. Es atvedu šurp varoni, bet saņēmu zagli." },
      { who: "pablo", pose: "angry", text: "Mēs esam labie pirāti!" },
      { who: "unknown", pose: "calm", text: "Labie pirāti… Ha. Ha. Ha. Tas bija smieklīgi." },
      { who: "bruss", pose: "grumpy", text: "Tu esi smieklīgs." },
    ],
    pocketSaved: [
      { who: "pablo", pose: "happy", text: "Seifs izglāba daļu monētu!" },
      { who: "bruss", pose: "blank", text: "Graši." },
    ],
    // a colour's last core is gone: its waiting balls change colour
    // the mine keeper: the mines are free now, the crystal runs them
    keeperHello: [
      { who: "keeper", pose: "coffee", text: "Raktuves ir brīvas! Kristāls darbina trīs šahtas, tam pietiek desmit maiņām. Pēc katras maiņas šahta atpūšas." },
      { who: "pablo", pose: "greedy", text: "Monētas! Mēs būsim BAGĀTI!" },
      { who: "bruss", pose: "sly", text: "Atkal. Uz īsu brīdi. Sarkanu kuģi te neesi redzējis?" },
      { who: "keeper", pose: "coffee", text: "Jūs vai nu ejat rakt, vai tinaties prom. Man nav laika ar jums te pļāpāt." },
    ],
    // pirates closed round the mine (while the sector still has pirate bases)
    mineSieged: [
      { who: "keeper", pose: "stop", text: "Kapteini! Pirāti ielenca raktuves!" },
      { who: "bruss", pose: "grumpy", text: "Kamēr viņu bāzes nav iznīcinātas, viņi nāks atkal." },
    ],
    // they came back again: only their base going down will end it
    mineSiegedAgain: [
      { who: "keeper", pose: "stop", text: "Kapteini! Pirāti atkal pie raktuvēm!" },
      { who: "pablo", pose: "angry", text: "ATKAL?! Mēs tikko viņus padzinām!" },
      { who: "bruss", pose: "grumpy", text: "Jāiznīcina viņu bāze. Savādāk tas nebeigsies." },
    ],
    siegeFreed: [
      { who: "keeper", pose: "wink", text: "Paldies, kapteini! Šahtas atkal strādā." },
    ],
    // a pirate at the shaft: no way in
    keeperNoPirates: [
      { who: "keeper", pose: "stop", text: "Pirāti šeit nav gaidīti. Pazūdat!" },
    ],
    keeperEmpty: [
      { who: "keeper", pose: "stop", text: "Kristāls izsīcis. Jaunu var dabūt tikai kristālu alā, piektajā sektorā. Pie briesmoņa." },
    ],
    keeperRefill: [
      { who: "keeper", pose: "wink", text: "Jauns kristāls! Jūtat viņa spēku?" },
    ],
    // the time capsule's socket in front of the time bar

    // ---- before a second wave, the first time: the others talk ----
    waveTrap: [
      { who: "unknown", pose: "offer", text: "Vēl neesi noguris, kaķēn?" },
      { who: "bruss", pose: "angry", text: "Nosauc mani par kaķēnu vēlreiz." },
      { who: "unknown", pose: "calm", text: "Kaķēn." },
      { who: "pablo", pose: "scared", text: "Šauj, nevis strīdies!" },
    ],
    waveQuest: [
      { who: "kaija", pose: "plead", text: "Ātrāk, lūdzu!" },
      { who: "bruss", pose: "grumpy", text: "Tu varētu arī palīdzēt." },
      { who: "kaija", pose: "scheme", text: "Iesaistos, cik vien spēju." },
    ],
    waveAmbush: [
      { who: "kaija", pose: "laugh", text: "Turpiniet! Jūsu kravu es pieskatīšu!" },
      { who: "pablo", pose: "happy", text: "Viņš tā priecājas! Hurrā!" },
    ],
    waveChase: [
      { who: "kaija", pose: "panic", text: "Es tikai aizņēmos!" },
      { who: "pablo", pose: "angry", text: "Mūsu monētas! Ar tevi ir cauri!" },
    ],
  };

  return { CAST, SCENES };
});
