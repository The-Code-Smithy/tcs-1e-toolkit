/*
 * Where an item has been, so treasure earns XP only the first time the party takes it (the same idea
 * as ARS's own loot XP). Everything created on a party member is stamped as claimed as it is made.
 * The stamp is part of the item's data, so it goes with any copy: dropped on the map, put back in a
 * chest, traded, or left in a fallen PC's belongings.
 *
 * ARS's "Dropped Item" piles hold whatever is dragged onto the map: the party's own things, and the
 * GM's loot placed from a compendium, the sidebar or a monster's sheet. An item there is judged by its
 * own history, not by the pile: it is the party's only if it shows it has been with them. ARS marks
 * anything made on a character or a member of its Party Tracker (flags.ars.lootXpClaimed), and copies
 * what a PC drags onto the map, coins included, with that mark. Coins with no history at all come from
 * the GM dragging a currency link from a journal onto the map (ARS allows only the GM that), so they
 * are loot. Anything not shown to have been with the party counts when the party takes it: when in
 * doubt it is counted, since the GM can strike a wrong find in the ledger, but would never see one
 * that was silently left out.
 */
import { trackerIds } from "../../ars-party.mjs";
import { MODULE } from "../../config.mjs";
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

/** ARS's own mark on anything made on a character or a member of its Party Tracker. */
const arsClaimed = item => !!item.getFlag("ars", "lootXpClaimed");

/**
 * Has the party had this item before? It is marked as claimed (by the toolkit or by ARS), it was
 * copied off a party member (a character, or their animal or cart), or it lies in a fallen PC's
 * belongings. Items from before the claimed stamp are caught by the older noted mark.
 * @param {Item} item
 * @param {Actor} holder  The actor holding it (or, for one being copied, the actor it came from)
 */
export const wasWithParty = (item, holder) => isClaimed(item) || arsClaimed(item) || !!item.getFlag(MODULE, NOTED)
  || isPartyHolder(sourceActorOf(item))
  || !!holder?.getFlag(MODULE, COUNTED_PILE);

/** One of ARS's "Dropped Item" piles. */
export const isDroppedPile = actor => !!actor?.getFlag("ars", "droppedItem");

/** preCreateItem: stamp what lands on a party member. Runs on the client creating it, so on everyone's. */
export function stampClaimed(item) {
  if (isPartyHolder(item.parent) && !isClaimed(item)) item.updateSource({ [`flags.${MODULE}.${CLAIMED}`]: true });
}

