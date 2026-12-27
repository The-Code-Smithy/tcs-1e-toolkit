/* Taking items off their holder: what the party sold, or what is moved to someone else. */

/** How many of an item there are. ARS gives items that don't stack a quantity of 0: that's one. */
export const quantityOf = item => Math.max(1, Math.floor(Number(item.system.quantity) || 0));

/**
 * Take this many of an item off its holder: the whole item when that's all of it, or fewer in the
 * stack. Goes through the actor, so ARS also takes away what a container held.
 * @param {Item} item
 * @param {number} count
 * @param {object} [update]  Anything else to change on what is left of the stack
 */
export function takeOff(item, count, update = {}) {
  const left = quantityOf(item) - count;
  if (left > 0) return item.update({ ...update, "system.quantity": left });
  return item.parent.deleteEmbeddedDocuments("Item", [item.id]);
}
