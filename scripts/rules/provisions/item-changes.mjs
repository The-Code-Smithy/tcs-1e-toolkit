/* When a character's items change (bought, given, eaten by hand), open packs and keep batches in step. */
import { MODULE } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { isOpening, openPack, packOf, sourcePackOf } from "./packs.mjs";
import { batchesOf, isRation } from "./rations.mjs";

/**
 * createItem / updateItem hook.
 * @param {Item} item
 * @param {boolean} [created]  The item has just arrived on the character
 */
export function onItemChange(item, created = false) {
  if (!isActiveGM() || item.parent?.type !== "character" || isOpening(item)) return;
  const source = sourcePackOf(item);
  // ARS may update a new item before our createItem hook runs: leave it for the opening
  if (source && !created) return;
  const pack = packOf(item) ?? source;
  if (pack) return openPack(item, pack);
  if (!isRation(item)) return;
  const batches = batchesOf(item);
  if (JSON.stringify(batches) !== JSON.stringify(item.getFlag(MODULE, "batches") ?? [])) {
    item.setFlag(MODULE, "batches", batches);
  }
}
