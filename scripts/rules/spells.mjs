/*
 * The spells the actors in a scene have, read from their sheets: the spell items they own, and any
 * spell they have memorized without owning it (ARS lets a slot hold a compendium or world spell).
 */

/** The details that make two spells of the same name different, e.g. the cleric's and magic-user's Light. */
const DETAILS = ["type", "level", "range", "durationText", "areaOfEffect", "castingTime", "save"];

const keyOf = spell => [spell.name, ...DETAILS.map(field => spell.system[field])].join("|").toLowerCase();

/** Every actor with a token in the scene, once each, with the token's name. */
function actorsIn(scene) {
  const found = new Map();
  for (const token of scene?.tokens ?? []) {
    if (token.actor && !found.has(token.actor.uuid)) found.set(token.actor.uuid, { actor: token.actor, name: token.name });
  }
  return [...found.values()];
}

/** An actor's filled memorization slots. */
const slotsOf = actor => Object.values(actor.system.spellInfo?.memorization ?? {})
  .flatMap(levels => Object.values(levels ?? {}))
  .flatMap(slots => Object.values(slots ?? {}))
  .filter(slot => slot?.id || slot?.uuid);

/** The spell a slot holds; ARS keeps a copy in the slot, for when the original is gone. */
const spellIn = async slot => (slot.uuid ? await fromUuid(slot.uuid) : null) ?? slot.spellItem;

/** An actor's spells, each with how many castings are still memorized. */
async function spellsOf(actor) {
  const spells = new Map(actor.items.filter(item => item.type === "spell").map(item => [item.id, { spell: item, ready: 0 }]));
  for (const slot of slotsOf(actor)) {
    let entry = spells.get(slot.id);
    if (!entry) {
      const spell = await spellIn(slot);
      if (spell?.type !== "spell") continue;
      entry = { spell, ready: 0 };
      spells.set(slot.id, entry);
    }
    if (!slot.cast) entry.ready += 1;
  }
  return [...spells.values()];
}

/**
 * Each different spell in the scene, by level and name, with who has it.
 * @returns {Promise<{key: string, spell: Item|object, casters: {name: string, ready: number}[]}[]>}
 */
export async function sceneSpells(scene) {
  const found = new Map();
  for (const { actor, name } of actorsIn(scene)) {
    for (const { spell, ready } of await spellsOf(actor)) {
      const key = keyOf(spell);
      if (!found.has(key)) found.set(key, { key, spell, casters: new Map() });
      const { casters } = found.get(key);
      const caster = casters.get(actor.uuid) ?? { name, ready: 0 };
      caster.ready += ready;
      casters.set(actor.uuid, caster);
    }
  }
  return [...found.values()]
    .map(entry => ({ ...entry, casters: [...entry.casters.values()] }))
    .sort((a, b) => a.spell.system.level - b.spell.system.level || a.spell.name.localeCompare(b.spell.name));
}

/** Whether a spell's save line allows a save: "None (willing targets only)" doesn't, "None or Half" does. */
export const allowsSave = save => !!save?.trim() && !/^none\b(?!\s+or\b)/i.test(save.trim());
