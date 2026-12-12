/* Eating: each member eats from their rations, oldest first, and drinks with every meal. */
import { getSetting, t } from "../../config.mjs";
import { quantity, updateItems } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { addLog, updateState } from "../../state.mjs";
import { batchesOf, provisions, rationUpdate, rationsOf, takeMeal } from "./rations.mjs";
import { drink, pintsPerMeal, waterUpdate } from "./water.mjs";

/** One member's meals: what they ate and drank, and the item updates that go with it. */
function mealsFor(member, actor, meals) {
  const food = new Map();
  const water = new Map();
  let eaten = 0;
  let tainted = 0;
  let missingWater = 0;
  for (let i = 0; i < meals; i++) {
    const state = takeMeal(actor, food);
    if (state) eaten += 1;
    if (state === "tainted") tainted += 1;
    missingWater += drink(actor, pintsPerMeal(member), water);
  }
  const updates = [
    ...[...food.values()].map(c => rationUpdate(c.item, c.quantity, c.batches)),
    ...[...water.values()].map(c => waterUpdate(c.item, c.water))
  ];
  return { eaten, tainted, missingWater, updates };
}

/**
 * Each member eats some meals (1, or a whole day's worth) and drinks with each meal.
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
    const result = mealsFor(member, actor, meals);
    const name = member.shortName;
    if (result.eaten) ate.push(name);
    if (result.eaten < meals) short.push(result.eaten ? `${name} (${result.eaten}/${meals})` : name);
    if (result.tainted) tainted.push(`${name} (${result.tainted})`);
    if (result.missingWater) thirsty.push(`${name} (${t("Rations.PintsShort", { n: result.missingWater })})`);
    if (consume) await updateItems(actor, result.updates);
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
