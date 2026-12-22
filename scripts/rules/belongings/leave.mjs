/*
 * A fallen PC's belongings, left where they fell. ARS never lets the others loot a character, so the
 * gear and coins move into an ARS loot pile ("lootable" actor) named for them, with its token on the
 * PC's spot, and the party loots it the usual ARS way. Magic items go back to unidentified (see
 * disguise.mjs). Gems keep their GM-only appraisal. Nothing is added to the treasure ledger: this
 * treasure was already counted once.
 */
import { MODULE, t } from "../../config.mjs";
import { COUNTED_PILE } from "../treasure/claimed.mjs";
import { disguise } from "./disguise.mjs";

/** What a character carries (not their class, spells, skills and so on). */
const CARRIED = ["item", "armor", "container", "potion", "weapon", "currency"];

/** ARS's "No-Drop" items are part of the character, not gear: Brawl, a spell's Produced Flame. */
const NO_DROP = "noDrop";

const ICON = "icons/containers/bags/pack-leather-brown.webp";

export const belongingsOf = actor => actor.items.filter(item => CARRIED.includes(item.type) && item.system.attributes?.type !== NO_DROP);

/** The PC's token on the scene being viewed, if there is one. */
export const fallenToken = actor => actor.getActiveTokens(false, true)[0] ?? null;

/** An item as it lands in the pile: nothing worn any more, magic unidentified. */
function leftBehind(item) {
  const data = item.toObject();
  if (data.system.location?.state === "equipped") data.system.location.state = "carried";
  return disguise(data);
}

/**
 * Move a character's belongings into a new loot pile, on their token's spot when they have one here.
 * Items keep their ids so whatever was in a backpack stays in it.
 * @returns {Promise<{ pile: Actor, token: TokenDocument|null }>}
 */
export async function leaveBelongings(actor) {
  const items = belongingsOf(actor);
  const name = t("Belongings.PileName", { name: actor.name });
  const pile = await Actor.create({
    name,
    type: "lootable",
    img: ICON,
    system: { lootable: true, attributes: { identified: true } },
    flags: { [MODULE]: { [COUNTED_PILE]: true } },
    prototypeToken: { name, actorLink: true, texture: { src: ICON } }
  });
  await pile.createEmbeddedDocuments("Item", items.map(leftBehind), { keepId: true });
  await actor.deleteEmbeddedDocuments("Item", items.map(item => item.id));
  const fallen = fallenToken(actor);
  if (!fallen) return { pile, token: null };
  const data = await pile.getTokenDocument({ x: fallen.x, y: fallen.y, elevation: fallen.elevation });
  const [token] = await fallen.parent.createEmbeddedDocuments("Token", [data]);
  return { pile, token };
}
