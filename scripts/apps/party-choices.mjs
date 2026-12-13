/* Who can be picked as a henchman or a companion, from the folders the GM chose. */
import { actorsFor } from "../folders.mjs";
import { companionsOf, masterOf, partyIds, serves } from "../party.mjs";

const byName = (a, b) => a.label.localeCompare(b.label);

/** Characters from the henchmen folder who are free to take service with this master. */
export function henchmanChoices(master) {
  const party = new Set(partyIds());
  return actorsFor("henchmen")
    .filter(actor => actor.type === "character" && actor.id !== master.id && !party.has(actor.id) && !masterOf(actor) && !serves(master, actor))
    .map(actor => ({ value: actor.id, label: actor.name }))
    .sort(byName);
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
