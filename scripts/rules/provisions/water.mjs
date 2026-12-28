/*
 * Waterskins, as two stacks on the sheet: full and empty. One full skin is one meal's water.
 * Drinking moves skins from full to empty; refilling moves them back. A full skin weighs the skin
 * plus its water, so encumbrance follows what the party actually carries.
 */
import { MODULE, t } from "../../config.mjs";
import { PROVISIONS_TYPE, countOf, quantity, twoPlaces, updateItems } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { log } from "../../state.mjs";
import { provisions } from "./rations.mjs";

const water = () => provisions().water;

/** Marked skins carry a flag; skins the toolkit hasn't set up yet are known by name. */
export const isWaterskin = item => item.type !== "spell"
  && (!!item.getFlag(MODULE, "skin") || new RegExp(water().pattern, "i").test(item.name));

/** "full" or "empty". Skins not set up yet count as full. */
const stateOf = item => item.getFlag(MODULE, "skin") ?? "full";

const skinsOf = (actor, state) => (actor?.items ?? []).filter(item => isWaterskin(item) && stateOf(item) === state);

/** Full skins filled with tainted water carry a flag; nobody can tell them apart on the sheet. */
export const isTaintedWater = item => !!item.getFlag(MODULE, "tainted");

/** Full skins of good water, or of tainted water. */
export const fullSkins = (actor, tainted) => skinsOf(actor, "full").filter(item => isTaintedWater(item) === tainted);

/** A stack in this state (for full skins: with good or tainted water, as asked). */
const stacksOf = (actor, state, tainted) => (state === "full" ? fullSkins(actor, tainted) : skinsOf(actor, state));

/** How many full and empty skins an actor carries. */
export const skinCount = actor => ({ full: countOf(skinsOf(actor, "full")), empty: countOf(skinsOf(actor, "empty")) });

/** A skin's own weight, empty. Remembered once the toolkit has set the stack's weight. */
const skinWeightOf = item => item.getFlag(MODULE, "skinWeight") ?? (Number(item.system.weight) || 0);

/**
 * Item data that makes a stack full or empty skins, weighed to match and filed under Provisions.
 * @param {number} [skinWeight]  One empty skin's weight
 * @param {boolean} [tainted]     Full skins of tainted water
 */
export function skinData(state, skinWeight, tainted = false) {
  const { pintsPerSkin, poundsPerPint } = water();
  return {
    ...PROVISIONS_TYPE,
    "system.weight": twoPlaces(skinWeight + (state === "full" ? pintsPerSkin * poundsPerPint : 0)),
    [`flags.${MODULE}.skin`]: state,
    [`flags.${MODULE}.skinWeight`]: skinWeight,
    [`flags.${MODULE}.tainted`]: state === "full" && tainted
  };
}

/**
 * Move up to n skins from one stack state to the other (full → empty to drink, empty → full to refill).
 * The skins join a stack already in the new state, or a new stack is made for them. Good and tainted
 * water never share a stack.
 * @param {{tainted?: boolean}} [options]  tainted: the full skins drunk from, or filled, hold tainted water
 * @returns {Promise<number>} How many skins moved
 */
export async function moveSkins(actor, from, to, n, { tainted = false } = {}) {
  const sources = stacksOf(actor, from, tainted).filter(item => quantity(item) > 0);
  const updates = [];
  let moved = 0;
  for (const item of sources) {
    if (moved >= n) break;
    const take = Math.min(quantity(item), n - moved);
    updates.push({ _id: item.id, "system.quantity": quantity(item) - take });
    moved += take;
  }
  if (!moved) return 0;
  const target = stacksOf(actor, to, tainted)[0];
  if (target) {
    updates.push({ _id: target.id, "system.quantity": quantity(target) + moved });
    await updateItems(actor, updates);
  } else {
    await updateItems(actor, updates);
    const { _id, ...copy } = sources[0].toObject();
    // A clean start: none of the old stack's toolkit records (an old pints count, say) come along
    delete copy.flags?.[MODULE];
    const stack = foundry.utils.mergeObject(copy, foundry.utils.expandObject({
      name: to === "full" ? water().fullName : water().emptyName,
      ...skinData(to, skinWeightOf(sources[0]), tainted),
      "system.quantity": moved
    }));
    await actor.createEmbeddedDocuments("Item", [stack]);
  }
  return moved;
}

/**
 * Fill every party member's empty waterskins (at a stream, well or town).
 * @param {{tainted?: boolean}} [options]  The water found is tainted (the GM knows; the sheet doesn't show it)
 */
export async function refill(members, { tainted = false } = {}) {
  const filled = [];
  for (const { member, actor } of membersWithActors(members)) {
    const { empty } = skinCount(actor);
    if (empty && await moveSkins(actor, "empty", "full", empty, { tainted })) filled.push(member.shortName);
  }
  if (filled.length) await log(t("Rations.LogRefill", { names: filled.join(", ") }));
}

/**
 * Waterskins from before full and empty stacks: mark them full (or split off the empty ones the old
 * pints record knew of), weigh them and file them under Provisions. Names are left alone.
 * @returns {Promise<number>} Stacks set up
 */
export async function setUpOldWaterskins(actor) {
  let count = 0;
  for (const item of (actor?.items ?? []).filter(i => isWaterskin(i) && !i.getFlag(MODULE, "skin"))) {
    const skinWeight = skinWeightOf(item);
    const old = item.getFlag(MODULE, "water");
    const perSkin = old?.cap ? old.cap / Math.max(1, quantity(item)) : 0;
    const emptyCount = perSkin ? Math.max(0, quantity(item) - Math.floor(old.pints / perSkin)) : 0;
    await item.update({ ...skinData("full", skinWeight), [`flags.${MODULE}.water`]: new foundry.data.operators.ForcedDeletion() });
    if (emptyCount) await moveSkins(actor, "full", "empty", emptyCount);
    count += 1;
  }
  return count;
}
