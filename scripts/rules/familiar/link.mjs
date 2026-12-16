/*
 * Which companion is a familiar. The GM marks it once, with its full HP: an animal in ARS often has
 * no maximum filled in, and an unlinked token rolls its own HP, so the sheet can't be relied on.
 */
import { MODULE } from "../../config.mjs";
import { companionsOf } from "../../party.mjs";

const FLAG = "familiarHp";

/** A familiar's full HP, or 0 for a companion that isn't one. */
export const familiarHp = actor => actor?.getFlag(MODULE, FLAG) ?? 0;

/** Mark a companion as a familiar with this many HP; 0 makes it an ordinary animal again. */
export const setFamiliarHp = (actor, hp) => (hp > 0 ? actor.setFlag(MODULE, FLAG, hp) : actor.unsetFlag(MODULE, FLAG));

/** A character's familiar, or null. */
export const familiarOf = master => companionsOf(master).find(companion => familiarHp(companion) > 0) ?? null;
