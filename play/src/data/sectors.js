/*
 * Space Sliders — sectors of the star map.
 *
 * Every chapter of the timed ladder (10 levels, the 10th a boss) is one
 * sector of space. Entering a new sector brings a new core colour, and the
 * whole look follows it: the nebula behind the board, the neon accents and
 * the music key (see src/audio/sound.js THEMES).
 *
 *   newColor — the core colour this sector introduces (null: none new)
 *   nebulae  — four RGB clouds for the living background
 *   accent   — the neon tokens (--pink / --cyan / --violet in styles.css)
 *   planet   — two colours the map paints this sector's planets with
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SlidersSectors = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = (typeof SlidersI18n !== "undefined" ? SlidersI18n : require("../i18n.js")).t; // every text the player sees is tagged with T (see src/i18n.js)

  const SECTORS = [
    {
      name: T`Rubīna josla`,
      newColor: null,
      nebulae: [[255, 46, 214], [40, 220, 255], [124, 70, 255], [255, 120, 60]],
      accent: { pink: "#ff2ed6", cyan: "#28e6ff", violet: "#8a4dff" },
      planet: ["#ff5c8a", "#2fb4ff"],
    },
    {
      name: T`Saules vējš`,
      newColor: "sol",
      nebulae: [[255, 150, 30], [255, 60, 120], [255, 210, 80], [140, 60, 255]],
      accent: { pink: "#ff7a1a", cyan: "#ffd23f", violet: "#ff3d7f" },
      planet: ["#ffb02e", "#ff4f7b"],
    },
    {
      name: T`Violetais miglājs`,
      newColor: "nebula",
      nebulae: [[150, 60, 255], [90, 40, 200], [255, 80, 220], [60, 120, 255]],
      accent: { pink: "#c04dff", cyan: "#9f8cff", violet: "#6a2cff" },
      planet: ["#b56bff", "#5b7bff"],
    },
    {
      name: T`Ziemeļblāzma`,
      newColor: "aurora",
      nebulae: [[0, 230, 160], [40, 200, 255], [120, 255, 120], [90, 60, 255]],
      accent: { pink: "#14f0ae", cyan: "#5ff7ff", violet: "#2c8cff" },
      planet: ["#2ef0b0", "#3aa8ff"],
    },
    {
      name: T`Ledus loks`,
      newColor: null,
      nebulae: [[120, 220, 255], [220, 245, 255], [80, 140, 255], [160, 120, 255]],
      accent: { pink: "#7fe3ff", cyan: "#e6fbff", violet: "#5a8cff" },
      planet: ["#bdefff", "#5aa6ff"],
    },
    {
      name: T`Kristāla lauks`,
      newColor: null,
      nebulae: [[90, 255, 220], [255, 120, 230], [60, 180, 255], [200, 255, 240]],
      accent: { pink: "#3cffd2", cyan: "#ff8ae8", violet: "#3aa0ff" },
      planet: ["#7dffe0", "#ff7ad9"],
    },
    {
      name: T`Tārpu alas`,
      newColor: null,
      nebulae: [[90, 60, 255], [40, 255, 160], [30, 40, 160], [180, 80, 255]],
      accent: { pink: "#8a5cff", cyan: "#3dffa8", violet: "#4a2cff" },
      planet: ["#9b7bff", "#38e8a0"],
    },
    {
      name: T`Varavīksnes miglājs`,
      newColor: null,
      nebulae: [[255, 90, 160], [255, 200, 60], [90, 220, 255], [170, 90, 255]],
      accent: { pink: "#ff5aa8", cyan: "#ffd23f", violet: "#9a5cff" },
      planet: ["#ff8ac0", "#ffc94a"],
    },
    {
      name: T`Melnā aka`,
      newColor: null,
      nebulae: [[150, 20, 60], [60, 20, 120], [255, 70, 50], [40, 10, 80]],
      accent: { pink: "#ff3d5a", cyan: "#ff9a6b", violet: "#7a2cff" },
      planet: ["#ff5a6e", "#5a2a9a"],
    },
    {
      name: T`Galaktikas mala`,
      newColor: null,
      nebulae: [[255, 200, 90], [255, 120, 80], [255, 230, 160], [140, 100, 255]],
      accent: { pink: "#ffb84a", cyan: "#fff0c2", violet: "#ff7a5a" },
      planet: ["#ffd57a", "#ff8a5a"],
    },
  ];

  /** Sector of a 0-based chapter (past the table: the last one). */
  function sectorFor(chapter) {
    return SECTORS[Math.min(chapter, SECTORS.length - 1)];
  }

  return { SECTORS, sectorFor };
});
