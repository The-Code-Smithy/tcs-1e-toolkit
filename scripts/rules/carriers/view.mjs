/* What the party strip and the Command window's Movement and Encumbrance panels show about carriers. */
import { t } from "../../config.mjs";
import { loadBar } from "../encumbrance.mjs";
import { describeCarrier, partyCarriers } from "./carrier.mjs";

const TONE = { full: "good", half: "warn", over: "bad" };

/** A carrier with its load bar (ticked where its normal load ends), band label and tone. */
export function withLoad(carrier) {
  return {
    ...carrier,
    tone: TONE[carrier.band],
    bandLabel: t(`Carrier.Band.${carrier.band}`),
    loadTip: t("Carrier.LoadTip", { load: carrier.load, normal: carrier.normal, max: carrier.max, band: t(`Carrier.Band.${carrier.band}`) }),
    ...loadBar(carrier.load, [carrier.normal, carrier.max])
  };
}

/** The strip: each member's animals carry their load if they are carriers, and the party's own carriers get tiles. */
export function stripView(members) {
  return {
    members: members.map(member => ({
      ...member,
      pets: member.pets.map(pet => {
        const carrier = describeCarrier(game.actors.get(pet.id));
        return carrier ? { ...pet, carrier: withLoad(carrier) } : pet;
      })
    })),
    carts: partyCarriers().map(describeCarrier).filter(Boolean).map(withLoad)
  };
}

/** Rows for the Encumbrance panel, after the characters. */
export const encumbranceRows = carriers => carriers.map(carrier => {
  const row = withLoad(carrier);
  return { ...row, band: row.bandLabel, carried: row.load, carrier: true };
});
