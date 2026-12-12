/* Reading and finding inventory items on ARS actors. */

/** How many of an item there are (ARS weight and cost are per one of these). */
export const quantity = item => Number(item?.system?.quantity) || 0;

/** An actor's items whose name matches, leaving spells out (spell names often say "light", "food" ...). */
export const itemsMatching = (actor, pattern) =>
  (actor?.items ?? []).filter(item => item.type !== "spell" && pattern.test(item.name));

/** Total carried across items that match. */
export const countOf = items => items.reduce((sum, item) => sum + quantity(item), 0);

/** Apply item updates to an actor. Returns true if there was anything to update. */
export async function updateItems(actor, updates) {
  if (!actor || !updates.length) return false;
  await actor.updateEmbeddedDocuments("Item", updates);
  return true;
}
