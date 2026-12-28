/*
 * Noticing bad food. When the meal a character is about to eat has turned, they get a secret Wisdom
 * check. On a pass they don't eat it yet: the GM gets a notice to tell the player it doesn't smell
 * right, and the player decides. Eats it anyway: the meal is eaten with its waterskin, and the player
 * rolls for sickness. Doesn't eat it (no water used either): that batch is plainly spoiled now, so
 * it is never eaten and can be thrown out.
 */
import { getSetting, t } from "../../config.mjs";
import { quantity } from "../../items.mjs";
import { raiseNotice, registerNotice } from "../../notices.mjs";
import { log } from "../../state.mjs";
import { abilityCheck } from "../ability-check.mjs";
import { batchesOf, rationUpdate } from "../provisions/rations.mjs";
import { drinkWater } from "../provisions/drinking.mjs";
import { askSicknessCheck } from "./catching.mjs";

const NOTICED = "noticedTaint";

/** A secret Wisdom check: does the character notice that the food in front of them has turned? */
export const smellsOff = async actor => (await abilityCheck(actor, "wis")).passed;

/**
 * Tell the GM a character noticed their meal has turned.
 * @param {Actor} actor  Who was about to eat
 * @param {Item} item    The ration stack the meal came from (theirs, the cart's or an animal's)
 * @param {number} packed  The batch's packing time, to find it again
 */
export function noticedTaint(actor, item, packed) {
  return raiseNotice({
    kind: NOTICED,
    title: t("Sickness.NoticedTitle", { name: actor.name }),
    text: t("Sickness.Noticed", { name: actor.name, item: item.name, holder: item.parent.name }),
    choices: [
      { value: "eat", label: t("Sickness.EatsAnyway"), icon: "fa-utensils" },
      { value: "leave", label: t("Sickness.LeavesIt"), icon: "fa-ban" }
    ],
    data: { actorId: actor.id, itemUuid: item.uuid, packed }
  });
}

/** The tainted batch the notice was about, if it is still there. */
function noticedBatch(item, packed) {
  const batches = batchesOf(item);
  return { batches, batch: batches.find(batch => batch.t === packed && batch.state === "tainted" && batch.n > 0) };
}

/** The player decided. */
async function settleNoticed({ actorId, itemUuid, packed }, choice) {
  const actor = game.actors.get(actorId);
  const item = fromUuidSync(itemUuid, { strict: false });
  const { batches, batch } = item ? noticedBatch(item, packed) : {};
  if (!actor || !batch) return ui.notifications.info(t("Sickness.NoticedGone"));
  const consume = getSetting("consumeItems");
  if (choice === "eat") {
    batch.n -= 1;
    if (consume) {
      await item.update(rationUpdate(item, quantity(item) - 1, batches));
    }
    // The water waited with the meal
    const water = await drinkWater(actor, 1, consume);
    if (!water.drunk && !water.waiting) {
      await log(t("Rations.LogThirsty", { names: `${actor.name} (${t("Rations.SkinsShort", { n: 1 })})` }), { kind: "warn" });
    }
    return askSicknessCheck(actor, "tainted");
  }
  batch.state = "spoiled";
  if (consume) await item.update(rationUpdate(item, quantity(item), batches));
}

export const registerNoticedTaint = () => registerNotice(NOTICED, settleNoticed);
