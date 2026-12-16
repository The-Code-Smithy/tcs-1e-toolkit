/*
 * Temporary HP going to 0: was it a hit, or ARS clearing it? ARS wipes it at the end of a combat and
 * on a long rest. A hit leaves a damage card that says how much the temporary HP took.
 */

/** How long after the HP change its damage card may take to arrive. */
const CARD_WAIT = 4000;
const CARD_EARLY = 500;
/** Every GM's browser wipes the fighters' temporary HP when a combat ends, so it can happen more than once. */
const WIPE_WINDOW = 5000;

const lastHit = new Map();
const leftCombat = new Map();

const within = (times, actor, since) => (times.get(actor.uuid) ?? 0) >= since;

/** createChatMessage hook: note whose temporary HP an ARS damage card took from. */
export function onDamageCard(message) {
  for (const block of message.getFlag("world", "damageCard")?.blocks ?? []) {
    if (!block.targetUuid || !block.undo?.some(u => u.isDamage && u.poolTempHp > 0)) continue;
    const target = fromUuidSync(block.targetUuid);
    const actor = target?.actor ?? target;
    if (actor) lastHit.set(actor.uuid, Date.now());
  }
}

/** deleteCombat hook. */
export function onCombatEnd(combat) {
  for (const { actor } of combat.combatants) if (actor) leftCombat.set(actor.uuid, Date.now());
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/** True if this character's temporary HP, which just went to 0, was wiped by ARS and not lost to a hit. */
export async function wasWiped(actor) {
  const changed = Date.now();
  if (within(leftCombat, actor, changed - WIPE_WINDOW)) return true;
  while (Date.now() < changed + CARD_WAIT) {
    if (within(lastHit, actor, changed - CARD_EARLY)) return false;
    await pause(200);
  }
  return true;
}
