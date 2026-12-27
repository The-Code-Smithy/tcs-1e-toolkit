/*
 * Foraging for food. The GM picks who forages; each rolls d100 against the GM's chance for the
 * climate, terrain and season. A find is a day's meals of foraged food on their sheet, and a second
 * roll says whether it's inedible: inedible food is kept as tainted (only the GM sees it), so the
 * mealtime Wisdom check and the sickness check follow as with any tainted food. Foraging proficiency,
 * read from the sheet, changes the meals found and the inedible chance as the GM set them.
 */
import { MODULE, t } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { PROVISIONS_TYPE, quantity } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { batchesOf, freshBatch, provisions, rationUpdate } from "../provisions/rations.mjs";
import { clampPercent, foodRules } from "./chances.mjs";
import { chancesHere, percentRoll, searchCard, whereNow } from "./search.mjs";

const foraging = () => DATA.config.foraging;

/** A skill or proficiency on the sheet with foraging in its name. */
export const canForage = actor => (actor?.items ?? []).some(item => ["skill", "proficiency"].includes(item.type)
  && new RegExp(foraging().proficiency, "i").test(item.name));

/** The character's stack of foraged food, if they have one. */
const foragedStackOf = actor => actor.items.find(item => item.getFlag(MODULE, "keeps") === "foraged"
  && item.getFlag(MODULE, "food"));

/** Put meals of foraged food on the sheet as a new batch: fresh, or tainted if it's inedible. */
async function addForagedFood(actor, meals, inedible) {
  const batch = { ...freshBatch(meals), state: inedible ? "tainted" : "fresh" };
  const stack = foragedStackOf(actor);
  if (stack) return stack.update(rationUpdate(stack, quantity(stack) + meals, [...batchesOf(stack), batch]));
  return actor.createEmbeddedDocuments("Item", [foundry.utils.expandObject({
    name: foraging().foodName,
    type: "item",
    img: foraging().foodImg,
    ...PROVISIONS_TYPE,
    "system.quantity": meals,
    "system.weight": 0,
    [`flags.${MODULE}.food`]: true,
    [`flags.${MODULE}.keeps`]: "foraged",
    [`flags.${MODULE}.batches`]: [batch]
  })]);
}

/** One character forages: the card lines, dice and log words for them. */
async function forageOne(member, actor, chances, rules) {
  const proficient = canForage(actor);
  const name = member.shortName;
  const find = await percentRoll(chances.find, "Forage.Rolled");
  const lines = [`<strong>${name}</strong>${proficient ? ` (${t("Forage.Proficient")})` : ""}: ${find.line}`];
  if (!find.passed) {
    lines.push(t("Forage.FoodNone"));
    return { lines, rolls: [find.die], result: t("Forage.LogNone", { name }) };
  }
  const meals = proficient && rules.proficientMeals !== null ? rules.proficientMeals : provisions().mealsPerDay;
  const badChance = clampPercent(chances.bad + (proficient ? rules.proficientBad : 0));
  const bad = await percentRoll(badChance, "Forage.InedibleRolled");
  await addForagedFood(actor, meals, bad.passed);
  lines.push(bad.line, t(bad.passed ? "Forage.FoodInedible" : "Forage.FoodGood", { n: meals }));
  return { lines, rolls: [find.die, bad.die], result: t(bad.passed ? "Forage.LogInedible" : "Forage.LogFound", { name, n: meals }) };
}

/**
 * The picked characters forage for food.
 * @param {object[]} members  Party members (describe())
 */
export async function forageFood(members) {
  if (!members.length) return ui.notifications.warn(t("Checks.PickSomeone"));
  const where = whereNow();
  const chances = chancesHere("food", where);
  if (!chances) return;
  const rules = foodRules();
  const lines = [where.label];
  const rolls = [];
  const results = [];
  for (const { member, actor } of membersWithActors(members)) {
    const one = await forageOne(member, actor, chances, rules);
    lines.push(...one.lines);
    rolls.push(...one.rolls);
    results.push(one.result);
  }
  const title = t("Forage.FoodTitle");
  await searchCard("food", { title, lines, rolls, logLine: `${title}: ${results.join(", ")}` });
}
