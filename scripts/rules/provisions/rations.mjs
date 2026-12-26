/*
 * Ration items, counted by the meal. Each stack remembers its batches in a module flag, oldest
 * first: when each lot was packed, how many meals it holds, and whether it is fresh, tainted or spoiled.
 */
import { dayOf } from "../../clock.mjs";
import { MODULE } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { quantity } from "../../items.mjs";
import { carrierOf } from "../carriers/carrier.mjs";

/** The provisions settings in data/config.json. */
export const provisions = () => DATA.config.provisions;

/** Opened meals carry a flag; older rations are known by name. */
export const isRation = item => item.type !== "spell"
  && (!!item.getFlag(MODULE, "food") || new RegExp(provisions().rationPattern, "i").test(item.name));

export const rationsOf = actor => (actor?.items ?? []).filter(isRation);

/** Characters keep their food in meals, and so do carts and pack animals carrying it for them. */
export const keepsFood = actor => actor?.type === "character" || !!carrierOf(actor);

/** The keeping rules in config: standard rations go off in days, iron rations last for months. */
export const KEEPS = ["standard", "iron"];

/**
 * Which keeping rule a ration follows. The GM sets it on the pack, and the meals carry it; food
 * opened before that setting existed is sorted by its name.
 */
export function keepsOf(item) {
  const keeps = item.getFlag(MODULE, "keeps") ?? item.getFlag(MODULE, "pack")?.keeps;
  if (KEEPS.includes(keeps)) return keeps;
  return new RegExp(provisions().spoilage.iron.match, "i").test(item.name) ? "iron" : "standard";
}

/** A new batch of meals, packed now. */
export const freshBatch = (n, now = game.time.worldTime) => ({ t: now, n, state: "fresh", checked: dayOf(now) });

/** Meals in the batches that are in a given state. */
export const mealsIn = (batches, state) => batches.filter(b => b.state === state).reduce((sum, b) => sum + b.n, 0);

/**
 * The item's batches, matched to its quantity: more than we know of is a new batch packed now;
 * fewer means some were eaten or given away (oldest first).
 */
export function batchesOf(item, now = game.time.worldTime) {
  const batches = foundry.utils.deepClone(item.getFlag(MODULE, "batches") ?? []).filter(b => b.n > 0);
  let known = batches.reduce((sum, b) => sum + b.n, 0);
  const have = quantity(item);
  if (have > known) batches.push(freshBatch(have - known, now));
  while (known > have && batches.length) {
    const take = Math.min(batches[0].n, known - have);
    batches[0].n -= take;
    known -= take;
    if (!batches[0].n) batches.shift();
  }
  return mergeSameBatches(batches);
}

/** Batches packed at the same moment and in the same state are one batch. */
export function mergeSameBatches(batches) {
  const merged = [];
  for (const batch of batches) {
    const same = merged.find(b => b.t === batch.t && b.state === batch.state);
    if (same) {
      same.n += batch.n;
      same.checked = Math.max(same.checked ?? 0, batch.checked ?? 0);
    } else merged.push(batch);
  }
  return merged;
}

/** Item update data that saves a stack's quantity and batches together. */
export const rationUpdate = (item, quantityNow, batches) => ({
  _id: item.id,
  "system.quantity": quantityNow,
  [`flags.${MODULE}.batches`]: batches.filter(b => b.n > 0)
});

/**
 * Take one meal from an actor's rations, oldest batch first, skipping food that is plainly spoiled.
 * @param {Actor} actor
 * @param {Map<string, {item: Item, batches: object[], quantity: number}>} changes  Running changes per item
 * @returns {string|null} The state of the food eaten, or null if there was none
 */
export function takeMeal(actor, changes) {
  const candidates = rationsOf(actor).flatMap(item => {
    const batches = changes.get(item.id)?.batches ?? batchesOf(item);
    return batches.map(batch => ({ item, batches, batch }));
  }).filter(c => c.batch.state !== "spoiled" && c.batch.n > 0).sort((a, b) => a.batch.t - b.batch.t);
  const pick = candidates[0];
  if (!pick) return null;
  pick.batch.n -= 1;
  const change = changes.get(pick.item.id) ?? { item: pick.item, batches: pick.batches, quantity: quantity(pick.item) };
  change.quantity -= 1;
  changes.set(pick.item.id, change);
  return pick.batch.state;
}
