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

/** How far the bonus reaches: the circle's own distance, so what is drawn is what counts. */
const reachOf = master => auraOf(master)?.system.aura.distance ?? RANGE;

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

/** Whether one token stands in the other's circle, drawn the way ARS does: from the token's edge. */
export function inCircle(master, masterToken, familiarToken) {
  const { size, distance } = masterToken.parent.dimensions;
  const { width, height } = masterToken._source;
  const radius = reachOf(master) * size / distance + Math.max(width, height) * size / 2;
  const a = centre(masterToken);
  const b = centre(familiarToken);
  return Math.hypot(a.x - b.x, a.y - b.y) <= radius;
}
