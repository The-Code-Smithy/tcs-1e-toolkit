/* Eating: each member eats from their rations, oldest first, and drinks one full waterskin a meal. */
import { getSetting, t } from "../../config.mjs";
import { quantity, updateItems } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { addLog, updateState } from "../../state.mjs";
import { eatBadFood } from "../sickness/catching.mjs";
import { batchesOf, provisions, rationUpdate, rationsOf, takeMeal } from "./rations.mjs";
import { moveSkins, skinCount } from "./water.mjs";

/** One member's food for some meals: how many they ate, how many were tainted, and the item updates. */
function foodFor(actor, meals) {
  const changes = new Map();
  let eaten = 0;
  let tainted = 0;
  for (let i = 0; i < meals; i++) {
    const state = takeMeal(actor, changes);
    if (state) eaten += 1;
    if (state === "tainted") tainted += 1;
  }
  const updates = [...changes.values()].map(c => rationUpdate(c.item, c.quantity, c.batches));
  return { eaten, tainted, updates };
}

/**
 * Each member eats some meals (1, or a whole day's worth) and drinks a full waterskin with each.
 * With "Use up items" off, nothing on the sheets changes; the log still says who went short.
 * @param {object[]} members  Party members (describe())
 * @param {number} [meals]
 */
export async function eat(members, meals = 1) {
  const consume = getSetting("consumeItems");
  const ate = [];
  const short = [];
  const tainted = [];
  const thirsty = [];
  for (const { member, actor } of membersWithActors(members)) {
    const food = foodFor(actor, meals);
    const drunk = consume ? await moveSkins(actor, "full", "empty", meals) : Math.min(meals, skinCount(actor).full);
    if (consume) await updateItems(actor, food.updates);
    const name = member.shortName;
    if (food.eaten) ate.push(name);
    if (food.eaten < meals) short.push(food.eaten ? `${name} (${food.eaten}/${meals})` : name);
    if (food.tainted) {
      tainted.push(`${name} (${food.tainted})`);
      await eatBadFood(actor, "tainted");
    }
    if (drunk < meals) thirsty.push(`${name} (${t("Rations.SkinsShort", { n: meals - drunk })})`);
  }
  await updateState(state => {
    const what = meals === 1 ? t("Rations.LogMeal") : t("Rations.LogDay", { n: meals });
    if (ate.length) addLog(state, `${what}: ${ate.join(", ")}.`);
    if (short.length) addLog(state, t("Rations.LogShort", { names: short.join(", ") }), { kind: "warn" });
    if (thirsty.length) addLog(state, t("Rations.LogThirsty", { names: thirsty.join(", ") }), { kind: "warn" });
    if (tainted.length) addLog(state, t("Rations.LogTainted", { names: tainted.join(", ") }), { kind: "warn" });
  });
}

/** Rations used to be counted in days; now each one is a meal. Multiply every character's rations once. */
export async function convertToMeals() {
  const perDay = provisions().mealsPerDay;
  for (const actor of game.actors.filter(a => a.type === "character")) {
    const updates = rationsOf(actor).filter(item => quantity(item) > 0).map(item =>
      rationUpdate(item, quantity(item) * perDay, batchesOf(item).map(b => ({ ...b, n: b.n * perDay }))));
    await updateItems(actor, updates);
  }
  await updateState(state => {
    state.rationsInMeals = true;
    addLog(state, t("Rations.LogConverted", { n: perDay }));
  });
}
