/*
 * Treasure taken from an ARS loot actor (a chest, a pile). Coins, gems and jewellery go in the
 * treasure ledger the moment a party member takes them, one find per chest. Monsters are noted when
 * they drop instead (defeated.mjs).
 *
 * ARS stamps whatever a character takes with the item it came from, so the arriving item says which
 * chest it left. "Split with party" doesn't: it posts a card per share, then deletes the stack from
 * the chest, so there the whole stack is noted as it goes.
 *
 * Counted once: anything that has been on a party member is claimed (claimed.mjs), so what a PC
 * dropped, put back or traded, or left in their belongings, is never counted again.
 */
import { carriesFor, PARTY } from "../carriers/carrier.mjs";
import { trackerIds, whoIsThere } from "../../ars-party.mjs";
import { t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { log } from "../../state.mjs";
import { appraisalOf, appraise, isStone, stoneEntry } from "./appraisal.mjs";
import { wasWithParty } from "./claimed.mjs";
import { coinText, coinsIn } from "./coins.mjs";
import { addLoot } from "./ledger.mjs";

const isTreasure = item => item.type === "currency" || isStone(item);

/** Is this treasure the party hasn't had before, lying in a loot actor? */
const isFreshLoot = item => item?.parent?.type === "lootable" && isTreasure(item) && !wasWithParty(item, item.parent);

async function note(pile, item, appraisal) {
  const coins = coinsIn([item]);
  const stones = appraisal ? [stoneEntry(item, appraisal)] : [];
  if (!stones.length && !Object.keys(coins).length) return;
  const source = pile.token?.name ?? pile.name;
  await addLoot({
    source, sourceId: pile.uuid, coins, stones,
    present: whoIsThere()
  });
  await log(t("Treasure.LootedLog", { what: coinText(coins) || `${item.system.quantity} × ${item.name}`, source }));
}

const inParty = actor => actor?.type === "character" && trackerIds().includes(actor.id);

/** A party member, or a pack animal or cart carrying for the party. */
function takenForParty(taker) {
  const forWhom = carriesFor(taker);
  return forWhom === PARTY || inParty(forWhom ?? taker);
}

/** createItem: a party member (or their animal, or the party's cart) took coins or stones out of a chest. */
export async function onLootTaken(item) {
  const taker = item.parent;
  if (!isActiveGM() || !isTreasure(item) || !takenForParty(taker)) return;
  const left = item.system.sourceUuid ? fromUuidSync(item.system.sourceUuid, { strict: false }) : null;
  if (isFreshLoot(left)) await note(left.parent, item, await appraise(item));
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
