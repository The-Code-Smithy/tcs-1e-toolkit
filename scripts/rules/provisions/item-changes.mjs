/*
 * When a character's or a carrier's items change (bought, given, eaten by hand), open packs and keep
 * batches in step, so food loaded on a cart or a mule is counted in meals and keeps its packing dates.
 */
import { MODULE } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { arrivalPackOf, isOpening, openPack, packOf } from "./packs.mjs";
import { reportBadMeals } from "../sickness/hand-eaten.mjs";
import { batchesOf, isRation, keepsFood } from "./rations.mjs";

/**
 * createItem / updateItem hook.
 * @param {Item} item
 * @param {boolean} [created]  The item has just arrived on the character
 */
export function onItemChange(item, created = false) {
  if (!isActiveGM() || !keepsFood(item.parent) || isOpening(item)) return;
  const arrival = arrivalPackOf(item);
  // ARS may update a new item before our createItem hook runs: leave it for the opening
  if (arrival && !created) return;
  const pack = packOf(item) ?? arrival;
  if (pack) return openPack(item, pack);
  if (!isRation(item)) return;
  const before = item.getFlag(MODULE, "batches") ?? [];
  const batches = batchesOf(item);
  if (JSON.stringify(batches) === JSON.stringify(before)) return;
  item.setFlag(MODULE, "batches", batches);
  // A cart doesn't eat: food that left it was moved
  if (item.parent.type === "character") reportBadMeals(item, before, batches);
}
