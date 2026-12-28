/*
 * Food the party finds in the wild (foraged plants, the meat of a hunt), put on a character's sheet
 * as meals. Each kind has its own stack, and every find is a new batch in it, so it keeps and spoils
 * by the stack's keeping rule like any ration: fresh, or tainted (only the GM knows) if it's bad.
 */
import { MODULE } from "../../config.mjs";
import { PROVISIONS_TYPE, quantity } from "../../items.mjs";
import { batchesOf, freshBatch, rationUpdate } from "./rations.mjs";

/** The character's stack of this kind of found food, if they have one. */
const stackOf = (actor, found) => actor.items.find(item => item.getFlag(MODULE, "found") === found && item.getFlag(MODULE, "food"));

/**
 * Put meals of found food on the sheet as a new batch.
 * @param {Actor} actor
 * @param {object} food
 * @param {string} food.found     Which kind of find: "foraged" or "hunted" (one stack each)
 * @param {string} food.name      The stack's name, when it is new
 * @param {string} food.img
 * @param {string} food.keeps     Its keeping rule (rations.mjs KEEPS)
 * @param {number} food.weight    What one meal weighs
 * @param {number} meals
 * @param {boolean} [tainted]     Bad food: kept as tainted
 */
export async function addFoundFood(actor, { found, name, img, keeps, weight }, meals, tainted = false) {
  const batch = { ...freshBatch(meals), state: tainted ? "tainted" : "fresh" };
  const stack = stackOf(actor, found);
  if (stack) return stack.update(rationUpdate(stack, quantity(stack) + meals, [...batchesOf(stack), batch]));
  return actor.createEmbeddedDocuments("Item", [foundry.utils.expandObject({
    name,
    type: "item",
    img,
    ...PROVISIONS_TYPE,
    "system.quantity": meals,
    "system.weight": weight,
    [`flags.${MODULE}.food`]: true,
    [`flags.${MODULE}.found`]: found,
    [`flags.${MODULE}.keeps`]: keeps,
    [`flags.${MODULE}.batches`]: [batch]
  })]);
}
