/*
 * Packs: a day's rations or a day's water, bought as one item, open up when a character gets them:
 * food into meals, water into full waterskins. The GM marks an item as a pack from its sheet; locked
 * compendium items are listed in config (packSources) by compendium ID instead, and a single new
 * waterskin simply arrives full.
 */
import { MODULE, t } from "../../config.mjs";
import { PROVISIONS_TYPE, quantity, twoPlaces } from "../../items.mjs";
import { KEEPS, batchesOf, freshBatch, keepsOf, provisions, rationsOf } from "./rations.mjs";
import { fullSkins, isWaterskin, skinData } from "./water.mjs";

const share = (value, count) => twoPlaces((Number(value) || 0) / count);

/** The pack setting the GM put on an item: {meals, as, kind}, or null. */
export function packOf(item) {
  const pack = item.getFlag(MODULE, "pack");
  return pack?.meals > 0 ? pack : null;
}

/**
 * A pack an item counts as when it first arrives, without the GM having marked it: a compendium
 * item listed in config, or a plain waterskin (one full skin). Food and water the toolkit already
 * tracks is left alone, so meals and skins handed between characters are not opened again.
 */
export function arrivalPackOf(item) {
  if (["food", "batches", "skin"].some(key => item.getFlag(MODULE, key))) return null;
  return configuredPack(item) ?? (isWaterskin(item) ? { meals: 1, kind: "water" } : null);
}

/** An actor's rations counted in meals: a pack not yet opened is counted in days, so it is left out. */
export const mealsOf = actor => rationsOf(actor).filter(item => !packOf(item) && !arrivalPackOf(item));

/** The last part of a uuid: the item's own id. */
const idOf = uuid => (typeof uuid === "string" ? uuid.split(".").pop() : null);

/** How many hands an item may have passed through on its way here (pack, NPC, loot pile, PC). */
const MAX_HOPS = 5;

/**
 * The configured pack an item came from. ARS records where each copy came from in
 * system.sourceUuid, but not always as the full compendium uuid: contents unpacked from an
 * equipment pack are recorded as "Item.<id>", and loot taken from an NPC points at the NPC's copy.
 * So the item is followed back, copy by copy, and matched on the compendium item's id.
 */
function configuredPack(item) {
  const byId = new Map(Object.entries(provisions().packSources ?? {})
    .filter(([, pack]) => pack?.meals > 0)
    .map(([uuid, pack]) => [idOf(uuid), pack]));
  let current = item;
  for (let hop = 0; current && hop < MAX_HOPS; hop++) {
    for (const uuid of [current.system?.sourceUuid, current._stats?.compendiumSource]) {
      const pack = byId.get(idOf(uuid));
      if (pack) return pack;
    }
    const from = current.system?.sourceUuid;
    current = from ? fromUuidSync(from, { strict: false }) : null;
  }
  return null;
}

/** "Rations (Standard, 1 Day)" → "Rations (Standard)"; only a suggestion the GM can change. */
const suggestedName = (name, kind) => (kind === "water" ? provisions().water.fullName : name
  .replace(/,\s*\d+\s*(day|week|month)s?\s*\)/i, ")")
  .replace(/\s*\(\s*\d+\s*(day|week|month)s?\s*\)/i, "")
  .trim());

// ARS updates a new item straight after creating it, which fires our hooks twice: open each pack once
const opening = new Set();
export const isOpening = item => opening.has(item.uuid);

/** Open a pack a character was just given. */
export async function openPack(item, pack) {
  if (isOpening(item)) return;
  opening.add(item.uuid);
  try {
    await openInto(item, pack);
  } finally {
    opening.delete(item.uuid);
  }
}

/** The keeping rule a pack's meals follow: the one set on the pack, else the item's own. */
const keepsFor = (item, pack) => (KEEPS.includes(pack.keeps) ? pack.keeps : keepsOf(item));

/** The form field choosing which keeping rule food follows, named "keeps". */
export function keepsField(chosen) {
  const option = value => `<option value="${value}"${value === chosen ? " selected" : ""}>${
    t(`Rations.Keeps${value === "iron" ? "Iron" : "Standard"}`, { days: provisions().spoilage[value].keepsDays })}</option>`;
  return `<div class="form-group"><label>${t("Rations.PackKeeps")}</label>
    <select name="keeps">${KEEPS.map(option).join("")}</select></div>`;
}

