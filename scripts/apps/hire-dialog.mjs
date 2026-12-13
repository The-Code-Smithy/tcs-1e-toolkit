/* "Add a henchman…": pick someone from the henchmen folder to take service with a character. */
import { t } from "../config.mjs";
import { hire } from "../membership.mjs";
import { henchmanChoices } from "./party-choices.mjs";

export async function chooseHenchman(master) {
  const choices = henchmanChoices(master);
  if (!choices.length) return ui.notifications.warn(t("Party.NoHenchmen"));
  const options = choices.map(c => `<option value="${c.value}">${foundry.utils.escapeHTML(c.label)}</option>`).join("");
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Party.HireTitle", { name: master.name }), icon: "fa-solid fa-user-plus" },
    content: `<div class="form-group"><label>${t("Party.Henchman")}</label><select name="id">${options}</select></div>
      <p class="hint">${t("Party.HireHint")}</p>`,
    ok: { label: t("Party.Hire") }
  });
  const actor = game.actors.get(data?.id);
  if (actor) await hire(master, actor);
}
