/*
 * Purify Food & Drink: when the spell is cast on a character's rations, the GM marks the stack's
 * tainted and spoiled meals fresh again from the item sheet's header menu. They keep from today.
 */
import { t } from "../../config.mjs";
import { quantity } from "../../items.mjs";
import { log } from "../../state.mjs";
import { batchesOf, freshBatch, isRation, mealsIn, rationUpdate } from "./rations.mjs";

export async function purify(item) {
  const batches = batchesOf(item);
  const bad = mealsIn(batches, "tainted") + mealsIn(batches, "spoiled");
  if (!bad) return ui.notifications.info(t("Rations.PurifyNothing", { item: item.name }));
  const purified = batches.map(batch => (batch.state === "fresh" ? batch : freshBatch(batch.n)));
  await item.update(rationUpdate(item, quantity(item), purified));
  const text = t("Rations.Purified", { name: item.parent.name, item: item.name, n: bad });
  ui.notifications.info(text);
  await log(text);
}

/** Header menu entry on a character's rations, for the GM. */
export function purifyHeaderControl(app, controls) {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item) || item.parent?.type !== "character" || !isRation(item)) return;
  controls.push({
    icon: "fa-solid fa-hand-sparkles",
    label: "TCS1E.Rations.PurifyMenu",
    action: "tcs1ePurify",
    onClick: () => purify(item)
  });
}
