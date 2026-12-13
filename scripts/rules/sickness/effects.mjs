/*
 * Food sickness on the character sheet: an ARS effect that carries the penalties and runs out by
 * itself as game days pass (ARS removes effects whose time is up).
 */
import { secondsPerDay } from "../../clock.mjs";
import { MODULE, t } from "../../config.mjs";
import { rankOf, sickness, stageById } from "./stages.mjs";

const FLAG = "sickness";

const add = (key, value) => ({ key, value, type: "add", phase: "initial", priority: null });

/** The food sickness on a character, if any. */
export const sicknessOf = actor => actor.effects.find(effect => effect.getFlag(MODULE, FLAG));

/** Which stage an effect is, if it is food sickness. */
export const stageOfEffect = effect => effect.getFlag(MODULE, FLAG)?.stage;

export const stageName = id => t(`Sickness.Stage.${id}`);

/** The stage's penalties in words: "−2 to hit, −2 damage, half movement". */
export function penaltiesOf(stage) {
  const parts = [];
  if (stage.attack) parts.push(t("Sickness.Attack", { n: stage.attack }));
  if (stage.damage) parts.push(t("Sickness.Damage", { n: stage.damage }));
  if (stage.move === 0) parts.push(t("Sickness.Bedridden"));
  else if (stage.move != null) parts.push(t("Sickness.SlowMove"));
  if (stage.halfHp) parts.push(t("Sickness.HalfHp"));
  if (stage.weeklyCheck) parts.push(t("Sickness.NeedsCure"));
  return parts.join(", ");
}

/** The movement change that leaves the character moving at a fraction of what they move now. */
function moveChange(actor, fraction) {
  const now = Number(actor.movement) || 0;
  return Math.floor(now * fraction) - now;
}

function changesFor(actor, stage) {
  const changes = [];
  if (stage.attack) changes.push(add("system.mods.attack.value", stage.attack));
  if (stage.damage) changes.push(add("system.mods.damage.value", stage.damage));
  if (stage.move != null) changes.push(add("system.mods.move", moveChange(actor, stage.move)));
  return changes;
}

async function halveHp(actor) {
  const { value, max } = actor.system.attributes.hp;
  const half = Math.floor(Number(max) / 2);
  if (Number(value) > half) await actor.update({ "system.attributes.hp.value": half });
}

/**
 * Put a stage of sickness on a character for some days. It replaces a milder sickness; a worse
 * or equal one already there stays as it is.
 * @returns {Promise<boolean>} Whether the stage was put on
 */
export async function applyStage(actor, stageId, days) {
  const current = sicknessOf(actor);
  if (current && rankOf(stageOfEffect(current)) >= rankOf(stageId)) return false;
  // Replaced, not run its course: deleting it this way starts no next stage
  if (current) await current.delete();
  const stage = stageById(stageId);
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: t("Sickness.EffectName", { stage: stageName(stageId) }),
    img: sickness().icon,
    description: penaltiesOf(stage),
    system: { changes: changesFor(actor, stage) },
    duration: { value: days * secondsPerDay(), units: "seconds" },
    start: { time: game.time.worldTime },
    flags: { [MODULE]: { [FLAG]: { stage: stageId } } }
  }]);
  if (stage.halfHp) await halveHp(actor);
  return true;
}
