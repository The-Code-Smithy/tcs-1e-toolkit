/*
 * Ration packs: a day's (or a week's) rations, bought as one item, open into meals when a character
 * gets them. The GM marks an item as a pack from its sheet; locked compendium items are listed in
 * config (packSources) by compendium ID instead.
 */
import { MODULE, t } from "../../config.mjs";
import { quantity } from "../../items.mjs";
import { batchesOf, freshBatch, provisions } from "./rations.mjs";

const round2 = n => Math.round(n * 100) / 100;
const perMeal = (value, meals) => round2((Number(value) || 0) / meals);

/** The pack setting the GM put on an item: {meals, as}, or null. */
export function packOf(item) {
  const pack = item.getFlag(MODULE, "pack");
  return pack?.meals > 0 ? pack : null;
}

/**
 * A pack listed in config by the compendium item it came from. Food we already track (opened meals,
 * older stacks) is left alone, so meals handed from one character to another are not opened again.
 */
export function sourcePackOf(item) {
  if (item.getFlag(MODULE, "food") || item.getFlag(MODULE, "batches")) return null;
  const sources = provisions().packSources ?? {};
  for (const uuid of [item.system?.sourceUuid, item._stats?.compendiumSource]) {
    const pack = uuid && sources[uuid];
    if (pack?.meals > 0) return pack;
  }
  return null;
}

/** "Rations (Standard, 1 Day)" → "Rations (Standard)"; only a suggestion the GM can change. */
const suggestedName = name => name
  .replace(/,\s*\d+\s*(day|week|month)s?\s*\)/i, ")")
  .replace(/\s*\(\s*\d+\s*(day|week|month)s?\s*\)/i, "")
  .trim();

// ARS updates a new item straight after creating it, which fires our hooks twice: open each pack once
const opening = new Set();
export const isOpening = item => opening.has(item.uuid);

/** Turn a pack a character was just given into meals. */
export async function openPack(item, pack) {
  if (isOpening(item)) return;
  opening.add(item.uuid);
  try {
    await openIntoMeals(item, pack);
  } finally {
    opening.delete(item.uuid);
  }
}

/**
 * Joins a stack of the same meals the character already carries, else becomes that stack itself.
 * Weight and cost are shared out per meal.
 */
async function openIntoMeals(item, pack) {
  const actor = item.parent;
  const meals = quantity(item) * pack.meals;
  if (!meals) return;
  const name = pack.as?.trim() || suggestedName(item.name);
  const weight = perMeal(item.system.weight, pack.meals);
  // Only join a stack whose meals weigh the same, so old day-sized rations don't absorb new meals
  const stack = actor.items.find(other => other.id !== item.id && other.name === name && !packOf(other)
    && round2(Number(other.system.weight) || 0) === weight);
  if (stack) {
    // Delete the pack first: if the game is open twice as the GM, only one copy's delete succeeds,
    // so the meals are added once
    try {
      await item.delete();
    } catch {
      return;
    }
    await stack.update({
      "system.quantity": quantity(stack) + meals,
      [`flags.${MODULE}.batches`]: [...batchesOf(stack), freshBatch(meals)],
      [`flags.${MODULE}.food`]: true
    });
  } else {
    await item.update({
      name,
      "system.quantity": meals,
      "system.weight": weight,
      "system.cost.value": perMeal(item.system.cost?.value, pack.meals),
      [`flags.${MODULE}.pack`]: new foundry.data.operators.ForcedDeletion(),
      [`flags.${MODULE}.food`]: true,
      [`flags.${MODULE}.batches`]: [freshBatch(meals)]
    });
  }
  ui.notifications.info(t("Rations.Opened", { actor: actor.name, n: meals, name }));
}

/** GM: mark an item as a ration pack (or not). From the item sheet's header menu. */
export async function editPack(item) {
  const pack = item.getFlag(MODULE, "pack") ?? {};
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Rations.PackTitle", { name: item.name }) },
    content: `<p class="hint">${t("Rations.PackHint")}</p>
      <div class="form-group"><label>${t("Rations.PackMeals")}</label>
        <input type="number" name="meals" min="0" step="1" value="${pack.meals ?? provisions().mealsPerDay}"></div>
      <div class="form-group"><label>${t("Rations.PackAs")}</label>
        <input type="text" name="as" value="${foundry.utils.escapeHTML(pack.as ?? suggestedName(item.name))}"></div>
      <p class="hint">${t("Rations.PackWeight")}</p>`,
    ok: { label: t("Rations.PackSave") }
  });
  if (!data) return;
  const meals = Math.max(0, Math.floor(Number(data.meals) || 0));
  if (!meals) return item.unsetFlag(MODULE, "pack");
  await item.setFlag(MODULE, "pack", { meals, as: String(data.as ?? "").trim() });
}

/** Header menu entry on item sheets, for the GM. */
export function packHeaderControl(app, controls) {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item) || item.type === "spell") return;
  controls.push({
    icon: "fa-solid fa-box-open",
    label: "TCS1E.Rations.PackMenu",
    action: "tcs1eRationPack",
    onClick: () => editPack(item)
  });
}
