/*
 * When a stage of sickness runs its course, the next one follows: laid up becomes sick, and the
 * gravely ill check their Constitution each week. Removing the effect by hand (Cure Disease) ends it.
 */
import { t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { abilityCheck } from "../ability-check.mjs";
import { sicknessCard, startStage } from "./catching.mjs";
import { stageOfEffect } from "./effects.mjs";
import { rollDays, stageById } from "./stages.mjs";

/** ARS's reason when it removes an effect whose time is up. */
const RAN_ITS_COURSE = "expired duration";

/** deleteActiveEffect hook. */
export async function onEffectDeleted(effect, options) {
  if (!isActiveGM() || options?.["expiry-reason"] !== RAN_ITS_COURSE) return;
  const id = stageOfEffect(effect);
  const actor = effect.parent;
  if (!id || !(actor instanceof Actor)) return;
  const stage = stageById(id);
  const lines = [];
  const rolls = [];
  if (stage.weeklyCheck) {
    const check = await abilityCheck(actor, "con");
    rolls.push(check.roll);
    if (!check.passed) {
      lines.push(t("Sickness.StillGrave", { total: check.total, score: check.score }));
      lines.push(await startStage(actor, stage, await rollDays(stage.days)));
      return sicknessCard(actor, lines, rolls);
    }
    lines.push(t("Sickness.TurnedCorner", { total: check.total, score: check.score }));
  }
  if (stage.then) {
    lines.push(t("Sickness.Better"));
    lines.push(await startStage(actor, stageById(stage.then.stage), await rollDays(stage.then.days)));
  } else lines.push(t("Sickness.Recovered"));
  return sicknessCard(actor, lines, rolls);
}
