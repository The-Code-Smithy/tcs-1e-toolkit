/*
 * Foraging for food. Each character sent to forage rolls d100 against the GM's chance for the
 * climate, terrain and season. A find is a day's meals of foraged food on their sheet, and a second
 * roll says whether it's inedible: inedible food is kept as tainted (only the GM sees it), so the
 * mealtime Wisdom check and the sickness check follow as with any tainted food. Foraging proficiency,
 * read from the sheet, changes the meals found and the inedible chance as the GM set them.
 */
import { t } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { addFoundFood } from "../provisions/found-food.mjs";
import { provisions } from "../provisions/rations.mjs";
import { clampPercent, foodRules } from "./chances.mjs";
import { percentRoll } from "./search.mjs";

const foraging = () => DATA.config.foraging;

/** Foraged food on the sheet: its own stack, keeping and weighing as the GM set under Hunting, foraging and searching settings. */
const FORAGED = weight => ({ found: "foraged", name: foraging().foodName, img: foraging().foodImg, keeps: "foraged", weight });

/** A skill or proficiency on the sheet with foraging in its name. */
const canForage = actor => (actor?.items ?? []).some(item => ["skill", "proficiency"].includes(item.type)
  && new RegExp(foraging().proficiency, "i").test(item.name));

/** One character forages. */
async function forageOne(member, actor, chances, rules) {
  const proficient = canForage(actor);
  const name = `<strong>${member.shortName}</strong>${proficient ? ` (${t("Forage.Proficient")})` : ""}`;
  const find = await percentRoll(chances.find, "Forage.Rolled");
  if (!find.passed) return { lines: [`${name}: ${find.line} ${t("Forage.FoodNone")}`], rolls: [find.die], found: false };
  const meals = proficient && rules.proficientMeals !== null ? rules.proficientMeals : provisions().mealsPerDay;
  const badChance = clampPercent(chances.bad + (proficient ? rules.proficientBad : 0));
  const bad = await percentRoll(badChance, "Forage.InedibleRolled");
  await addFoundFood(actor, FORAGED(rules.weight), meals, bad.passed);
  const result = t(bad.passed ? "Forage.FoodInedible" : "Forage.FoodGood", { n: meals });
  return { lines: [`${name}: ${find.line} ${bad.line} ${result}`], rolls: [find.die, bad.die], found: true };
}

/** Everyone sent to forage tries once. */
export async function forage(entries, chances) {
  const rules = foodRules();
  const lines = [];
  const rolls = [];
  const found = new Set();
  for (const { member, actor } of entries) {
    const one = await forageOne(member, actor, chances, rules);
    lines.push(...one.lines);
    rolls.push(...one.rolls);
    if (one.found) found.add(member.id);
  }
  return { lines, rolls, found };
}
