/* The Ledger's "+": add someone to a find who was there but wasn't in the party when it was noted. */
import { t } from "../config.mjs";
import { updateFind } from "../rules/treasure/ledger.mjs";
import { absentChoices } from "./party-choices.mjs";

const optionList = choices => choices.map(c => `<option value="${c.value}">${foundry.utils.escapeHTML(c.label)}</option>`).join("");

const group = (label, choices) => (choices.length ? `<optgroup label="${t(label)}">${optionList(choices)}</optgroup>` : "");

/** @param {object} find  The ledger's find, as it is now */
export async function addWhoWasThere(find) {
  const { party, others } = absentChoices(find.present.map(p => p.id));
  if (!party.length && !others.length) return ui.notifications.info(t("Treasure.AllThere"));
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Treasure.AddThereTitle", { source: find.source }), icon: "fa-solid fa-user-plus" },
    content: `<div class="form-group"><label>${t("Treasure.There")}</label><select name="id" autofocus>${group("Treasure.InParty", party)}${group("Treasure.NotInParty", others)}</select></div>
      <p class="hint">${t("Treasure.AddThereHint")}</p>`,
    ok: { label: t("Treasure.AddThereOk") }
  });
  const actor = game.actors.get(data?.id);
  if (!actor) return;
  await updateFind(find.id, now => {
    if (!now.present.some(p => p.id === actor.id)) now.present.push({ id: actor.id, name: actor.name });
  });
}
