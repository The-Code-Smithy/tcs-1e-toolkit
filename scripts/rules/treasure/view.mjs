/* What the Treasure panel and window show. */
import { campaignDay } from "../../campaign-day.mjs";
import { clockLabel } from "../../clock.mjs";
import { t } from "../../config.mjs";
import { getLedger } from "./ledger.mjs";

/** "Day 12 · 3 Fireseek, 576" (without the day when no campaign start is set). */
export function when(stamp) {
  const date = clockLabel(stamp.worldTime).day;
  const day = campaignDay(stamp.worldTime);
  return day === null ? date : `${t("Campaign.Day", { n: day })} · ${date}`;
}

/** "1 find" / "3 finds" */
export const findCount = n => t(n === 1 ? "Treasure.OneFind" : "Treasure.Finds", { n });

export function treasureView() {
  const { finds } = getLedger();
  const sum = list => list.reduce((n, f) => n + f.gp, 0);
  const looted = finds.filter(f => f.looted);
  return {
    lootedCount: looted.length,
    lootedGp: sum(looted).toLocaleString(),
    leftGp: sum(finds.filter(f => !f.looted)).toLocaleString()
  };
}
