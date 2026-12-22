/*
 * Experience for magic items (DMG/OSRIC): a magic item the party keeps is worth its XP value to the
 * character who keeps it; one sold is worth its sale price, shared like coins. Passing it to another
 * PC is still keeping it.
 *
 * A magic item that lands on a party member is marked as found; the mark travels with the item, so
 * whoever holds it when it pays is the keeper and it can never pay twice. It pays when the party is
 * back to safety and it has been identified, whichever comes last: XP showing up for "Ring" would
 * tell the players it's magic before they've found out.
 *
 * Marks (flag "magicXp"): found (not home yet) → home (waiting to be identified) → paid;
 * or ignored at the GM's word. One sold leaves the keeper's inventory.
 */
import { trackerIds } from "../../ars-party.mjs";
import { MODULE, t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { sourceActorOf } from "./claimed.mjs";
import { quantityOf, removeSold } from "./inventory.mjs";
import { addSale } from "./ledger.mjs";

const FLAG = "magicXp";
export const FOUND = "found";
export const HOME = "home";
const PAID = "paid";
const IGNORED = "ignored";

/** OSRIC: a spell scroll is worth 300 gp per spell level, and 10% of that in XP. */
const SCROLL_XP_PER_LEVEL = 30;

const markOf = item => item.getFlag(MODULE, FLAG)?.state ?? null;
const mark = (item, state) => item.setFlag(MODULE, FLAG, { state });

export const isIdentified = item => item.system.attributes?.identified !== false;
const isHenchman = actor => !!actor.getFlag("world", "henchman");

/** What a container holds (ARS lists it on the container). */
const contentsOf = item => (item.system.itemList ?? []).map(entry => item.parent?.items.get(entry.id)).filter(Boolean);

/** OSRIC builds a spell scroll as a container holding a casting item (type "scroll") and the spells. */
const isSpellScroll = item => item.type === "container" && contentsOf(item).some(i => i.system.attributes?.type === "scroll");

/** The XP a kept item is worth: its own XP value, or for a spell scroll, from the spells on it. */
export function itemXp(item) {
  if (isSpellScroll(item)) {
    const levels = contentsOf(item).filter(i => i.type === "spell").reduce((sum, s) => sum + (Number(s.system.level) || 0), 0);
    return levels * SCROLL_XP_PER_LEVEL;
  }
  return Math.max(0, Math.floor(Number(item.system.xp) || 0));
}

/** Its share for the keeper: a henchman gets half, as with the party's other treasure. */
const keeperXp = item => {
  const xp = itemXp(item);
  return isHenchman(item.parent) ? Math.round(xp / 2) : xp;
};

/** Magic items found and not yet paid, on any character: [{ item, state, xp }], those worth XP only. */
export function waitingItems() {
  const list = [];
  for (const actor of game.actors.filter(a => a.type === "character")) {
    for (const item of actor.items) {
      const state = markOf(item);
      if (state !== FOUND && state !== HOME) continue;
      const xp = itemXp(item);
      if (xp > 0) list.push({ item, state, xp });
    }
  }
  return list;
}

async function pay(item) {
  const actor = item.parent;
  const xp = keeperXp(item);
  await mark(item, PAID);
  if (xp < 1) return 0;
  await game.party.awardExperienceToActor(actor, xp);
  await game.party.addLogEntry(t("MagicXp.Award", { name: actor.name, item: item.name, xp: xp.toLocaleString() }));
  return xp;
}

/**
 * Back to safety: identified items pay their keepers now; the rest wait to be identified.
 * Returns { paid: [{ item, xp }], waiting: [item] }.
 */
export async function bringHome(entries) {
  const paid = [];
  const waiting = [];
  for (const { item } of entries.filter(e => e.state === FOUND)) {
    if (isIdentified(item)) paid.push({ item, xp: await pay(item) });
    else {
      await mark(item, HOME);
      waiting.push(item);
    }
  }
  return { paid, waiting };
}

/** What Back to safety would do with each found item (for its dialog), without doing it. */
export const homeOutcome = entries => entries.filter(e => e.state === FOUND)
  .map(e => ({ ...e, keeper: e.item.parent, keeperXp: keeperXp(e.item), now: isIdentified(e.item) }));

/**
 * Sold for gold: the price becomes a looted find, shared like coins among the party at the next
 * Back to safety, and the item leaves its keeper's inventory.
 */
export async function sell(item, gp) {
  await addSale(item, gp);
  await removeSold(item, quantityOf(item));
}

/** Not party treasure after all (a gift, a GM's slip): it no longer waits. */
export const ignore = item => mark(item, IGNORED);

/**
 * Can the GM count this item by hand? A magic item worth XP on a character that hasn't been counted
 * yet: one from before the toolkit noted magic items, or one that came to someone outside the party
 * (or that the GM took off the list).
 */
export const canCount = item => item.parent?.type === "character" && item.type !== "spell"
  && !!item.system.attributes?.magic && [null, IGNORED].includes(markOf(item)) && itemXp(item) > 0;

/**
 * Count it now. Still in the dungeon: it waits for Back to safety like anything found. Already home:
 * it pays its keeper now if identified, or the moment it is. Returns the XP paid now (0 if it waits).
 */
export async function count(item, { home }) {
  if (!home) return mark(item, FOUND).then(() => 0);
  if (isIdentified(item)) return pay(item);
  await mark(item, HOME);
  return 0;
}

/**
 * createItem: a magic item arriving on a party member is marked found, unless it already carries a
 * mark. One bought from a merchant was paid for, not found.
 */
export function onMagicArrives(item) {
  const actor = item.parent;
  if (!isActiveGM() || actor?.type !== "character" || item.type === "spell") return;
  if (!item.system.attributes?.magic || markOf(item) || !trackerIds().includes(actor.id)) return;
  if (sourceActorOf(item)?.type === "merchant") return;
  mark(item, FOUND);
}

/** updateItem: the GM marks a home item identified, and its keeper earns the XP. */
export function onIdentified(item, change) {
  if (!isActiveGM() || foundry.utils.getProperty(change, "system.attributes.identified") !== true) return;
  if (markOf(item) === HOME && item.parent?.type === "character") pay(item);
}
