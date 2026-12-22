/*
 * ARS (from 2026.12.20) has its own Loot XP Awards setting, which queues XP for coins and items as
 * the party takes them. The treasure ledger does that job the 1e way, so with both on, the same
 * treasure earns XP twice. Warn the GM whenever ARS's setting is on.
 */
import { t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";

const KEY = "ars.lootXpAwards";

/** Older ARS versions don't have the setting at all. */
const isOn = () => game.settings.settings.has(KEY) && !!game.settings.get("ars", "lootXpAwards");

function warnIfOn() {
  if (isActiveGM() && isOn()) ui.notifications.warn(t("Treasure.ArsLootXpOn"), { permanent: true });
}

/** Warn now, and again if the GM switches the setting on later. Call at ready. */
export function watchArsLootXp() {
  warnIfOn();
  // The setting is first saved as a new document, later changes update it
  for (const hook of ["createSetting", "updateSetting"]) {
    Hooks.on(hook, setting => { if (setting.key === KEY) warnIfOn(); });
  }
}
