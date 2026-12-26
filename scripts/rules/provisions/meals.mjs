/*
 * Eating: each member eats a meal from the party's stores or their own (oldest food first) and drinks
 * one full waterskin a meal.
 */
import { getSetting, t } from "../../config.mjs";
import { quantity, updateItems } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { addLog, updateState } from "../../state.mjs";
import { askSicknessCheck } from "../sickness/catching.mjs";
import { mealsOf } from "./packs.mjs";
import { batchesOf, provisions, rationUpdate, rationsOf, takeMeal } from "./rations.mjs";
import { foodSources } from "./sources.mjs";
import { moveSkins, skinCount } from "./water.mjs";

/**
 * One member's food for some meals, from the party's stores first and their own pack last: how many
 * they ate, how many were tainted, and how many came from each holder. Changes go into the running map.
 */
function foodFor(member, meals, changes, shared) {
  const sources = foodSources(member, shared);
  const from = new Map();
  let eaten = 0;
  let tainted = 0;
  for (let i = 0; i < meals; i++) {
    const meal = takeMeal(sources, changes, mealsOf);
    if (!meal) break;
    eaten += 1;
    if (meal.state === "tainted") tainted += 1;
    from.set(meal.from.name, (from.get(meal.from.name) ?? 0) + 1);
  }
  return { eaten, tainted, from };
}

/** Save the running changes, one update per holder. */
async function saveChanges(changes) {
  const byActor = new Map();
  for (const change of changes.values()) {
    const actor = change.item.parent;
    byActor.set(actor, [...(byActor.get(actor) ?? []), rationUpdate(change.item, change.quantity, change.batches)]);
  }
  for (const [actor, updates] of byActor) await updateItems(actor, updates);
}

/**
 * Each member eats some meals (1, or a whole day's worth) and drinks a full waterskin with each. Food
 * comes from the party's carts and pack animals first, then the member's own animals, then their pack;
 * water from their own waterskins. With "Use up items" off, nothing on the sheets changes; the log
 * still says who went short.
 * @param {object[]} members  Party members (describe())
 * @param {number} [meals]
 * @param {{alone?: boolean, shared?: boolean}} [options]  alone: one character eating on their own, from their
 *   sheet; shared: with the party, so they eat from its stores too
 * @returns {Promise<object[]>} What each member ate and drank: {member, eaten, from, drunk}
 */
export async function eat(members, meals = 1, { alone = false, shared = true } = {}) {
  const consume = getSetting("consumeItems");
  const changes = new Map();
  const results = [];
  const ate = [];
  const short = [];
  const tainted = [];
  const thirsty = [];
  for (const { member, actor } of membersWithActors(members)) {
    const food = foodFor(member, meals, changes, shared);
    const drunk = consume ? await moveSkins(actor, "full", "empty", meals) : Math.min(meals, skinCount(actor).full);
    results.push({ member, eaten: food.eaten, from: food.from, drunk });
    const name = member.shortName;
    if (food.eaten) ate.push(name);
    if (food.eaten < meals) short.push(food.eaten ? `${name} (${food.eaten}/${meals})` : name);
    if (food.tainted) tainted.push({ name, actor, n: food.tainted });
    if (drunk < meals) thirsty.push(`${name} (${t("Rations.SkinsShort", { n: meals - drunk })})`);
  }
  if (consume) await saveChanges(changes);
  for (const { actor } of tainted) await askSicknessCheck(actor, "tainted");
  await updateState(state => {
    const who = alone ? { name: members[0]?.shortName } : {};
    const what = t(`Rations.${meals === 1 ? "LogMeal" : "LogDay"}${alone ? "One" : ""}`, { n: meals, ...who });
    if (ate.length) addLog(state, alone ? `${what}.` : `${what}: ${ate.join(", ")}.`);
    if (short.length) addLog(state, t("Rations.LogShort", { names: short.join(", ") }), { kind: "warn" });
    if (thirsty.length) addLog(state, t("Rations.LogThirsty", { names: thirsty.join(", ") }), { kind: "warn" });
    if (tainted.length) addLog(state, t("Rations.LogTainted", { names: tainted.map(e => `${e.name} (${e.n})`).join(", ") }), { kind: "warn" });
  });
  return results;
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
