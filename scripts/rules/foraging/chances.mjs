/* The GM's foraging chances, kept in a world setting. None ship with the module: a blank one isn't set. */
import { getSetting } from "../../config.mjs";
import { DATA } from "../../data.mjs";

/** How each search is looked up: by climate too, with a second chance that what's found is bad, or with a climate modifier. */
export const SEARCHES = {
  water: { byClimate: true, bad: true },
  food: { byClimate: true, bad: true },
  hunt: { byClimate: true },
  shelter: {},
  firewood: { modifier: true }
};

/** The searches a character can only make so many times a day (the GM sets how many). */
export const LIMITED = ["water", "food", "hunt"];

/** Of those, the searches whose limit is for the whole party, not each character: one resolve is one search. */
export const PARTY_LIMITED = ["water"];

/** The sizes of game a successful hunt can bring down. */
export const GAME_SIZES = ["small", "medium", "large"];

/** The key a search without climates keeps its table under. */
export const ANY_CLIMATE = "any";

const numberOrNull = value => (value === null || value === undefined || value === "" ? null : Number(value));
/** A weight the GM entered, in lbs (blank: nothing). */
const weightOf = value => Math.max(0, numberOrNull(value) ?? 0);
const clamp = value => Math.min(100, Math.max(0, value));

/** Everything the GM has set, by search. */
export const allChances = () => getSetting("forageChances") ?? {};

/**
 * The chances for one search here and now.
 * @param {string} kind  water, food, shelter or firewood
 * @param {{terrain: string, climate: string, season: string}} where
 * @returns {{find: number, bad: number, modifier: number}|null}  null when the GM hasn't set it
 */
export function chancesFor(kind, { terrain, climate, season }) {
  const search = SEARCHES[kind];
  const table = allChances()[kind] ?? {};
  const cell = table[search.byClimate ? climate : ANY_CLIMATE]?.[terrain]?.[season] ?? {};
  const base = numberOrNull(cell.find);
  if (base === null) return null;
  const modifier = search.modifier ? numberOrNull(table.modifier?.[climate]) ?? 0 : 0;
  return { find: clamp(base + modifier), bad: search.bad ? numberOrNull(cell.bad) ?? 0 : 0, modifier };
}

/** Clamped to a percentage. */
export const clampPercent = clamp;

/** How many turns a search takes, as the GM set it (blank: no time). */
export const searchTurns = kind => Math.max(0, Math.round(numberOrNull(allChances().time?.[kind]) ?? 0));

/** How many times a day a character (or for PARTY_LIMITED, the party) may make a search, or null for no limit. */
export function dailyLimit(kind) {
  if (!LIMITED.includes(kind)) return null;
  const limit = numberOrNull(allChances().limit?.[kind]);
  return limit === null ? null : Math.max(0, Math.round(limit));
}

/**
 * What a successful hunt brings down: the GM's % chance of each size and the dice for its meals,
 * and what a meal of meat weighs. Sizes without both a chance and dice are left out.
 * @returns {{sizes: {size: string, chance: number, meals: string}[], meatWeight: number}}
 */
export function huntRules() {
  const hunt = allChances().hunt ?? {};
  const sizes = GAME_SIZES
    .map(size => ({ size, chance: numberOrNull(hunt.size?.[size]?.chance), meals: String(hunt.size?.[size]?.meals ?? "").trim() }))
    .filter(entry => entry.chance !== null && entry.chance > 0 && entry.meals);
  return { sizes, meatWeight: weightOf(hunt.meat?.weight) };
}

/**
 * The GM's other food foraging numbers: what foraging proficiency changes, how long foraged food
 * keeps (blank: like standard rations) and what a meal of it weighs (blank: nothing).
 * @returns {{proficientMeals: number|null, proficientBad: number, keeping: {keepsDays: number, dailyChance: number}, weight: number}}
 */
export function foodRules() {
  const food = allChances().food ?? {};
  const standard = DATA.config.provisions.spoilage.standard;
  return {
    proficientMeals: numberOrNull(food.proficient?.meals),
    proficientBad: numberOrNull(food.proficient?.badModifier) ?? 0,
    keeping: {
      keepsDays: numberOrNull(food.keeping?.keepsDays) ?? standard.keepsDays,
      dailyChance: numberOrNull(food.keeping?.dailyChance) ?? standard.dailyChance
    },
    weight: weightOf(food.weight)
  };
}
