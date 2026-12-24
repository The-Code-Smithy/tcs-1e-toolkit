/* The GM's "Carrying capacity…" entry on an NPC sheet's header menu: make it a pack animal, a cart or a party carrier. */
import { t } from "../../config.mjs";
import { carrierOf, clearCarrier, defaultCapacity, setCarrier } from "./carrier.mjs";

const number = (name, value) => `<input type="number" name="${name}" value="${value}" min="0" step="1">`;
const tick = (name, on) => `<input type="checkbox" name="${name}" ${on ? "checked" : ""}>`;

/**
 * Ask for its limits. A normal load of 0 means it doesn't carry for the party.
 * @param {Actor} actor
 * @param {object} [preset]  { party } for one that has no limits yet
 */
export async function editCarrier(actor, { party = false } = {}) {
  const current = carrierOf(actor) ?? { ...defaultCapacity(), party };
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Carrier.Title", { name: actor.name }), icon: "fa-solid fa-horse" },
    content: `<p class="hint">${t("Carrier.Intro")}</p>
      <div class="form-group"><label>${t("Carrier.Normal")}</label>${number("normal", current.normal)}</div>
      <div class="form-group"><label>${t("Carrier.Max")}</label>${number("max", current.max)}</div>
      <div class="form-group"><label>${t("Carrier.Bulky")}</label>${number("bulky", current.bulky)}</div>
      <p class="hint">${t("Carrier.BulkyHint")}</p>
      <div class="form-group"><label>${tick("pulled", current.pulled)} ${t("Carrier.Pulled")}</label></div>
      <p class="hint">${t("Carrier.PulledHint")}</p>
      <div class="form-group"><label>${tick("party", current.party)} ${t("Carrier.Party")}</label></div>
      <p class="hint">${t("Carrier.PartyHint")}</p>`,
    ok: { label: t("Carrier.Save") },
    rejectClose: false
  });
  if (!data) return;
  const normal = Math.max(0, Math.floor(Number(data.normal) || 0));
  if (!normal) return clearCarrier(actor);
  await setCarrier(actor, {
    normal,
    max: Math.max(normal, Math.floor(Number(data.max) || 0)),
    bulky: data.bulky,
    pulled: !!data.pulled,
    party: !!data.party
  });
}

/** getHeaderControlsActorSheetV2 hook: on NPCs, for the GM. */
export function carrierHeaderControl(app, controls) {
  const actor = app.document;
  if (!game.user.isGM || !(actor instanceof Actor) || actor.type !== "npc") return;
  controls.push({ icon: "fa-solid fa-horse", label: "TCS1E.Carrier.Menu", action: "tcs1eCarrier", onClick: () => editCarrier(actor) });
}
