/*
 * A carrier on its own ARS sheet. ARS works out an NPC's weight allowance as if it were a person (its
 * Strength allowance plus 150, so "Max 150" on a horse), with a Strength-based encumbrance label. On
 * a carrier, the sheet's footer shows the GM's limits and its speed instead, so a player can see
 * where their animal stands. ARS's Total counts only the items on the sheet; with someone riding, it
 * shows the whole load, riders included.
 *
 * ARS also hands over weapons and armour as Equipped (an item dropped on the map is equipped in its
 * pile, and looting keeps that), and on a horse equipped armour could slow it as if it wore it.
 * Weapons and armour put on a carrier are stowed as Carried; barding, which a horse does wear, is left alone.
 */
import { t } from "../../config.mjs";
import { carrierOf, describeCarrier } from "./carrier.mjs";
import { withLoad } from "./view.mjs";

const STOWED = ["weapon", "armor"];
const isBarding = item => /bard/i.test(item.name);

/** preCreateItem: an equipped weapon or armour arriving on a carrier is carried, not worn. */
export function stowOnCarrier(item) {
  if (!carrierOf(item.parent) || !STOWED.includes(item.type) || isBarding(item)) return;
  if (item.system.location?.state === "equipped") item.updateSource({ "system.location.state": "carried" });
}

/** Each problem with the load, in words, under the footer's limits. */
function showAlerts(footer, alerts) {
  footer.parentElement?.querySelector(".tcs1e-carrier-alerts")?.remove();
  if (!alerts.length) return;
  const line = document.createElement("div");
  line.className = "tcs1e-carrier-alerts";
  for (const alert of alerts) {
    const badge = document.createElement("span");
    badge.className = `alert-${alert.tone}`;
    badge.innerHTML = `<i class="fa-solid ${alert.icon}"></i> `;
    badge.append(alert.text);
    line.append(badge);
  }
  footer.after(line);
}

/** renderActorSheetV2: the footer shows the carrier's own limits, and what is wrong with its load. */
export function showCapacity(app, element) {
  const actor = app.document;
  if (!(actor instanceof Actor)) return;
  const carrier = describeCarrier(actor);
  if (!carrier) return;
  const shown = withLoad(carrier);
  for (const footer of element.querySelectorAll(".carried-weight-allowance")) {
    footer.textContent = t("Carrier.SheetLimits", { normal: shown.normal, max: shown.max, band: shown.bandLabel });
    footer.dataset.tooltip = shown.loadTip;
    footer.classList.add("tcs1e-carrier-limits", `carry-${shown.tone}`);
    showAlerts(footer, shown.alerts);
  }
  if (!shown.riders.length) return;
  const riders = shown.riders.reduce((sum, rider) => sum + rider.weight, 0);
  for (const total of element.querySelectorAll(".carried-weight-total")) {
    total.textContent = t("Carrier.SheetTotal", { load: shown.load, riders });
    total.dataset.tooltip = shown.loadTip;
  }
}
