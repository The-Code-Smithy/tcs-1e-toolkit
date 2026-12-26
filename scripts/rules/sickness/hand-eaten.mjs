/*
 * Players eat by lowering their rations on the sheet. When the meals that went came out of a tainted
 * or spoiled batch, the GM gets a notice: the toolkit can't tell eating from giving food away, so the
 * GM says whether it was eaten, and then the player rolls for sickness.
 */
import { t } from "../../config.mjs";
import { raiseNotice, registerNotice } from "../../notices.mjs";
import { mealsIn } from "../provisions/rations.mjs";
import { askSicknessCheck } from "./catching.mjs";

const HAND_EATEN = "handEaten";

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
  return raiseNotice({
    kind: HAND_EATEN,
    title: t("Sickness.HandTitle"),
    text: t("Sickness.HandEaten", { name: actor.name, item: item.name, n: spoiled + tainted, food: t(`Sickness.Food.${food}`) }),
    choices: [
      { value: "eaten", label: t("Sickness.HandAte"), icon: "fa-utensils" },
      { value: "notEaten", label: t("Sickness.HandNotEaten"), icon: "fa-ban" }
    ],
    data: { actorId: actor.id, food }
  });
}

/** Eaten: the player rolls for sickness. */
async function settleHandEaten({ actorId, food }, choice) {
  const actor = game.actors.get(actorId);
  if (actor && choice === "eaten") await askSicknessCheck(actor, food);
}

export const registerHandEaten = () => registerNotice(HAND_EATEN, settleHandEaten);
