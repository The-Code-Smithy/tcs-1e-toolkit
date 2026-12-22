/* What the Treasure panel and window show. */
import { campaignDay } from "../../campaign-day.mjs";
import { clockLabel } from "../../clock.mjs";
import { t } from "../../config.mjs";
import { priceGp } from "./coins.mjs";
import { lootedCount, lootedGear } from "./gear.mjs";
import { valueText } from "./gem-value.mjs";
import { getLedger } from "./ledger.mjs";
import { FOUND, isIdentified, waitingItems } from "./magic-xp.mjs";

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
    magicFoundCount: waitingItems().filter(m => m.state === FOUND).length,
    lootedGp: sum(looted).toLocaleString(),
    leftGp: sum(finds.filter(f => !f.looted)).toLocaleString()
  };
}

/** Looted gear not yet sold, for the Treasure window, with its list price to go by. */
export const gearView = () => lootedGear().map(item => ({
  actorId: item.parent.id,
  itemId: item.id,
  name: item.name,
  quantity: lootedCount(item),
  holder: item.parent.name,
  listed: priceGp(item) > 0 ? valueText(priceGp(item)) : "—"
}));

/** Magic items waiting to pay their keepers, for the Treasure window. */
export const magicView = () => waitingItems().map(({ item, state, xp }) => ({
  actorId: item.parent.id,
  itemId: item.id,
  name: item.name,
  alias: isIdentified(item) ? "" : item.system.alias,
  keeper: item.parent.name,
  xp: xp.toLocaleString(),
  status: t(state === FOUND ? "MagicXp.NotHome" : "MagicXp.AwaitingId")
}));
