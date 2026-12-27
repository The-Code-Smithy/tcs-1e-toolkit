/*
 * The faint circle around a familiar's master, showing how far the bonus reaches. It is an ordinary
 * ARS aura, like a paladin's Protection from Evil: an effect on the sheet, which ARS draws as a
 * circle that follows the token. It hands out nothing itself; bonus.mjs adds the HP.
 */
import { MODULE, t } from "../../config.mjs";

const FLAG = "familiarAura";

/** GM's ruling: 120 everywhere, in whatever the map is measured in. */
const RANGE = 120;

/** The look of ARS's own Protection from Evil, 10 ft radius. */
const LOOK = { shape: "circle", color: "#feb500", opacity: 0.1, permission: "owner" };

const auraOf = master => master.effects.find(effect => effect.getFlag(MODULE, FLAG));

/** What ARS draws when the GM clears the distance box. */
const ARS_DISTANCE = 10;

/** The aura's own distance and shape, so what is drawn is what counts. */
function reachOf(master) {
  const aura = auraOf(master)?.system.aura;
  if (!aura) return { distance: RANGE, shape: LOOK.shape };
  return { distance: Math.max(1, aura.distance ?? ARS_DISTANCE), shape: aura.shape };
}

/** Draw the circle while there is a living familiar. Only switched when it falls or recovers, so the GM can switch it off. */
export async function keepAura(master, familiar, { fallen, wasFallen }) {
  const aura = auraOf(master);
  if (!familiar) return aura?.delete();
  if (aura) return fallen === wasFallen ? undefined : aura.update({ disabled: fallen });
  return master.createEmbeddedDocuments("ActiveEffect", [{
    name: t("Familiar.AuraName", { familiar: familiar.name }),
    img: familiar.img,
    description: t("Familiar.AuraHint"),
    disabled: fallen,
    system: { aura: { enabled: true, distance: RANGE, disposition: "none", ...LOOK } },
    flags: { [MODULE]: { [FLAG]: true } }
  }]);
}

/** Where a token is going: while it slides, its own x and y are still on the way there. */
const centre = token => token.getCenterPoint(token._source);

/** Whether the familiar's token stands in the master's aura, measured the way ARS draws it: from the token's edge. */
export function inAura(master, masterToken, familiarToken) {
  const { size, distance } = masterToken.parent.dimensions;
  const { width, height } = masterToken._source;
  const reach = reachOf(master);
  const pixels = reach.distance * size / distance;
  const a = centre(masterToken);
  const b = centre(familiarToken);
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if (reach.shape === "rectangle") return dx <= pixels + width * size / 2 && dy <= pixels + height * size / 2;
  return Math.hypot(dx, dy) <= pixels + Math.max(width, height) * size / 2;
}
