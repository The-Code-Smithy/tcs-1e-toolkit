/*
 * ARS works out an NPC's encumbrance as if it were a person (its Strength allowance plus 150 lb) and,
 * with its Automate Encumbrance setting on, puts an encumbrance status effect on it that slows it. On a
 * carrier that is wrong twice over: its load is judged by the limits the GM gave it (carrier.mjs), and a
 * horse would show "Severe Encumbrance" for a pack a horse carries easily. ARS's effect is kept off carriers.
 */
import { carrierOf } from "./carrier.mjs";

const isArsEncumbrance = effect => [...(effect.statuses ?? [])].some(status => status.startsWith("encumbrance-"));

/** preCreateActiveEffect: ARS doesn't put its encumbrance effect on a carrier. */
export function keepOffCarrier(effect) {
  if (carrierOf(effect.parent) && isArsEncumbrance(effect)) return false;
}

/** Take ARS's encumbrance effect off an actor that has become a carrier. */
export async function clearArsEncumbrance(actor) {
  const ids = actor.effects.filter(isArsEncumbrance).map(effect => effect.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
}
