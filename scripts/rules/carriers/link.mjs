/*
 * A carrier's tokens are linked to its actor in the Actors sidebar. An unlinked token (the default for an
 * NPC from a compendium) is a copy with its own inventory: items dragged onto it never reach the actor the
 * party strip, its load and the loot list read. When an NPC becomes a carrier, its prototype token is
 * linked, and so are its tokens already on scenes, except one with items of its own: linking that would
 * hide them, so the GM is told where it is instead.
 */
import { t } from "../../config.mjs";

const hasOwnItems = token => (token.delta?.items?.size ?? 0) > 0;

/** Link a carrier's prototype token and its tokens on every scene. */
export async function linkCarrierTokens(actor) {
  // Its capacity was set on an unlinked token's own sheet, not on the actor in the sidebar
  if (actor.isToken) return ui.notifications.warn(t("Carrier.TokenCopy", { name: actor.name }));
  if (!actor.prototypeToken.actorLink) await actor.update({ "prototypeToken.actorLink": true });
  const byHand = new Set();
  for (const scene of game.scenes) {
    const tokens = scene.tokens.filter(token => token.actorId === actor.id && !token.actorLink);
    for (const token of tokens.filter(hasOwnItems)) byHand.add(scene.name);
    const updates = tokens.filter(token => !hasOwnItems(token)).map(token => ({ _id: token.id, actorLink: true }));
    if (updates.length) await scene.updateEmbeddedDocuments("Token", updates);
  }
  if (byHand.size) ui.notifications.warn(t("Carrier.LinkByHand", { name: actor.name, scenes: [...byHand].join(", ") }), { permanent: true });
}
