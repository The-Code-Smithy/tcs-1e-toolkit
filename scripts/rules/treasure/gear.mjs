/*
 * Ordinary gear the party loots: the guards' swords, a monster's shield, a chest's lantern. Kept, it
 * is worth no XP; sold before the XP is awarded, the price counts as treasure taken (DMG p. 85).
 * The GM does the selling by hand and types the price; what was sold leaves the holder's inventory.
 *
 * Gear that lands on a party member from someone outside the party (not a merchant: that's buying)
 * is marked as looted, with how many. The mark goes with the item, so whoever holds it can sell it,
 * and it can only be sold once. If ARS combines it into a stack the PC already had, the mark moves
 * to that stack, so selling takes away only the looted ones. Coins, gems and jewellery go in the
 * ledger as finds instead, and magic items have their own XP (magic-xp.mjs).
 *
 * Mark (flag "lootedGear"): { state: looted, count } → gone when sold, or { state: kept }.
 */
import { MODULE } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { isStone } from "./appraisal.mjs";
import { isPartyHolder, sourceActorOf, wasWithParty } from "./claimed.mjs";
import { quantityOf, removeSold } from "./inventory.mjs";
import { addSale } from "./ledger.mjs";

const FLAG = "lootedGear";
const LOOTED = "looted";
const KEPT = "kept";

const GEAR_TYPES = ["item", "armor", "weapon", "container", "potion"];

const markOf = item => item.getFlag(MODULE, FLAG) ?? null;
const isLooted = item => markOf(item)?.state === LOOTED;
const markData = mark => ({ [`flags.${MODULE}.${FLAG}`]: mark });

/** How many of the item were looted (fewer, if some have been used up since). */
export const lootedCount = item => Math.min(markOf(item)?.count ?? quantityOf(item), quantityOf(item));

const isGear = item => GEAR_TYPES.includes(item.type) && !item.system.attributes?.magic && !isStone(item);

/**
 * preCreateItem: gear arriving on a party member from a monster, a chest or an NPC is marked looted.
 * Runs before the item is claimed (claimed.mjs), so it still says whether the party had it before.
 */
export function noteLootedGear(item) {
  if (!isPartyHolder(item.parent) || !isGear(item) || markOf(item)) return;
  const source = sourceActorOf(item);
  if (!source || source.type === "merchant" || isPartyHolder(source) || wasWithParty(item, source)) return;
  item.updateSource(markData({ state: LOOTED, count: quantityOf(item) }));
}

/** Looted gear the party still holds, not yet sold or kept. */
export const lootedGear = () => game.actors.filter(actor => actor.type === "character")
  .flatMap(actor => actor.items.filter(isLooted));

/**
 * Sold for gold: the price becomes a looted find, shared like coins at the next Back to safety, and
 * the looted ones leave the holder's inventory. What is left of the stack was the PC's own.
 */
export async function sellGear(item, gp) {
  await addSale(item, gp);
  await removeSold(item, lootedCount(item), markData({ state: KEPT }));
}

/** The party keeps it (or it was never worth selling): it leaves the list. */
export const keepGear = item => item.update(markData({ state: KEPT }));

/*
 * ARS's stack combining: it adds the new item's quantity to a matching stack, then deletes the new
 * item. Stacks whose quantity just changed are remembered for a moment, so a looted item deleted
 * right after can hand its mark to the stack it joined.
 */
const JUST_NOW_MS = 3000;
const grown = new Map();

const sameName = (a, b) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

function onQuantityChange(item, change) {
  if (foundry.utils.hasProperty(change, "system.quantity")) grown.set(item.id, Date.now());
}

async function onLootedDeleted(item) {
  const actor = item.parent;
  if (!isActiveGM() || actor?.type !== "character" || !isLooted(item)) return;
  const joined = actor.items.find(other => other.type === item.type && sameName(other, item)
    && Date.now() - (grown.get(other.id) ?? 0) < JUST_NOW_MS);
  if (!joined) return;
  const already = isLooted(joined) ? lootedCount(joined) : 0;
  await joined.update(markData({ state: LOOTED, count: already + lootedCount(item) }));
}

/** Keep looted marks through ARS combining stacks. Call at ready. */
export function watchGearStacks() {
  Hooks.on("updateItem", onQuantityChange);
  Hooks.on("deleteItem", onLootedDeleted);
}
