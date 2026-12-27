/*
 * The picture an unidentified item shows: what anyone would see by looking at it. It goes by the
 * name the players are shown, so the picture never says more than the name does. An ordinary item of
 * that name lends its own picture, so a Long Sword +2 looks like every other long sword.
 */
import { DATA } from "../../data.mjs";
import { plainName } from "../belongings/disguise.mjs";

/** The players' list of ordinary gear. Only its index is read; nothing is imported. */
const ORDINARY_PACK = "osric-compendium.items";
const GEAR = ["item", "armor", "container", "potion", "weapon"];

/** Word order and punctuation don't matter: "Sword (Long)" and "Long Sword" are the same thing. */
const nameKey = name => (name.toLowerCase().match(/[a-z]+/g) ?? []).sort().join(" ");

let ordinary;
function ordinaryIcon(name) {
  ordinary ??= new Map((game.packs.get(ORDINARY_PACK)?.index.contents ?? [])
    .filter(entry => GEAR.includes(entry.type))
    .map(entry => [nameKey(entry.name), entry.img]));
  return ordinary.get(nameKey(name));
}

const says = (name, word) => new RegExp(`\\b${word}s?\\b`, "i").test(name);
const iconForWord = name => DATA.plainIcons.words.find(entry => entry.words.some(word => says(name, word)))?.img;

/**
 * The plain picture for an item, or null to leave its own: nothing fits, and it isn't magic (a fire
 * beetle's gland may as well look like one).
 */
export function plainIcon({ type, name, system }) {
  const { kinds, types } = DATA.plainIcons;
  if (type === "spell") return types.spell;
  const shown = system.alias?.trim() || plainName(name);
  return ordinaryIcon(shown) ?? iconForWord(shown) ?? kinds[system.attributes?.type]
    ?? (system.attributes?.magic ? types[type] : null);
}
