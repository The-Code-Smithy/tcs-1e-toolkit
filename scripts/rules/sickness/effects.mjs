/*
 * Food sickness on the character sheet: one ARS effect per character that carries the penalties.
 * When it runs its course it is switched off, not removed, so the GM can switch it on again.
 */
import { secondsPerDay } from "../../clock.mjs";
import { MODULE, t } from "../../config.mjs";
import { rankOf, sickness, stageById } from "./stages.mjs";

const FLAG = "sickness";

const MOVE = "system.mods.move";

const add = (key, value) => ({ key, value, type: "add", phase: "initial", priority: null });

/** Update option on the toolkit's own changes, so hooks can tell them from the GM's clicks. */
export const BY_TOOLKIT = { [MODULE]: true };
export const isByToolkit = options => !!options?.[MODULE];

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

/** The movement change that leaves the character moving at a fraction of their healthy movement. */
function moveChange(actor, fraction, current) {
  const ours = current && !current.disabled ? Number(current.system.changes.find(c => c.key === MOVE)?.value) || 0 : 0;
  const healthy = (Number(actor.movement) || 0) - ours;
  return Math.floor(healthy * fraction) - healthy;
}

function changesFor(actor, stage, current) {
  const changes = [];
  if (stage.attack) changes.push(add("system.mods.attack.value", stage.attack));
  if (stage.damage) changes.push(add("system.mods.damage.value", stage.damage));
  if (stage.move != null) changes.push(add(MOVE, moveChange(actor, stage.move, current)));
  return changes;
}

async function halveHp(actor) {
  const { value, max } = actor.system.attributes.hp;
  const half = Math.floor(Number(max) / 2);
  if (Number(value) > half) await actor.update({ "system.attributes.hp.value": half });
}

/**
 * Put a stage of sickness on a character for some days, starting now. The character's one sickness
 * effect is reused (switched on) or made. A milder stage doesn't replace a worse or equal one that
 * is on, unless restart is set.
 * @returns {Promise<boolean>} Whether the stage was put on
 */
export async function applyStage(actor, stageId, days, { restart = false } = {}) {
  const current = sicknessOf(actor);
  if (!restart && current && !current.disabled && rankOf(stageOfEffect(current)) >= rankOf(stageId)) return false;
  const stage = stageById(stageId);
  const data = {
    name: t("Sickness.EffectName", { stage: stageName(stageId) }),
    img: sickness().icon,
    description: penaltiesOf(stage),
    disabled: false,
    system: { changes: changesFor(actor, stage, current) },
    duration: { value: days * secondsPerDay(), units: "seconds" },
    start: { time: game.time.worldTime },
    flags: { [MODULE]: { [FLAG]: { stage: stageId } } }
  };
  if (current) await current.update(data, BY_TOOLKIT);
  else await actor.createEmbeddedDocuments("ActiveEffect", [data]);
  if (stage.halfHp) await halveHp(actor);
  return true;
}

/** The stage has run its course: switch it off and leave it on the sheet. */
export const switchOff = effect => effect.update({ disabled: true }, BY_TOOLKIT);
