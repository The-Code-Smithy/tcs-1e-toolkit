/*
 * The GM's Appraisal entry on a gem or jewellery item (item sheet header menu): what it's really
 * worth and how the rolls went, to roll again, or to set a value by hand. For when the players sell.
 */
import { t } from "../../config.mjs";
import { appraisalOf, appraise, isStone, reappraise, setValue } from "./appraisal.mjs";
import { valueText } from "./gem-value.mjs";

const esc = text => foundry.utils.escapeHTML(String(text));

function content(item, appraisal) {
  const stones = appraisal?.stones ?? [];
  const intro = appraisal ? t("Gems.TrueValue", { value: valueText(appraisal.gp) }) : t("Gems.NotAppraised");
  const list = stones.map((stone, i) => `<li><strong>${stones.length > 1 ? `${t("Gems.Stone", { n: i + 1 })}: ` : ""}${valueText(stone.gp)}</strong><br><small>${stone.working.map(esc).join("<br>")}</small></li>`).join("");
  return `<p>${intro}</p>${list ? `<ul>${list}</ul>` : ""}
    <div class="form-group"><label>${t("Gems.Value")}</label><input type="number" name="gp" min="0" step="any" value="${Math.round(appraisal?.gp ?? 0)}"></div>`;
}

/** Show the appraisal; the GM can roll again or type a value. Loops until closed. */
async function openAppraisal(item) {
  const appraisal = appraisalOf(item) ?? await appraise(item);
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: t("Gems.Title", { name: item.name }), icon: "fa-solid fa-gem" },
    content: content(item, appraisal),
    buttons: [
      { action: "save", label: t("Gems.Save"), icon: "fa-solid fa-check", default: true, callback: (event, button) => button.form.elements.gp.valueAsNumber },
      { action: "reroll", label: t("Gems.Reroll"), icon: "fa-solid fa-dice" }
    ],
    rejectClose: false
  });
  if (choice === "reroll") {
    await reappraise(item);
    return openAppraisal(item);
  }
  if (Number.isFinite(choice) && choice >= 0 && choice !== Math.round(appraisal?.gp ?? 0)) await setValue(item, choice);
}

/** getHeaderControlsItemSheetV2 hook. */
export function appraisalHeaderControl(app, controls) {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item) || !item.parent || !isStone(item)) return;
  controls.push({ icon: "fa-solid fa-gem", label: "TCS1E.Gems.Menu", action: "tcs1eAppraisal", onClick: () => openAppraisal(item) });
}
