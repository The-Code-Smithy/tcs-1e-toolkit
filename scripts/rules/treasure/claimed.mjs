/*
 * Where an item has been, so treasure earns XP only the first time the party takes it (the same idea
 * as ARS's own loot XP). Everything created on a party member is stamped as claimed as it is made.
 * The stamp is part of the item's data, so it goes with any copy: dropped on the map, put back in a
 * chest, traded, or left in a fallen PC's belongings.
 *
 * ARS's "Dropped Item" piles (what is dragged off a sheet onto the map) mix the party's own things
 * with whatever the GM adds to them, so there an item counts only if it shows it came from outside
 * the party. Coins dropped from a sheet arrive with no history at all, so they never count.
 */
import { trackerIds } from "../../ars-party.mjs";
import { MODULE, getSetting, setSetting } from "../../config.mjs";
import { carriesFor, PARTY } from "../carriers/carrier.mjs";

const CLAIMED = "claimed";

/** The mark noted treasure carried before items were claimed; still read on items from then. */
const NOTED = "lootNoted";

/** Set on a loot actor whose contents were already counted (a fallen PC's belongings). */
export const COUNTED_PILE = "countedPile";

const isMember = actor => actor?.type === "character" || trackerIds().includes(actor?.id);

/**
 * Any character, anyone in the ARS Party Tracker (a henchman can be an NPC), or a pack animal or cart
 * carrying for them: the party's own, or the animal of one of them.
 */
export function isPartyHolder(actor) {
  if (isMember(actor)) return true;
  const forWhom = carriesFor(actor);
  return forWhom === PARTY || isMember(forWhom);
}

/** Has this item been on a party member since items were claimed? */
export const isClaimed = item => !!item?.getFlag(MODULE, CLAIMED);

/**
 * The actor an item was copied from. ARS records the item it copied in system.sourceUuid when it
 * moves, loots or sells one; an item from the sidebar or a compendium has no actor.
 */
export function sourceActorOf(item) {
  // The actor's own uuid, so it is found even once the item itself has gone from it
  const actorUuid = (item.system?.sourceUuid ?? "").match(/^(Scene\.[^.]+\.Token\.[^.]+\.)?Actor\.[^.]+/)?.[0];
  return actorUuid ? fromUuidSync(actorUuid, { strict: false }) ?? null : null;
}

/**
 * Has the party had this item before? Items from before the claimed stamp are caught by the older
 * checks: the noted mark, a copy taken off a character, a fallen PC's belongings, things dropped on
 * the map.
 * @param {Item} item
 * @param {Actor} holder  The actor holding it (or, for one being copied, the actor it came from)
 */
export const wasWithParty = (item, holder) => isClaimed(item) || !!item.getFlag(MODULE, NOTED)
  || sourceActorOf(item)?.type === "character"
  || !!holder?.getFlag(MODULE, COUNTED_PILE)
  || (isDroppedPile(holder) && !cameFromOutside(item));

/** One of ARS's "Dropped Item" piles. */
export const isDroppedPile = actor => !!actor?.getFlag("ars", "droppedItem");

/**
 * Did this item come from outside the party: a compendium, the Items sidebar, or an actor that isn't a
 * character (a monster, a chest)? One with no source at all (coins dropped from a sheet) did not.
 */
function cameFromOutside(item) {
  if (!(item.system?.sourceUuid || item._stats?.compendiumSource)) return false;
  const actor = sourceActorOf(item);
  return actor ? actor.type !== "character" : true;
}

/** preCreateItem: stamp what lands on a party member. Runs on the client creating it, so on everyone's. */
export function stampClaimed(item) {
  if (isPartyHolder(item.parent) && !isClaimed(item)) item.updateSource({ [`flags.${MODULE}.${CLAIMED}`]: true });
}

/** Hidden world setting: the party's belongings from before the stamp have been stamped. */
const STAMPED_SETTING = "claimedHoldings";

/** Stamp every item an actor holds that isn't stamped yet, in one update. */
async function stampAll(actor) {
  const updates = actor.items.filter(item => !isClaimed(item))
    .map(item => ({ _id: item.id, [`flags.${MODULE}.${CLAIMED}`]: true }));
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
}

/**
 * Once per world (GM): stamp what the party already carries, and what lies in Dropped Item piles on
 * the maps, from before items were stamped. Without it, coins a PC has had for a while could count as
 * a new find if dropped and picked up again.
 */
export async function stampOldHoldings() {
  if (getSetting(STAMPED_SETTING)) return;
  for (const actor of game.actors.filter(isPartyHolder)) await stampAll(actor);
  for (const scene of game.scenes) {
    for (const token of scene.tokens) if (isDroppedPile(token.actor)) await stampAll(token.actor);
  }
  await setSetting(STAMPED_SETTING, true);
}
