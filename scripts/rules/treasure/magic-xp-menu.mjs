/*
 * The GM's "Count for XP" entry on a magic item (item sheet header menu), for items the toolkit
 * never noted: ones the party had before magic items were counted, or ones that came to someone
 * outside the party.
 */
import { t } from "../../config.mjs";
import { canCount, count, isIdentified, itemXp } from "./magic-xp.mjs";

const esc = text => foundry.utils.escapeHTML(String(text));

async function countForXp(item) {
  const who = { item: esc(item.name), name: esc(item.parent.name), xp: itemXp(item).toLocaleString() };
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: t("MagicXp.CountTitle", { item: item.name }), icon: "fa-solid fa-wand-sparkles" },
    content: `<p>${t("MagicXp.CountIntro", who)}</p><p class="hint">${t(isIdentified(item) ? "MagicXp.CountIdentified" : "MagicXp.CountUnidentified")}</p>`,
    buttons: [
      { action: "home", label: t("MagicXp.AlreadyHome"), icon: "fa-solid fa-house-flag", default: true },
      { action: "away", label: t("MagicXp.StillAway"), icon: "fa-solid fa-dungeon" }
    ],
    rejectClose: false
  });
  if (!choice) return;
  const paid = await count(item, { home: choice === "home" });
  const key = paid ? "MagicXp.CountedPaid" : choice === "home" ? "MagicXp.CountedWaits" : "MagicXp.CountedFound";
  ui.notifications.info(t(key, { item: item.name, name: item.parent.name, xp: (paid || 0).toLocaleString() }));
}

/** getHeaderControlsItemSheetV2 hook. */
export function countHeaderControl(app, controls) {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item) || !canCount(item)) return;
  controls.push({ icon: "fa-solid fa-wand-sparkles", label: "TCS1E.MagicXp.CountMenu", action: "tcs1eCountXp", onClick: () => countForXp(item) });
}
