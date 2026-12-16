/* Who can be picked as a henchman, a companion or someone who was at a find, from the folders the GM chose. */
import { actorsFor } from "../folders.mjs";
import { companionsOf, masterOf, partyActors, partyIds, serves } from "../party.mjs";

const byName = (a, b) => a.label.localeCompare(b.label);
const choice = actor => ({ value: actor.id, label: actor.name });

/** Characters from the henchmen folder who are free to take service with this master. */
export function henchmanChoices(master) {
  const party = new Set(partyIds());
  return actorsFor("henchmen")
    .filter(actor => actor.type === "character" && actor.id !== master.id && !party.has(actor.id) && !masterOf(actor) && !serves(master, actor))
    .map(choice)
    .sort(byName);
}

/** Characters not among these ids: the party's own, and everyone else from the characters folder. */
export function absentChoices(ids) {
  const party = partyActors();
  const skip = new Set([...ids, ...party.map(actor => actor.id)]);
  return {
    party: party.filter(actor => !ids.includes(actor.id)).map(choice),
    others: actorsFor("characters").filter(actor => actor.type === "character" && !skip.has(actor.id)).map(choice).sort(byName)
  };
}

/** Creatures from the animals folder that don't go with anyone yet; names made unique for the list. */
export function animalChoices() {
  const linked = new Set(game.actors.contents.flatMap(actor => companionsOf(actor).map(c => c.id)));
  const seen = new Map();
  return actorsFor("animals")
    .filter(actor => actor.type !== "character" && !linked.has(actor.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(actor => {
      const count = (seen.get(actor.name) ?? 0) + 1;
      seen.set(actor.name, count);
      return { value: actor.id, label: count > 1 ? `${actor.name} (${count})` : actor.name };
    });
}
