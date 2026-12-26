/*
 * Food condition: the GM sets how many meals in a character's ration stack are fresh, tainted or
 * spoiled (bad stew at the inn, a looted larder), and whether it keeps like standard or iron rations.
 * The oldest meals go bad first and keep their packing dates, so they carry on spoiling as before.
 */
import { dayOf } from "../../clock.mjs";
import { MODULE, t } from "../../config.mjs";
import { quantity } from "../../items.mjs";
import { chosenKeeps, keepsField } from "./packs.mjs";
import { batchesOf, keepsOf, mealsIn, mergeSameBatches, rationUpdate } from "./rations.mjs";

/** Worst first: the oldest meals take these states. */
const STATES = ["spoiled", "tainted", "fresh"];

const LABELS = { fresh: "Rations.MealsFresh", tainted: "Rations.MealsTainted", spoiled: "Rations.MealsSpoiled" };

/** Each meal's packing time, oldest first, grown or cut to a new total (new meals are packed now, newest are cut). */
function mealTimes(batches, total, now) {
  const times = batches.flatMap(batch => Array(batch.n).fill(batch.t)).sort((a, b) => a - b);
  while (times.length < total) times.push(now);
  return times.slice(0, total);
}

/**
 * Batches holding the given number of meals in each state.
 * @param {object[]} batches   The stack's batches now
 * @param {{fresh: number, tainted: number, spoiled: number}} counts
 */
export function batchesWith(batches, counts, now = game.time.worldTime) {
  const today = dayOf(now);
  const total = STATES.reduce((sum, state) => sum + counts[state], 0);
  const times = mealTimes(batches, total, now);
  const states = STATES.flatMap(state => Array(counts[state]).fill(state));
  return mergeSameBatches(times.map((time, i) => ({ t: time, n: 1, state: states[i], checked: today })));
}

const wholeNumber = value => Math.max(0, Math.floor(Number(value) || 0));

/** GM: set the stack's meals by condition, and which keeping rule it follows. The quantity becomes the total. */
export async function editCondition(item) {
  const batches = batchesOf(item);
  const field = state => `<div class="form-group"><label>${t(LABELS[state])}</label>
    <input type="number" name="${state}" min="0" step="1" value="${mealsIn(batches, state)}"></div>`;
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Rations.ConditionTitle", { name: item.name }) },
    content: `<p class="hint">${t("Rations.ConditionHint", { n: quantity(item) })}</p>${[...STATES].reverse().map(field).join("")}${keepsField(keepsOf(item))}`,
    ok: { label: t("Rations.PackSave") }
  });
  if (!data) return;
  const counts = Object.fromEntries(STATES.map(state => [state, wholeNumber(data[state])]));
  const updated = batchesWith(batches, counts);
  await item.update({
    ...rationUpdate(item, updated.reduce((sum, batch) => sum + batch.n, 0), updated),
    [`flags.${MODULE}.keeps`]: chosenKeeps(data)
  });
}
