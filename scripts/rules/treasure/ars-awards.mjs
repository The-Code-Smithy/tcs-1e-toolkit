/*
 * ARS's own experience awards: monsters ARS marks defeated, and any award the GM adds in its Party
 * Tracker. ARS works out the amounts and how they are shared (away members, henchmen); the XP
 * Ledger only lists them and asks ARS to grant them at Back to safety, with the treasure.
 */
import { t } from "../../config.mjs";

/** The setting ARS keeps its waiting awards in. */
export const ARS_AWARDS = "ars.partyAwards";

/** @returns {Array<{text: string, xp: number, targetId: string|null}>} awards waiting in ARS */
export const arsAwards = () => game.party?.getAwards?.() ?? [];

const xpOf = award => Number(award.xp) || 0;

export const arsAwardsXp = () => arsAwards().reduce((sum, award) => sum + xpOf(award), 0);

/** Rows for the ledger: what the award is for, its XP, and who it is for (the party, or one character). */
export const arsAwardsView = () => arsAwards().map(award => ({
  text: award.text,
  xp: xpOf(award).toLocaleString(),
  to: award.targetId ? (game.actors.get(award.targetId)?.name ?? "?") : t("Awards.Party")
}));

/** ARS grants them with its own split and its own confirmation; any nobody can receive stay waiting. */
export const grantArsAwards = () => game.party?.applyAwards?.();
