/*
 * Where an item has been, so treasure earns XP only the first time the party takes it (the same idea
 * as ARS's own loot XP). Everything created on a party member is stamped as claimed as it is made.
 * The stamp is part of the item's data, so it goes with any copy: dropped on the map, put back in a
 * chest, traded, or left in a fallen PC's belongings.
 */
import { trackerIds } from "../../ars-party.mjs";
import { MODULE } from "../../config.mjs";

const CLAIMED = "claimed";

/** The mark noted treasure carried before items were claimed; still read on items from then. */
const NOTED = "lootNoted";

/** Set on a loot actor whose contents were already counted (a fallen PC's belongings). */
export const COUNTED_PILE = "countedPile";

/** Any character, or anyone in the ARS Party Tracker (a henchman can be an NPC). */
export const isPartyHolder = actor => actor?.type === "character" || trackerIds().includes(actor?.id);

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
  || !!holder?.getFlag(MODULE, COUNTED_PILE) || !!holder?.getFlag("ars", "droppedItem");

/** preCreateItem: stamp what lands on a party member. Runs on the client creating it, so on everyone's. */
export function stampClaimed(item) {
  if (isPartyHolder(item.parent) && !isClaimed(item)) item.updateSource({ [`flags.${MODULE}.${CLAIMED}`]: true });
}
