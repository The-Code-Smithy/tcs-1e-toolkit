/*
 * The GM's hunting, foraging and searching settings to a file and back, to keep a copy or carry them
 * to another world. Import replaces everything, after the GM says yes.
 */
import { MODULE, setSetting, t } from "../../config.mjs";
import { allChances } from "./chances.mjs";

const KIND = "forageChances";
const FILENAME = "tcs1e-hunting-foraging-searching.json";

/** Save what's set now (as last saved, not what's typed and unsaved) to a file. */
export function exportChances() {
  const file = { module: MODULE, kind: KIND, settings: allChances() };
  foundry.utils.saveDataToFile(JSON.stringify(file, null, 2), "application/json", FILENAME);
}

/** Let the GM pick a file. */
const pickFile = () => new Promise(resolve => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
  input.click();
});

/** The settings in an exported file, or null if it isn't one. */
function settingsIn(text) {
  try {
    const file = JSON.parse(text);
    const ok = file?.module === MODULE && file.kind === KIND && foundry.utils.getType(file.settings) === "Object";
    return ok ? file.settings : null;
  } catch {
    return null;
  }
}

/**
 * Replace the settings with a file's, once the GM says yes.
 * @returns {Promise<boolean>}  whether they were replaced
 */
export async function importChances() {
  const file = await pickFile();
  if (!file) return false;
  const settings = settingsIn(await foundry.utils.readTextFromFile(file));
  if (!settings) {
    ui.notifications.warn(t("Forage.Chances.ImportBad", { name: file.name }));
    return false;
  }
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: t("Forage.Chances.Import") },
    content: `<p>${t("Forage.Chances.ImportAsk", { name: file.name })}</p>`
  });
  if (!ok) return false;
  await setSetting(KIND, settings);
  ui.notifications.info(t("Forage.Chances.Imported", { name: file.name }));
  return true;
}
