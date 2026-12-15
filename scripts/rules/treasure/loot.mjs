/*
 * Treasure taken from an ARS loot actor (a chest, a pile). Coins, gems and jewellery go in the
 * treasure ledger the moment a party member takes them, one find per chest. Monsters are noted when
 * they drop instead (defeated.mjs).
 *
 * ARS stamps whatever a character takes with the item it came from, so the arriving item says which
 * chest it left. "Split with party" doesn't: it posts a card per share, then deletes the stack from
 * the chest, so there the whole stack is noted as it goes.
 *
 * Counted once: what has been noted is marked, and the mark goes with it when it's traded or put
 * back. Nothing counts from a fallen PC's belongings or from things dropped on the map.
 */
import { trackerIds, trackerMembers } from "../../ars-party.mjs";
import { MODULE, t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { log } from "../../state.mjs";
import { appraisalOf, appraise, isStone, stoneEntry } from "./appraisal.mjs";
import { coinText, coinsIn } from "./coins.mjs";
import { addLoot } from "./ledger.mjs";

const NOTED = "lootNoted";

/** Set on a loot actor whose contents were already counted (a fallen PC's belongings). */
export const COUNTED_PILE = "countedPile";

const isTreasure = item => item.type === "currency" || isStone(item);

const isFromCharacter = item => /^Actor\./.test(item.system.sourceUuid ?? "")
  && fromUuidSync(item.system.sourceUuid.split(".").slice(0, 2).join("."))?.type === "character";

/** Is this treasure the party hasn't had before, lying in a loot actor? */
function isFreshLoot(item) {
  const pile = item?.parent;
  return pile?.type === "lootable" && isTreasure(item) && !item.getFlag(MODULE, NOTED) && !isFromCharacter(item)
    && !pile.getFlag(MODULE, COUNTED_PILE) && !pile.getFlag("ars", "droppedItem");
}

async function note(pile, item, appraisal) {
  const coins = coinsIn([item]);
  const stones = appraisal ? [stoneEntry(item, appraisal)] : [];
  if (!stones.length && !Object.keys(coins).length) return;
  const source = pile.token?.name ?? pile.name;
  await addLoot({
    source, sourceId: pile.uuid, coins, stones,
    present: trackerMembers().map(actor => ({ id: actor.id, name: actor.name }))
  });
  await log(t("Treasure.LootedLog", { what: coinText(coins) || `${item.system.quantity} × ${item.name}`, source }));
}

/** createItem: a party member took coins or stones out of a chest. */
export async function onLootTaken(item) {
  const taker = item.parent;
  if (!isActiveGM() || taker?.type !== "character" || !isTreasure(item) || item.getFlag(MODULE, NOTED)) return;
  if (!trackerIds().includes(taker.id)) return;
  const left = item.system.sourceUuid ? fromUuidSync(item.system.sourceUuid, { strict: false }) : null;
  if (!isFreshLoot(left)) return;
  const pile = left.parent;
  await note(pile, item, await appraise(item));
  // ARS may already have added it to a stack they carry
  if (taker.items.has(item.id)) await item.setFlag(MODULE, NOTED, true).catch(() => null);
}

/** Stacks being split among the party, by their id in the chest. */
const splitting = new Set();

/** createChatMessage: ARS's card for one member's share of a split stack. */
export function onSplitCard(message) {
  const { details, item } = message.flags?.world ?? {};
  if (isActiveGM() && details?.looted && details.split && item?.itemData?._id) splitting.add(item.itemData._id);
}

/** deleteItem: the split stack leaves the chest. */
export async function onSplitDone(item) {
  if (!isActiveGM() || item.parent?.type !== "lootable" || !splitting.delete(item.id)) return;
  if (isFreshLoot(item)) await note(item.parent, item, isStone(item) ? appraisalOf(item) : null);
}
