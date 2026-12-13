/*
 * Eating bad food. The toolkit rolls in secret: a Constitution check to shake it off, then how bad
 * it gets. The GM gets the whole story on a GM-only card; the sheet gets the effect.
 */
import { postCard } from "../../chat.mjs";
import { t } from "../../config.mjs";
import { signed } from "../../format.mjs";
import { abilityCheck } from "../ability-check.mjs";
import { applyStage, penaltiesOf, stageName } from "./effects.mjs";
import { rollDays, rollSeverity, sickness } from "./stages.mjs";

const ICON = "fa-solid fa-face-dizzy";

const dayCount = n => (n === 1 ? t("Sickness.OneDay") : t("Sickness.Days", { n }));

const checkLine = check => t("Sickness.Check", {
  score: check.score, total: check.total, mod: signed(check.mod),
  result: t(check.passed ? "Sickness.Passed" : "Sickness.Failed")
});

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

/**
 * A character has eaten tainted or spoiled food.
 * @param {Actor} actor
 * @param {"tainted"|"spoiled"} food
 */
export async function eatBadFood(actor, food) {
  const { checkMod, noMealChance } = sickness();
  const check = await abilityCheck(actor, "con", checkMod[food]);
  const rolls = [check.roll];
  const lines = [t("Sickness.Ate", { food: t(`Sickness.Food.${food}`) }), checkLine(check)];
  if (check.passed) {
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

/** A secret Wisdom check: does the character notice that their food has turned? */
export const noticesTaint = async actor => (await abilityCheck(actor, "wis")).passed;
