/*
 * When a stage of sickness runs its course it is switched off and the next one follows: laid up
 * becomes sick, and the gravely ill check their Constitution each week. The effect stays on the
 * sheet: switching it on again starts that stage over (the purple goo). Deleting it is a cure.
 * ARS only times out effects on members of its own party, so sickness keeps its own clock.
 */
import { t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { abilityCheck } from "../ability-check.mjs";
import { sicknessCard, startStage } from "./catching.mjs";
import { isByToolkit, sicknessOf, stageOfEffect, switchOff } from "./effects.mjs";
import { rollDays, stageById } from "./stages.mjs";

/** ARS's reason when it removes an effect whose time is up. */
const RAN_ITS_COURSE = "expired duration";

const timeIsUp = (effect, worldTime) => !effect.disabled && !!effect.start?.time && effect.duration?.value > 0
  && worldTime - effect.start.time >= effect.duration.value;

/** Effects being dealt with now, so ARS's clock and ours don't both run one. */
const running = new Set();

/** Switch the stage off and start whatever follows, with a GM card. */
async function runCourse(effect) {
  if (running.has(effect.uuid)) return;
  running.add(effect.uuid);
  try {
    const actor = effect.parent;
    const stage = stageById(stageOfEffect(effect));
    await switchOff(effect);
    const lines = [];
    const rolls = [];
    if (stage.weeklyCheck) {
      const check = await abilityCheck(actor, "con");
      rolls.push(check.roll);
      if (!check.passed) {
        lines.push(t("Sickness.StillGrave", { total: check.total, score: check.score }));
        lines.push(await startStage(actor, stage, await rollDays(stage.days)));
        return await sicknessCard(actor, lines, rolls);
      }
      lines.push(t("Sickness.TurnedCorner", { total: check.total, score: check.score }));
    }
    if (stage.then) {
      lines.push(t("Sickness.Better"));
      lines.push(await startStage(actor, stageById(stage.then.stage), await rollDays(stage.then.days)));
    } else lines.push(t("Sickness.Recovered"));
    return await sicknessCard(actor, lines, rolls);
  } finally {
    running.delete(effect.uuid);
  }
}

/** updateWorldTime hook: sickness whose time is up runs its course, on any character. */
export async function expireSickness(worldTime) {
  if (!isActiveGM()) return;
  for (const actor of game.actors.filter(a => a.type === "character")) {
    const effect = sicknessOf(actor);
    if (effect && timeIsUp(effect, worldTime)) await runCourse(effect);
  }
}

/** preDeleteActiveEffect hook: when ARS times out a sickness, keep it on the sheet and run its course instead. */
export function keepSickness(effect, options) {
  if (options?.["expiry-reason"] !== RAN_ITS_COURSE || !stageOfEffect(effect)) return;
  if (isActiveGM()) runCourse(effect);
  return false;
}

/** updateActiveEffect hook: the GM switched a sickness back on, so that stage starts over. */
export async function onSicknessSwitchedOn(effect, changes, options) {
  if (!isActiveGM() || isByToolkit(options) || changes.disabled !== false || !stageOfEffect(effect)) return;
  const actor = effect.parent;
  const stage = stageById(stageOfEffect(effect));
  const line = await startStage(actor, stage, await rollDays(stage.days), { restart: true });
  return sicknessCard(actor, [t("Sickness.SwitchedOn"), line]);
}
