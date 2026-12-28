/*
 * Noticing tainted water. When a character is about to drink from a skin of tainted water and passes
 * a secret Wisdom check, the GM gets a notice to tell the player it doesn't taste right, and the
 * player decides. Drinks it anyway: one skin is drunk and the player rolls for sickness. Pours it
 * out: every skin of that tainted water is emptied.
 */
import { getSetting, t } from "../../config.mjs";
import { countOf } from "../../items.mjs";
import { raiseNotice, registerNotice } from "../../notices.mjs";
import { log } from "../../state.mjs";
import { fullSkins, moveSkins } from "../provisions/water.mjs";
import { askSicknessCheck } from "./catching.mjs";

const NOTICED = "noticedWater";

/** Tell the GM a character noticed their water is off. */
export function noticedWater(actor) {
  return raiseNotice({
    kind: NOTICED,
    title: t("Sickness.NoticedTitle", { name: actor.name }),
    text: t("Sickness.NoticedWater", { name: actor.name }),
    choices: [
      { value: "drink", label: t("Sickness.DrinksAnyway"), icon: "fa-glass-water" },
      { value: "pour", label: t("Sickness.PoursOut"), icon: "fa-ban" }
    ],
    data: { actorId: actor.id }
  });
}

/** The player decided. */
async function settleNoticedWater({ actorId }, choice) {
  const actor = game.actors.get(actorId);
  const held = countOf(fullSkins(actor, true));
  if (!actor || !held) return ui.notifications.info(t("Sickness.NoticedWaterGone"));
  const consume = getSetting("consumeItems");
  if (choice === "drink") {
    if (consume) await moveSkins(actor, "full", "empty", 1, { tainted: true });
    return askSicknessCheck(actor, "tainted", { water: true });
  }
  if (consume) await moveSkins(actor, "full", "empty", held, { tainted: true });
  await log(t("Sickness.PouredOut", { name: actor.name, n: held }));
}

export const registerNoticedWater = () => registerNotice(NOTICED, settleNoticedWater);