/** The keeping rule chosen in a form, standard if none. */
export const chosenKeeps = data => (KEEPS.includes(data.keeps) ? data.keeps : "standard");

/** What a pack opens into: food or water. Each knows its stack to join and the data for one unit. */
const CONTENTS = {
  food: {
    findStack: (actor, name, unit) => actor.items.find(other => other.name === name && !packOf(other)
      && twoPlaces(other.system.weight) === unit["system.weight"] && keepsOf(other) === unit[`flags.${MODULE}.keeps`]),
    unitData: (item, pack) => ({
      "system.weight": share(item.system.weight, pack.meals),
      [`flags.${MODULE}.food`]: true,
      [`flags.${MODULE}.keeps`]: keepsFor(item, pack)
    }),
    addTo: (stack, count) => ({ [`flags.${MODULE}.batches`]: [...batchesOf(stack), freshBatch(count)], [`flags.${MODULE}.food`]: true }),
    start: count => ({ [`flags.${MODULE}.batches`]: [freshBatch(count)] }),
    message: (actor, count, name) => t("Rations.Opened", { actor: actor.name, n: count, name })
  },
  water: {
    findStack: actor => fullSkins(actor, false).find(other => other.getFlag(MODULE, "skin")),
    unitData: (item, pack) => skinData("full", share(item.system.weight, pack.meals)),
    addTo: () => ({}),
    start: () => ({}),
    message: (actor, count) => t("Rations.OpenedWater", { actor: actor.name, n: count })
  }
};

/**
 * Joins a stack of the same thing the character already carries, else becomes that stack itself.
 * Weight and cost are shared out per meal or per skin.
 */
async function openInto(item, pack) {
  const contents = CONTENTS[pack.kind ?? "food"];
  const actor = item.parent;
  const count = quantity(item) * pack.meals;
  if (!count) return;
  const name = pack.as?.trim() || suggestedName(item.name, pack.kind);
  const unit = contents.unitData(item, pack);
  const stack = contents.findStack(actor, name, unit);
  if (stack && stack.id !== item.id) {
    // Delete the pack first: if the game is open twice as the GM, only one copy's delete succeeds,
    // so the contents are added once
    try {
      await item.delete();
    } catch {
      return;
    }
    await stack.update({ "system.quantity": quantity(stack) + count, ...contents.addTo(stack, count) });
  } else {
    await item.update({
      name,
      ...PROVISIONS_TYPE,
      ...unit,
      "system.quantity": count,
      "system.cost.value": share(item.system.cost?.value, pack.meals),
      [`flags.${MODULE}.pack`]: new foundry.data.operators.ForcedDeletion(),
      ...contents.start(count)
    });
  }
  ui.notifications.info(contents.message(actor, count, name));
}

/** GM: mark an item as a pack (or not). From the item sheet's header menu. */
export async function editPack(item) {
  const pack = item.getFlag(MODULE, "pack") ?? {};
  const kind = pack.kind ?? (isWaterskin(item) ? "water" : "food");
  const option = (value, label) => `<option value="${value}"${value === kind ? " selected" : ""}>${t(label)}</option>`;
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Rations.PackTitle", { name: item.name }) },
    content: `<p class="hint">${t("Rations.PackHint")}</p>
      <div class="form-group"><label>${t("Rations.PackKind")}</label>
        <select name="kind">${option("food", "Rations.PackFood")}${option("water", "Rations.PackWater")}</select></div>
      <div class="form-group"><label>${t("Rations.PackMeals")}</label>
        <input type="number" name="meals" min="0" step="1" value="${pack.meals ?? provisions().mealsPerDay}"></div>
      ${keepsField(keepsFor(item, pack))}
      <div class="form-group"><label>${t("Rations.PackAs")}</label>
        <input type="text" name="as" value="${foundry.utils.escapeHTML(pack.as ?? suggestedName(item.name, kind))}"></div>
      <p class="hint">${t("Rations.PackWeight")}</p>`,
    ok: { label: t("Rations.PackSave") }
  });
  if (!data) return;
  const meals = Math.max(0, Math.floor(Number(data.meals) || 0));
  if (!meals) return item.unsetFlag(MODULE, "pack");
  await item.setFlag(MODULE, "pack", {
    meals,
    kind: data.kind === "water" ? "water" : "food",
    as: String(data.as ?? "").trim(),
    keeps: chosenKeeps(data)
  });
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
