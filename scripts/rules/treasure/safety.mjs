/*
 * Back to safety: looted finds become experience. Each find is shared among the members who were
 * there when it was found (the GM can strike someone off); a henchman gets half a share, as ARS
 * does for its group awards. The experience goes straight into each character's Un-Applied box.
 * Magic items found on the way pay their keepers too, or wait to be identified (magic-xp.mjs).
 * Then ARS grants its own waiting awards (monsters and the like) its own way, so all experience is
 * handed out from the one button.
 */
import { t } from "../../config.mjs";
import { log } from "../../state.mjs";
import { arsAwards, arsAwardsXp, grantArsAwards } from "./ars-awards.mjs";
import { changeLedger, getLedger, stamp } from "./ledger.mjs";
import { bringHome, homeOutcome, waitingItems } from "./magic-xp.mjs";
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

function treasureSection(looted, xp, total) {
  if (!looted.length) return "";
  const rows = [...xp].map(([id, n]) => {
    const actor = game.actors.get(id);
    return `<li>${escape(actor.name)}: <strong>${n.toLocaleString()} XP</strong>${isHenchman(actor) ? ` (${t("Treasure.HalfShare")})` : ""}</li>`;
  }).join("");
  return `<p>${t("Treasure.SafetyIntro", { finds: findCount(looted.length), gp: total.toLocaleString() })}</p><ul>${rows}</ul>`;
}

function magicSection(magic) {
  if (!magic.length) return "";
  const rows = magic.map(m => {
    const who = { item: escape(m.item.name), name: escape(m.keeper.name), xp: m.keeperXp.toLocaleString() };
    return `<li>${t(m.now ? "MagicXp.PaysNow" : "MagicXp.Waits", who)}</li>`;
  }).join("");
  return `<p>${t("MagicXp.SafetyIntro")}</p><ul>${rows}</ul>`;
}

function awardsSection(awards) {
  if (!awards.length) return "";
  const rows = awards.map(a => `<li>${escape(a.text)}: <strong>${(Number(a.xp) || 0).toLocaleString()} XP</strong></li>`).join("");
  return `<p>${t("Awards.SafetyIntro", { count: awards.length, xp: arsAwardsXp().toLocaleString() })}</p><ul>${rows}</ul>`;
}

/** Show the shares and, if the GM agrees, hand them out. */
export async function backToSafety() {
  const looted = getLedger().finds.filter(f => f.looted);
  const found = waitingItems();
  const magic = homeOutcome(found);
  const awards = arsAwards();
  if (!looted.length && !magic.length && !awards.length) return ui.notifications.warn(t("Treasure.NothingLooted"));
  const xp = shares(looted);
  const total = looted.reduce((sum, f) => sum + f.gp, 0);

  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: t("Treasure.SafetyTitle"), icon: "fa-solid fa-house-flag" },
    content: `${awardsSection(awards)}${treasureSection(looted, xp, total)}${magicSection(magic)}<p class="hint">${t("Treasure.SafetyHint")}</p>`
  });
  if (!ok) return;

  if (looted.length) await bankTreasure(looted, xp, total);
  if (magic.length) {
    const { paid, waiting } = await bringHome(found);
    await log(t("MagicXp.Banked", { paid: paid.length, waiting: waiting.length }));
  }
  // Last, as ARS asks its own question and may leave some waiting (nobody here to receive them)
  if (awards.length) await grantArsAwards();
}

async function bankTreasure(looted, xp, total) {
  // ARS's own grant: adds to Un-Applied (and Total Earned) and posts its "Experience Awarded" card
  for (const [id, n] of xp) {
    const actor = game.actors.get(id);
    if (n >= 1 && actor) await game.party.awardExperienceToActor(actor, n);
  }
  await game.party.addLogEntry(t("Treasure.Award", { gp: total.toLocaleString(), finds: findCount(looted.length) }));

  const ids = new Set(looted.map(f => f.id));
  await changeLedger(ledger => {
    ledger.finds = ledger.finds.filter(f => !ids.has(f.id));
    ledger.banked.unshift({ id: foundry.utils.randomID(), gp: total, finds: looted, shares: Object.fromEntries(xp), banked: stamp() });
  });
  await log(t("Treasure.Banked", { gp: total.toLocaleString(), finds: findCount(looted.length) }));
}
