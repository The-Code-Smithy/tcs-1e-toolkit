/*
 * Ability checks: roll 1d20, add any modifier, and pass at or under the ability score. Scores
 * above 18 count as 18, and a natural 19 or 20 always fails.
 */
import { roll } from "../chat.mjs";

export const HIGHEST_SCORE = 18;
const ALWAYS_FAILS = 19;

export const abilityScore = (actor, ability) => Number(actor?.system?.abilities?.[ability]?.value) || 0;

/**
 * @param {Actor} actor
 * @param {string} ability  "con", "wis", ...
 * @param {number} [mod]    Added to the roll: plus makes the check harder
 * @returns {Promise<{roll: Roll, total: number, score: number, mod: number, passed: boolean}>}
 */
export async function abilityCheck(actor, ability, mod = 0) {
  const score = Math.min(abilityScore(actor, ability), HIGHEST_SCORE);
  const result = await roll("1d20 + @mod", { mod });
  const natural = result.dice[0].total;
  return { roll: result, total: result.total, score, mod, passed: natural < ALWAYS_FAILS && result.total <= score };
}
