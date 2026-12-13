/* The GM's "Leave their belongings here" entry on a character sheet's header menu. */
import { t } from "../../config.mjs";
import { belongingsOf, fallenToken, leaveBelongings } from "./leave.mjs";

async function confirmAndLeave(actor) {
  const items = belongingsOf(actor);
  if (!items.length) return ui.notifications.info(t("Belongings.Nothing", { name: actor.name }));
  const magic = items.filter(item => item.system.attributes?.magic).length;
  const where = fallenToken(actor) ? t("Belongings.Here") : t("Belongings.NoToken");
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: t("Belongings.Title", { name: actor.name }), icon: "fa-solid fa-sack" },
    content: `<p>${t("Belongings.Intro", { name: actor.name, n: items.length })}</p><p>${where}</p>${magic ? `<p>${t("Belongings.Magic", { n: magic })}</p>` : ""}`
  });
  if (!ok) return;
  const { pile, token } = await leaveBelongings(actor);
  ui.notifications.info(t(token ? "Belongings.Done" : "Belongings.DoneNoToken", { name: actor.name, pile: pile.name }));
}

/** getHeaderControlsActorSheetV2 hook. */
export function belongingsHeaderControl(app, controls) {
  const actor = app.document;
  if (!game.user.isGM || !(actor instanceof Actor) || actor.type !== "character") return;
  controls.push({ icon: "fa-solid fa-sack", label: "TCS1E.Belongings.Menu", action: "tcs1eBelongings", onClick: () => confirmAndLeave(actor) });
}
