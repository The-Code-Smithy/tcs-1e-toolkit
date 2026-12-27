/* Mark a companion as its master's familiar, and set how much of its bonus HP is left. */
import { t } from "../config.mjs";
import { masterOf } from "../party.mjs";
import { bonusView, setBonusLeft } from "../rules/familiar/bonus.mjs";
import { familiarHp, familiarOf, setFamiliarHp } from "../rules/familiar/link.mjs";

const field = (label, name, value, hint) => `<div class="form-group"><label>${label}</label>
  <input type="number" name="${name}" value="${value}" min="0" step="1"></div><p class="hint">${hint}</p>`;

export async function editFamiliar(companion) {
  const master = masterOf(companion);
  if (!master) return;
  const current = familiarOf(master);
  if (current && current.id !== companion.id) {
    return ui.notifications.warn(t("Familiar.OnlyOne", { master: master.name, familiar: current.name }));
  }
  const names = { familiar: companion.name, master: master.name };
  const isFamiliar = familiarHp(companion) > 0;
  const { full, left } = bonusView(master, companion);
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Familiar.Title", names), icon: "fa-solid fa-wand-sparkles" },
    content: `<p>${t("Familiar.Intro", names)}</p>
      ${field(t("Familiar.FullHp", names), "full", isFamiliar ? full : Math.max(0, companion.system.attributes.hp.value), t("Familiar.FullHpHint"))}
      ${isFamiliar ? field(t("Familiar.Left"), "left", left, t("Familiar.LeftHint", names)) : ""}`,
    ok: { label: t("Familiar.Save") }
  });
  if (!data) return;
  const hp = Math.max(0, Math.floor(data.full ?? 0));
  await setFamiliarHp(companion, hp);
  // Only a number the GM changed; otherwise what was lost stays lost
  if (hp && isFamiliar && data.left !== left) await setBonusLeft(master, Math.floor(data.left ?? 0));
}
