/*
 * Space Sliders — languages.
 *
 * The game is written in Latvian, and every text the player sees is tagged:
 *
 *     T`Iznīcini ${n} kodolus`     (T is this module's t, as each file names it)
 *
 * The Latvian sentence is its own key ("Iznīcini {0} kodolus"); the English
 * dictionary (src/data/lang-en.js) maps it to "Destroy {0} cores". A text
 * with no translation falls back to Latvian (the tests catch that). Plain
 * strings work too: T("Karte").
 *
 * English until the player picks Latvian (asked once at the very first start, and in the settings); the choice is kept
 * in localStorage, and changing it reloads the page, so tables built at load
 * time are in the new language.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SlidersI18n = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const KEY = "space-sliders.lang";
  const LANGS = ["lv", "en"];

  function readLang() {
    try {
      const saved = root.localStorage && root.localStorage.getItem(KEY);
      if (LANGS.includes(saved)) return saved;
    } catch {
      /* storage blocked: the game's own language */
    }
    return "en"; // until the player picks another (the first start asks)
  }

  const lang = readLang();

  /** The key of a tagged template: its text with {0}, {1}… where the values go. */
  function keyOf(strings) {
    let k = strings[0];
    for (let i = 1; i < strings.length; i++) k += `{${i - 1}}` + strings[i];
    return k;
  }

  function dictionary() {
    return lang === "en" && root.SlidersLangEn ? root.SlidersLangEn.text : null;
  }

  function fill(text, values) {
    return values.length ? text.replace(/\{(\d+)\}/g, (m, i) => (i < values.length ? String(values[i]) : m)) : text;
  }

  /** Translate: t`text ${value}` or t("text"). */
  function t(strings, ...values) {
    const key = typeof strings === "string" ? strings : keyOf(strings);
    const d = dictionary();
    return fill((d && d[key]) || key, values);
  }

  /** A line of a story scene, in the chosen language. */
  function sceneLine(id, k, latvian) {
    const scenes = lang === "en" && root.SlidersLangEn ? root.SlidersLangEn.scenes : null;
    return (scenes && scenes[id] && scenes[id][k]) || latvian;
  }

  function setLang(next) {
    if (!LANGS.includes(next) || next === lang) return;
    try {
      root.localStorage.setItem(KEY, next);
    } catch {
      /* not kept: the page still reloads in the new language this once */
    }
    root.location.reload();
  }

  return { t, keyOf, sceneLine, setLang, lang, LANGS };
});
