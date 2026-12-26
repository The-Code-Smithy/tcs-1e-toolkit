/*
 * Eating bad food. The player rolls the Constitution check to shake it off: the GM gets a notice
 * saying what to ask for and which rolls pass, and clicks Passed or Failed. On a fail the toolkit
 * rolls how bad it gets and for how long, puts the effect on the sheet, and explains it to the GM on
 * a GM-only card.
 */
import { postCard } from "../../chat.mjs";
import { t } from "../../config.mjs";
import { raiseNotice, registerNotice } from "../../notices.mjs";
import { abilityCheck, abilityScore, HIGHEST_SCORE } from "../ability-check.mjs";
import { applyStage, penaltiesOf, stageName } from "./effects.mjs";
import { rollDays, rollSeverity, sickness } from "./stages.mjs";

const ICON = "fa-solid fa-face-dizzy";

const dayCount = n => (n === 1 ? t("Sickness.OneDay") : t("Sickness.Days", { n }));

/** Post a GM-only sickness card about one character. */
export const sicknessCard = (actor, lines, rolls = []) => postCard({
  title: t("Sickness.Title", { name: actor.name }),
  body: lines.map(line => `<p>${line}</p>`).join(""),
  rolls,
  secret: true,
  icon: ICON
});

/** A stage put on (or not, if they are already worse off), as a card line. */
export async function startStage(actor, stage, days, options) {
  const applied = await applyStage(actor, stage.id, days, options);
  return applied
    ? t("Sickness.Applied", { stage: stageName(stage.id), days: dayCount(days), penalties: penaltiesOf(stage) })
    : t("Sickness.AlreadyWorse");
}

const SICKNESS_CHECK = "sicknessCheck";

/** The highest d20 roll that passes: the score (18 at most) less the food's modifier; a natural 19 or 20 always fails. */
const highestPass = (actor, food) =>
  Math.min(Math.min(abilityScore(actor, "con"), HIGHEST_SCORE) - sickness().checkMod[food], HIGHEST_SCORE);

/** Which d20 rolls pass and which fail, in words. */
function passRange(actor, food) {
  const high = highestPass(actor, food);
  return high >= 1 ? t("Sickness.Range", { high, low: high + 1 }) : t("Sickness.CantPass");
}

/**
 * A character has eaten tainted or spoiled food: the GM asks the player for a Constitution check.
 * @param {Actor} actor
 * @param {"tainted"|"spoiled"} food
 */
export function askSicknessCheck(actor, food) {
  const words = { name: actor.name, food: t(`Sickness.Food.${food}`), range: passRange(actor, food) };
  return raiseNotice({
    kind: SICKNESS_CHECK,
    title: t("Sickness.Title", { name: actor.name }),
    text: t("Sickness.AskCheck", words),
    choices: [
      { value: "passed", label: t("Sickness.PassedButton"), icon: "fa-check" },
      { value: "failed", label: t("Sickness.FailedButton"), icon: "fa-xmark" }
    ],
    data: { actorId: actor.id, food }
  });
}

/** The GM clicked how the player's roll went. */
async function settleSicknessCheck({ actorId, food }, choice) {
  const actor = game.actors.get(actorId);
  if (!actor) return;
  const { noMealChance } = sickness();
  const passed = choice === "passed";
  const rolls = [];
  const lines = [t("Sickness.Ate", { food: t(`Sickness.Food.${food}`) }), t(passed ? "Sickness.PlayerPassed" : "Sickness.PlayerFailed")];
  if (passed) {
    lines.push(t("Sickness.Fine"));
    if (food === "spoiled" && CONFIG.Dice.randomUniform() * 100 < noMealChance) lines.push(t("Sickness.NoMeal"));
  } else {
    const severity = await rollSeverity(actor, food);
    rolls.push(severity.roll);
    lines.push(t("Sickness.Severity", { total: severity.roll.total, stage: stageName(severity.stage.id) }));
    lines.push(await startStage(actor, severity.stage, await rollDays(severity.stage.days)));
  }
  return sicknessCard(actor, lines, rolls);
}

export const registerSicknessCheck = () => registerNotice(SICKNESS_CHECK, settleSicknessCheck);

/** A secret Wisdom check: does the character notice that their food has turned? */
export const noticesTaint = async actor => (await abilityCheck(actor, "wis")).passed;
