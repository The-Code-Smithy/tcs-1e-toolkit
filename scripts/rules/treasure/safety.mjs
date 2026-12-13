/*
 * Back to safety: looted finds become experience. Each find is shared among the members who were
 * there when it was found (the GM can strike someone off); a henchman gets half a share, as ARS
 * does for its group awards.
 */
import { trackerIds } from "../../ars-party.mjs";
import { t } from "../../config.mjs";
import { log } from "../../state.mjs";
import { changeLedger, getLedger, stamp } from "./ledger.mjs";
import { findCount } from "./view.mjs";

const isHenchman = actor => !!actor.getFlag("world", "henchman");

/** Experience per actor id for a set of finds. */
export function shares(finds) {
  const xp = new Map();
  for (const find of finds) {
    const present = find.present.filter(p => !p.away).map(p => game.actors.get(p.id)).filter(Boolean);
    if (!present.length) continue;
    const share = find.gp / present.length;
    for (const actor of present) {
      xp.set(actor.id, (xp.get(actor.id) ?? 0) + (isHenchman(actor) ? share / 2 : share));
    }
  }
  for (const [id, n] of xp) xp.set(id, Math.round(n));
  return xp;
}

const escape = foundry.utils.escapeHTML;

/** Show the shares and, if the GM agrees, hand them out. */
export async function backToSafety() {
  const looted = getLedger().finds.filter(f => f.looted);
  if (!looted.length) return ui.notifications.warn(t("Treasure.NothingLooted"));
  const xp = shares(looted);
  const total = looted.reduce((sum, f) => sum + f.gp, 0);
  const inTracker = new Set(trackerIds());
  const rows = [...xp].map(([id, n]) => {
    const actor = game.actors.get(id);
    const note = inTracker.has(id) ? "" : ` <em>(${t("Treasure.Direct")})</em>`;
    return `<li>${escape(actor.name)}: <strong>${n.toLocaleString()} XP</strong>${isHenchman(actor) ? ` (${t("Treasure.HalfShare")})` : ""}${note}</li>`;
  }).join("");

  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: t("Treasure.SafetyTitle"), icon: "fa-solid fa-house-flag" },
    content: `<p>${t("Treasure.SafetyIntro", { finds: findCount(looted.length), gp: total.toLocaleString() })}</p><ul>${rows}</ul><p class="hint">${t("Treasure.SafetyHint")}</p>`
  });
  if (!ok) return;

  const text = t("Treasure.Award", { gp: total.toLocaleString(), finds: findCount(looted.length) });
  for (const [id, n] of xp) {
    const actor = game.actors.get(id);
    if (n < 1 || !actor) continue;
    // ARS hands out personal awards only to members in its tracker, and clears the rest
    if (inTracker.has(id)) await game.party.addAward(text, n, null, id);
    else await game.party.awardExperienceToActor(actor, n);
  }

  const ids = new Set(looted.map(f => f.id));
  await changeLedger(ledger => {
    ledger.finds = ledger.finds.filter(f => !ids.has(f.id));
    ledger.banked.unshift({ id: foundry.utils.randomID(), gp: total, finds: looted, shares: Object.fromEntries(xp), banked: stamp() });
  });
  await log(t("Treasure.Banked", { gp: total.toLocaleString(), finds: findCount(looted.length) }));
}
