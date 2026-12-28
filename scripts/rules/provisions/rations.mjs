/*
 * Ration items, counted by the meal. Each stack remembers its batches in a module flag, oldest
 * first: when each lot was packed, how many meals it holds, and whether it is fresh, tainted or spoiled.
 */
import { dayOf } from "../../clock.mjs";
import { MODULE } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { quantity } from "../../items.mjs";
import { carrierOf } from "../carriers/carrier.mjs";
import { foodRules } from "../foraging/chances.mjs";

/** The provisions settings in data/config.json. */
export const provisions = () => DATA.config.provisions;

/** Opened meals carry a flag; older rations are known by name. */
export const isRation = item => item.type !== "spell"
  && (!!item.getFlag(MODULE, "food") || new RegExp(provisions().rationPattern, "i").test(item.name));

export const rationsOf = actor => (actor?.items ?? []).filter(isRation);

/** Characters keep their food in meals, and so do carts and pack animals carrying it for them. */
export const keepsFood = actor => actor?.type === "character" || !!carrierOf(actor);

/**
 * The keeping rules: standard rations go off in days, iron rations last for months (both in config);
 * foraged food keeps as the GM set under Hunting, foraging and searching settings.
 */
export const KEEPS = ["standard", "iron", "foraged"];

/** A keeping rule's days and daily chance to turn. */
export const keepingRule = keeps => (keeps === "foraged" ? foodRules().keeping : provisions().spoilage[keeps]);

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
 * The meal a character would eat next: from the first holder that has food, oldest batch there first,
 * skipping food that is plainly spoiled.
 * @param {Actor[]} sources  The actors to eat from, in order
 * @param {Map<string, {item: Item, batches: object[], quantity: number}>} changes  Running changes per item uuid
 * @param {(actor: Actor) => Item[]} [foodOf]  The ration stacks an actor holds
 * @param {{tainted?: boolean}} [options]  tainted: false skips tainted food too (they know it has turned)
 * @returns {{item: Item, batches: object[], batch: object}|null}
 */
export function nextMeal(sources, changes, foodOf = rationsOf, { tainted = true } = {}) {
  const skip = batch => batch.n <= 0 || batch.state === "spoiled" || (!tainted && batch.state === "tainted");
  const candidates = sources.flatMap((actor, rank) => foodOf(actor).flatMap(item => {
    const batches = changes.get(item.uuid)?.batches ?? batchesOf(item);
    return batches.map(batch => ({ item, rank, batches, batch }));
  })).filter(c => !skip(c.batch)).sort((a, b) => a.rank - b.rank || a.batch.t - b.batch.t);
  return candidates[0] ?? null;
}

/** Eat a meal found by nextMeal: one less in its batch, kept in the running changes. */
export function eatMeal(meal, changes) {
  meal.batch.n -= 1;
  const change = changes.get(meal.item.uuid) ?? { item: meal.item, batches: meal.batches, quantity: quantity(meal.item) };
  change.quantity -= 1;
  changes.set(meal.item.uuid, change);
}
