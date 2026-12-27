/*
 * Eating: each member eats a meal from the party's stores or their own (oldest food first) and drinks
 * one full waterskin a meal (drinking.mjs). Before a meal that has turned, they get a secret Wisdom check: if they
 * notice, that meal and its water wait for the player to decide (the GM gets a notice) and the rest of
 * their meals come from good food.
 */
import { getSetting, t } from "../../config.mjs";
import { quantity, updateItems } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { addLog, updateState } from "../../state.mjs";
import { askSicknessCheck } from "../sickness/catching.mjs";
import { noticedTaint, smellsOff } from "../sickness/noticing.mjs";
import { mealsOf } from "./packs.mjs";
import { batchesOf, eatMeal, nextMeal, provisions, rationUpdate, rationsOf } from "./rations.mjs";
import { foodSources } from "./sources.mjs";
import { drinkWater } from "./drinking.mjs";

/**
 * One member's food for some meals, from the party's stores first and their own pack last: how many
 * they ate, how many were tainted, how many came from each holder, and the meal they noticed had
 * turned (left for the player to decide). Changes go into the running map.
 */
async function foodFor(member, actor, meals, changes, shared) {
  const sources = foodSources(member, shared);
  const from = new Map();
  let eaten = 0;
  let tainted = 0;
  let noticed = null;
  for (let i = 0; i < meals; i++) {
    const meal = nextMeal(sources, changes, mealsOf, { tainted: !noticed });
    if (!meal) break;
    if (meal.batch.state === "tainted" && await smellsOff(actor)) {
      noticed = { item: meal.item, packed: meal.batch.t };
      continue;
    }
    eatMeal(meal, changes);
    eaten += 1;
    if (meal.batch.state === "tainted") tainted += 1;
    const holder = meal.item.parent.name;
    from.set(holder, (from.get(holder) ?? 0) + 1);
  }
  return { eaten, tainted, from, noticed };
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
 * @returns {Promise<object[]>} What each member ate and drank: {member, eaten, waiting, from, drunk, waterWaiting};
 *   waiting is 1 when a meal they noticed had turned waits for the player to decide, waterWaiting the same
 *   for a drink of tainted water
 */
export async function eat(members, meals = 1, { alone = false, shared = true } = {}) {
  const consume = getSetting("consumeItems");
  const changes = new Map();
  const results = [];
  const ate = [];
  const short = [];
  const tainted = [];
  const thirsty = [];
  const noticed = [];
  for (const { member, actor } of membersWithActors(members)) {
    const food = await foodFor(member, actor, meals, changes, shared);
    const waiting = food.noticed ? 1 : 0;
    if (food.noticed) noticed.push({ actor, ...food.noticed });
    // The water for a meal waiting on the player's decision waits with it
    const drinks = meals - waiting;
    const { drunk, waiting: waterWaiting } = await drinkWater(actor, drinks, consume);
    results.push({ member, eaten: food.eaten, waiting, from: food.from, drunk, waterWaiting });
    const name = member.shortName;
    if (food.eaten) ate.push(name);
    if (food.eaten + waiting < meals) short.push(food.eaten ? `${name} (${food.eaten}/${meals})` : name);
    if (food.tainted) tainted.push({ name, actor, n: food.tainted });
    if (drunk + waterWaiting < drinks) thirsty.push(`${name} (${t("Rations.SkinsShort", { n: drinks - drunk - waterWaiting })})`);
  }
  if (consume) await saveChanges(changes);
  for (const { actor } of tainted) await askSicknessCheck(actor, "tainted");
  for (const { actor, item, packed } of noticed) await noticedTaint(actor, item, packed);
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
