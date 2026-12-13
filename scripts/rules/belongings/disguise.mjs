/*
 * The others don't know what a fallen companion's gear really is. A magic item left behind goes back
 * to unidentified, so the players see only its plain name (ARS shows the alias for an unidentified
 * item) until they find out the usual way: trying it on, using it in a fight, tasting it.
 */

/** "Ring of Protection +1" -> "Ring", "Spell Book (Blank)" -> "Spell Book", "Long Sword +2" -> "Long Sword". */
export function plainName(name) {
  const plain = name
    .replace(/\s*[+-]\d+.*$/, "")
    .replace(/\s+of\s+.*$/i, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();
  return plain || name;
}

/** The item as it is left behind: magic items unidentified, with a plain alias if they have none. */
export function disguise(data) {
  const attributes = data.system?.attributes;
  if (!attributes?.magic) return data;
  attributes.identified = false;
  if (!data.system.alias?.trim()) data.system.alias = plainName(data.name);
  return data;
}
