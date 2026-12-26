/*
 * ARS's "Select Character" dialog, shown when someone who owns several characters takes loot, lists
 * characters only. This adds the pack animals and carts travelling with the party that the user can
 * load (they own it: their own horse, or a party donkey the GM has given the players), so loot can go
 * straight onto one. ARS moves the item itself; it takes any actor as the receiver.
 */
import { t } from "../../config.mjs";
import { party } from "../../party.mjs";
import { carriersWith } from "./carrier.mjs";

/** The dialog is ARS's when it has its character select under ARS's own title. */
const isArsPicker = (app, element) => app.options?.window?.title === game.i18n.localize("ARS.sheet.actor.loot.selectCharacterTitle")
  && element.querySelector('select[name="characterId"]');

/** Carriers with the party that this user can load. */
const loadable = () => carriersWith(party()).filter(carrier => game.actors.get(carrier.id)?.isOwner);

/** renderDialogV2 */
export function offerCarriers(app, element) {
  const select = isArsPicker(app, element);
  if (!select || select.querySelector("optgroup.tcs1e-carriers")) return;
  const listed = new Set([...select.options].map(option => option.value));
  const carriers = loadable().filter(carrier => !listed.has(carrier.id));
  if (!carriers.length) return;
  const group = document.createElement("optgroup");
  group.className = "tcs1e-carriers";
  group.label = t("Carrier.LootGroup");
  for (const carrier of carriers) group.append(new Option(`${carrier.name} (${carrier.load} / ${carrier.max} lb)`, carrier.id));
  select.append(group);
  // ARS preselects the controlled token's actor; it couldn't when that was a carrier
  const controlled = canvas.tokens?.controlled?.[0]?.actor;
  if (controlled && carriers.some(carrier => carrier.id === controlled.id)) select.value = controlled.id;
}
