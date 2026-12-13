/*
 * Players eat by lowering their rations on the sheet. When the meals that went came out of a tainted
 * or spoiled batch, the GM gets a quiet card: the toolkit can't tell eating from giving food away, so
 * the GM decides, and one click rolls for sickness.
 */
import { postCard } from "../../chat.mjs";
import { MODULE, t } from "../../config.mjs";
import { mealsIn } from "../provisions/rations.mjs";
import { eatBadFood } from "./catching.mjs";

const BUTTON = "data-tcs1e-sicken";

/**
 * Compare a ration stack's batches before and after a change by hand.
 * @param {Item} item
 * @param {object[]} before  Batches before the change
 * @param {object[]} after   Batches now
 */
export async function reportBadMeals(item, before, after) {
  const gone = state => Math.max(0, mealsIn(before, state) - mealsIn(after, state));
  const spoiled = gone("spoiled");
  const tainted = gone("tainted");
  if (!spoiled && !tainted) return;
  const food = spoiled ? "spoiled" : "tainted";
  const actor = item.parent;
  const body = `<p>${t("Sickness.HandEaten", { name: actor.name, item: item.name, n: spoiled + tainted, food: t(`Sickness.Food.${food}`) })}</p>
    <p>${t("Sickness.HandAsk")}</p>
    <button type="button" ${BUTTON}><i class="fa-solid fa-dice-d20"></i> ${t("Sickness.RollButton")}</button>`;
  return postCard({
    title: t("Sickness.HandTitle"), body, secret: true, icon: "fa-solid fa-utensils",
    flags: { [MODULE]: { sicken: { actorId: actor.id, food } } }
  });
}

/** renderChatMessageHTML hook: the GM's "Roll for sickness" button, used once. */
export function bindSickenButton(message, html) {
  const button = html.querySelector(`[${BUTTON}]`);
  if (!button) return;
  const { actorId, food, rolled } = message.getFlag(MODULE, "sicken") ?? {};
  if (rolled || !game.user.isGM) {
    button.replaceWith(Object.assign(document.createElement("p"), { className: "tcs1e-hint", textContent: rolled ? t("Sickness.Rolled") : "" }));
    return;
  }
  button.addEventListener("click", async event => {
    event.preventDefault();
    button.disabled = true;
    const actor = game.actors.get(actorId);
    if (!actor) return;
    await message.setFlag(MODULE, "sicken.rolled", true);
    await eatBadFood(actor, food);
  });
}
