/*
 * Whether a familiar is with its master, judged on the scene the players are on. They count as
 * together unless both have a token there and those are out of range, so nobody loses HP because a
 * token wasn't put down.
 */

/** GM's ruling: 120 feet everywhere, indoors and out. */
const RANGE_FEET = 120;

/** Feet per map unit. Maps in miles are for travel, where one token's width is a day's march. */
const FEET = [[/^(ft|feet|foot|')/i, 1], [/^(yds?|yards?)/i, 3]];
const feetPerUnit = units => FEET.find(([pattern]) => pattern.test(units?.trim() ?? ""))?.[1] ?? null;

const tokensOf = actor => game.scenes.active?.tokens.filter(token => token.actorId === actor.id) ?? [];

const unitsApart = (scene, a, b) => scene.grid.measurePath([a.getCenterPoint(), b.getCenterPoint()]).distance;

export function areTogether(master, familiar) {
  const scene = game.scenes.active;
  const feet = feetPerUnit(scene?.grid.units);
  const masters = tokensOf(master);
  const familiars = tokensOf(familiar);
  if (!feet || !masters.length || !familiars.length) return true;
  return masters.some(a => familiars.some(b => unitsApart(scene, a, b) * feet <= RANGE_FEET));
}

const isDead = actor => actor.hasStatusEffect("dead");

/** Killed: marked dead, or its token on the scene is out of HP (an unplaced animal may never have had any filled in). */
export function hasFallen(familiar) {
  const actors = tokensOf(familiar).map(token => token.actor).filter(Boolean);
  return actors.length
    ? actors.every(actor => isDead(actor) || actor.system.attributes.hp.value <= 0)
    : isDead(familiar);
}
