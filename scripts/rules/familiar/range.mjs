/*
 * Whether a familiar is with its master, judged on the scene the players are on. They count as
 * together unless both have a token there and the familiar is outside the circle, so nobody loses
 * HP because a token wasn't put down.
 */
import { inCircle } from "./aura.mjs";

const tokensOf = actor => game.scenes.active?.tokens.filter(token => token.actorId === actor.id) ?? [];

export function areTogether(master, familiar) {
  const masters = tokensOf(master);
  const familiars = tokensOf(familiar);
  if (!masters.length || !familiars.length) return true;
  return masters.some(a => familiars.some(b => inCircle(master, a, b)));
}

const isDead = actor => actor.hasStatusEffect("dead");

/** Killed: marked dead, or its token on the scene is out of HP (an unplaced animal may never have had any filled in). */
export function hasFallen(familiar) {
  const actors = tokensOf(familiar).map(token => token.actor).filter(Boolean);
  return actors.length
    ? actors.every(actor => isDead(actor) || actor.system.attributes.hp.value <= 0)
    : isDead(familiar);
}
