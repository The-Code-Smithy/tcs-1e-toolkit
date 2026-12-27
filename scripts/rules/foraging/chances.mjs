/* The GM's foraging chances, kept in a world setting. None ship with the module: a blank one isn't set. */
import { getSetting } from "../../config.mjs";
import { DATA } from "../../data.mjs";

/** How each search is looked up: by climate too, with a second chance that what's found is bad, or with a climate modifier. */
export const SEARCHES = {
  water: { byClimate: true, bad: true },
  food: { byClimate: true, bad: true },
  shelter: {},
  firewood: { modifier: true }
};

/** The key a search without climates keeps its table under. */
export const ANY_CLIMATE = "any";

const numberOrNull = value => (value === null || value === undefined || value === "" ? null : Number(value));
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

/**
 * The GM's other food foraging numbers: what foraging proficiency changes, and how long foraged food
 * keeps (blank: like standard rations).
 * @returns {{proficientMeals: number|null, proficientBad: number, keeping: {keepsDays: number, dailyChance: number}}}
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
    }
  };
}
