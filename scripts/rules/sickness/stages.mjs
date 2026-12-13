/* The stages of food sickness, from data/config.json, and the roll for how bad it gets. */
import { roll } from "../../chat.mjs";
import { DATA } from "../../data.mjs";
import { abilityScore } from "../ability-check.mjs";

/** The sickness settings in data/config.json. */
export const sickness = () => DATA.config.sickness;

export const stageById = id => sickness().stages.find(stage => stage.id === id);

/** Higher is worse. */
export const rankOf = id => sickness().stages.findIndex(stage => stage.id === id);

const conAdjust = con => sickness().conAdjust.find(row => con <= row.upTo)?.mod ?? 0;

/**
 * Roll how bad the sickness is.
 * @param {Actor} actor
 * @param {"tainted"|"spoiled"} food
 * @returns {Promise<{roll: Roll, stage: object}>}
 */
export async function rollSeverity(actor, food) {
  const { severityDie, spoiledSeverity, stages } = sickness();
  const mod = conAdjust(abilityScore(actor, "con")) + (food === "spoiled" ? spoiledSeverity : 0);
  const result = await roll(`${severityDie} + @mod`, { mod });
  return { roll: result, stage: stages.find(stage => result.total <= stage.upTo) ?? stages.at(-1) };
}

/** Roll a number of days ("1d4+2" or "7"). */
export async function rollDays(formula) {
  return Math.max(1, (await roll(formula)).total);
}
