/* What the party strip and the Command window's Movement and Encumbrance panels show about carriers. */
import { t } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { loadBar } from "../encumbrance.mjs";
import { alertsFor } from "./alerts.mjs";
import { describeCarrier, partyCarriers } from "./carrier.mjs";
import { cartOf, mountOf } from "./harness.mjs";

const TONE = { full: "good", half: "warn", over: "bad" };

const names = list => list.map(entry => entry.name).join(", ");

/** The tooltip's lines: the load, who rides, what pulls, and bulk. */
function tipLines(carrier, bandLabel) {
  const lines = [t("Carrier.LoadTip", { load: carrier.load, normal: carrier.normal, max: carrier.max, band: bandLabel })];
  for (const rider of carrier.riders) {
    lines.push(t(rider.assumed ? "Carrier.RiderAssumed" : "Carrier.Rider", { name: rider.name, weight: rider.weight, body: DATA.config.carriers.rider }));
  }
  if (carrier.pulled) lines.push(carrier.unhitched ? t("Carrier.Unhitched") : t("Carrier.PulledBy", { names: names(carrier.pullers) }));
  if (carrier.tooBulky) lines.push(t("Carrier.TooBulky", { n: carrier.bulky, max: carrier.bulkyMax }));
  return lines;
}

/** A carrier with its load bar (ticked where its normal load ends), status label, tone, tooltip and alerts. */
export function withLoad(carrier) {
  const bandLabel = t(`Carrier.Band.${carrier.band}`);
  const stopped = carrier.unhitched || carrier.band === "over";
  return {
    ...carrier,
    tone: stopped ? "bad" : TONE[carrier.band],
    bandLabel: carrier.unhitched ? t("Carrier.NotHitched") : bandLabel,
    loadTip: tipLines(carrier, bandLabel).join("<br>"),
    alerts: alertsFor(carrier),
    ...loadBar(carrier.load, [carrier.normal, carrier.max])
  };
}

/** The strip: who rides what, each member's animals with their load, and the party's own carriers as tiles. */
export function stripView(members) {
  return {
    members: members.map(member => {
      const mount = mountOf(game.actors.get(member.id));
      const pace = mount ? describeCarrier(mount) : null;
      return {
        ...member,
        riding: mount ? t("Carrier.Riding", { name: mount.name }) : null,
        ...(pace ? { moveInches: pace.moveInches } : {}),
        pets: member.pets.map(pet => {
          const actor = game.actors.get(pet.id);
          const carrier = describeCarrier(actor);
          const cart = cartOf(actor);
          return carrier ? { ...pet, carrier: withLoad(carrier), pulling: cart ? t("Carrier.Pulling", { name: cart.name }) : null } : pet;
        })
      };
    }),
    carts: partyCarriers().map(describeCarrier).filter(Boolean).map(withLoad)
  };
}

/** Members as the Movement panel sees them: someone riding goes at their mount's pace. */
export function mounted(members, carriers) {
  return members.map(member => {
    const mount = carriers.find(carrier => carrier.id === mountOf(game.actors.get(member.id))?.id);
    return mount ? { ...member, moveFeet: mount.moveFeet, riding: mount.name } : member;
  });
}

/** Rows for the Encumbrance panel, after the characters. */
export const encumbranceRows = carriers => carriers.map(carrier => {
  const row = withLoad(carrier);
  return { ...row, band: row.bandLabel, carried: row.load, carrier: true };
});
