/*
 * Move an item from one actor to another, as ARS does when items are dragged between sheets: the copy
 * keeps its flags (identified or not, the toolkit's treasure stamps) and records the item it came
 * from, so treasure taken out of a chest this way is noted like any other.
 */
import { t } from "./config.mjs";
import { quantityOf, takeOff } from "./rules/treasure/inventory.mjs";

/** ARS gives items that don't stack a quantity of 0. */
const stacks = item => Number(item.system.quantity) > 0;

/** How many to move: all of a single item, or the GM's answer for a stack. */
async function howMany(item, target) {
  const max = quantityOf(item);
  if (!stacks(item) || max === 1) return 1;
  const count = await foundry.applications.api.DialogV2.prompt({
    window: { title: t("Transfer.Title", { item: item.name, to: target.name }), icon: "fa-solid fa-right-left" },
    content: `<div class="form-group"><label>${t("Transfer.HowMany", { max })}</label>
      <input type="number" name="count" value="${max}" min="1" max="${max}" step="1" autofocus></div>`,
    ok: { label: t("Transfer.Move"), callback: (event, button) => button.form.elements.count.valueAsNumber },
    rejectClose: false
  });
  return Number.isFinite(count) ? Math.clamp(Math.floor(count), 0, max) : 0;
}

/**
 * Move an item (or part of a stack) to `target`.
 * @param {Item} item
 * @param {Actor} target
 * @returns {Promise<Item|null>} the item on the target
 */
export async function moveItem(item, target) {
  const source = item.parent;
  if (!(source instanceof Actor) || !target || source.uuid === target.uuid) return null;
  // Moving a container on its own would leave what it holds behind (and ARS deletes that with it)
  if (item.system.itemList?.length) {
    ui.notifications.warn(t("Transfer.Container", { item: item.name }));
    return null;
  }
  const count = await howMany(item, target);
  if (!count) return null;
  const data = item.toObject();
  delete data._id;
  if (stacks(item)) data.system.quantity = count;
  data.system.sourceUuid = item.uuid;
  const [moved] = await target.createEmbeddedDocuments("Item", [data]) ?? [];
  if (!moved) return null;
  await takeOff(item, count);
  ui.notifications.info(t("Transfer.Done", { n: count, item: item.name, from: source.name, to: target.name }));
  return moved;
}
