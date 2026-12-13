/*
 * Coins on defeated monsters. ARS adds a "<name> defeated" award to its Party Tracker when a monster
 * drops (once per token, and only with a party); at that moment the toolkit notes the coins the
 * monster carries and who was in the party.
 */
import { trackerMembers } from "../../ars-party.mjs";
import { isActiveGM } from "../../gm.mjs";
import { coinsOf, gpValue } from "./coins.mjs";
import { addFind, recorded } from "./ledger.mjs";

const awardSources = () => new Set((game.settings.get("ars", "partyAwards") ?? []).map(a => a.sourceId).filter(Boolean));

let seen = new Set();

/** Remember the awards already there, so only new ones are recorded. Call at ready. */
export function watchDefeated() {
  seen = awardSources();
}

const findToken = id => canvas.scene?.tokens.get(id) ?? game.scenes.find(s => s.tokens.has(id))?.tokens.get(id);

/** updateSetting: for each newly defeated monster, record its coins. */
export async function onAwardsChanged(setting) {
  if (setting.key !== "ars.partyAwards") return;
  const now = awardSources();
  const fresh = [...now].filter(id => !seen.has(id));
  seen = now;
  if (!isActiveGM()) return;
  for (const sourceId of fresh) {
    const token = findToken(sourceId);
    if (!token?.actor || recorded(sourceId)) continue;
    const coins = coinsOf(token.actor);
    const gp = gpValue(coins);
    if (gp < 1) continue;
    await addFind({
      source: token.name, sourceId, coins, gp,
      present: trackerMembers().map(actor => ({ id: actor.id, name: actor.name }))
    });
  }
}
