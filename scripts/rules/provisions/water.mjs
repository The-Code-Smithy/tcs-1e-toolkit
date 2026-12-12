/* Waterskins hold pints; they arrive full and empty as the party drinks with each meal. */
import { MODULE, getSetting, t } from "../../config.mjs";
import { quantity, updateItems } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { log } from "../../state.mjs";
import { provisions } from "./rations.mjs";

export const isWaterskin = item => item.type !== "spell" && new RegExp(provisions().waterPattern, "i").test(item.name);

export const waterskinsOf = actor => (actor?.items ?? []).filter(isWaterskin);

/** Pints one skin holds when full: from "(3 pint)" in its name, else the default. */
const pintsEach = item => Number(item.name.match(/(\d+(?:\.\d+)?)\s*pints?/i)?.[1]) || provisions().skinPints;

/** A waterskin stack's capacity and contents. New skins arrive full. */
export function waterOf(item) {
  const cap = quantity(item) * pintsEach(item);
  const saved = item.getFlag(MODULE, "water");
  if (!saved) return { cap, pints: cap };
  // More skins than before: the new ones are full
  const pints = Math.min(cap, saved.pints + Math.max(0, cap - saved.cap));
  return { cap, pints };
}

/** Item update data that saves what a skin holds. */
export const waterUpdate = (item, water) => ({ _id: item.id, [`flags.${MODULE}.water`]: water });

/** Pints one person drinks per meal (elves and the small races drink less, if that's switched on). */
export function pintsPerMeal(member) {
  const base = provisions().pintsPerMeal;
  if (!getSetting("waterByRace")) return base;
  const factor = provisions().raceWater[member.raceKey] ?? 1;
  return Math.ceil(base * factor * 2) / 2;
}

/**
 * Drink from an actor's waterskins.
 * @param {Map<string, {item: Item, water: object}>} changes  Running changes per item
 * @returns {number} Pints still missing
 */
export function drink(actor, pints, changes) {
  let missing = pints;
  for (const item of waterskinsOf(actor)) {
    if (!missing) break;
    const water = changes.get(item.id)?.water ?? waterOf(item);
    const sip = Math.min(water.pints, missing);
    water.pints -= sip;
    missing -= sip;
    changes.set(item.id, { item, water });
  }
  return missing;
}

/** Fill every party waterskin (at a stream, well or town). */
export async function refill(members) {
  const filled = [];
  for (const { member, actor } of membersWithActors(members)) {
    const updates = waterskinsOf(actor).map(item => {
      const { cap } = waterOf(item);
      return waterUpdate(item, { cap, pints: cap });
    });
    if (await updateItems(actor, updates)) filled.push(member.shortName);
  }
  if (filled.length) await log(t("Rations.LogRefill", { names: filled.join(", ") }));
}
