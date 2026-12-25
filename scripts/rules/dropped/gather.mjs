/*
 * Gather dropped items. Every item dragged off a sheet onto the map becomes its own ARS "Dropped Item"
 * pile (an unlinked token of ARS's stub actor), so a fight can leave a scene littered with them. This
 * sweeps every pile on a scene in one go, either into one of the piles, for the players to sort out
 * with ARS's Take, or straight onto one actor: a PC, their horse, or the party cart.
 *
 * Items are copied the way ARS copies them between sheets, so they keep their flags (identified or
 * not, the toolkit's treasure stamps). A container is copied with its list of contents and ARS copies
 * what it holds along with it, so only the items not inside another are copied here.
 *
 * Gathered onto an actor counts as taken from the pile: each copy records the item it came from, as a
 * take does, so coins the GM added to a pile are noted as treasure and the party's own things are not
 * (claimed.mjs). Gathered into one pile, they keep the history they had, so nothing changes for XP.
 * ARS deletes a dropped pile's token itself once it is empty.
 */
import { isDroppedPile } from "../treasure/claimed.mjs";

/** ARS's Dropped Item piles on a scene, those with something in them. */
export const droppedPiles = scene => (scene?.tokens.contents ?? []).filter(token => isDroppedPile(token.actor) && token.actor.items.size);

/** ARS's itemList entries name an item by id, or by a uuid ending in its id. */
const listedId = entry => entry.id || entry.uuid?.split(".").pop();

/** The items in a pile that aren't inside another item there. */
function looseItems(actor) {
  const inside = new Set(actor.items.contents.flatMap(item => (item.system.itemList ?? []).map(listedId)));
  return actor.items.filter(item => !inside.has(item.id));
}

/** Every item in these piles, counting what is inside containers. */
export const itemCount = tokens => tokens.reduce((sum, token) => sum + token.actor.items.size, 0);

/**
 * The copy for the new holder. Taken onto an actor, it records the item it came from (as a take does)
 * and nothing is worn any more: ARS marks everything dropped on the map as equipped.
 */
function copyOf(item, taken) {
  const data = item.toObject();
  delete data._id;
  if (!taken) return data;
  data.system.sourceUuid = item.uuid;
  if (data.system.location?.state === "equipped") data.system.location.state = "carried";
  return data;
}

/**
 * Copy what these piles hold onto `target`, then empty them. Nothing is taken out of a pile unless the
 * copies were made.
 * @returns {Promise<number>} how many items were gathered, containers' contents included
 */
async function gather(tokens, target, { taken }) {
  const loads = tokens.map(token => ({ actor: token.actor, items: looseItems(token.actor) })).filter(load => load.items.length);
  if (!loads.length) return 0;
  const count = itemCount(tokens);
  const data = loads.flatMap(load => load.items.map(item => copyOf(item, taken)));
  const made = await target.createEmbeddedDocuments("Item", data, { hideChanges: true });
  if (!made?.length) return 0;
  for (const { actor, items } of loads) await actor.deleteEmbeddedDocuments("Item", items.map(item => item.id), { hideChanges: true });
  return count;
}

/** Gather every pile onto an actor, as if they had taken it all. */
export const gatherOnto = (tokens, actor) => gather(tokens, actor, { taken: true });

/**
 * Gather every pile into the one holding the most, renamed to say so.
 * @returns {Promise<{ pile: TokenDocument|null, count: number }>}
 */
export async function gatherIntoOne(tokens, name) {
  const [pile, ...rest] = [...tokens].sort((a, b) => b.actor.items.size - a.actor.items.size);
  if (!pile) return { pile: null, count: 0 };
  const count = await gather(rest, pile.actor, { taken: false });
  await pile.update({ name });
  await pile.actor.update({ name });
  return { pile, count };
}
