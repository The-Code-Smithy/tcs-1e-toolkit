/*
 * Rations that go off. A batch keeps for a set number of days, then rolls each day: a fresh batch
 * can turn tainted, a tainted one spoiled. Tainted food looks fine; only the GM sees it. Food on the
 * carts and pack animals travelling with the party goes off too.
 */
import { dayOf, shortDate } from "../../clock.mjs";
import { MODULE, t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { quantity, updateItems } from "../../items.mjs";
import { membersWithActors } from "../../party.mjs";
import { addLog, log, updateState } from "../../state.mjs";
import { carrierActorsWith } from "../carriers/carrier.mjs";
import { noticesTaint } from "../sickness/catching.mjs";
import { mealsOf } from "./packs.mjs";
import { batchesOf, keepsOf, mealsIn, provisions, rationUpdate } from "./rations.mjs";

/** The keeping rule for a ration: iron rations keep far longer than standard ones. */
const keepRule = item => provisions().spoilage[keepsOf(item)];

/** Everyone whose food goes off as the days pass: the members, then the carriers travelling with them. */
const foodHolders = members => [
  ...membersWithActors(members).map(({ member, actor }) => ({ name: member.shortName, actor })),
  ...carrierActorsWith(members).map(actor => ({ name: actor.name, actor }))
];

/** Roll today's spoilage for one batch. Returns log lines for any change. */
function rollBatch(batch, rule, today, describeTurn) {
  const lines = [];
  const from = Math.max(batch.checked ?? 0, dayOf(batch.t) + rule.keepsDays);
  for (let day = from + 1; day <= today && batch.state !== "spoiled"; day++) {
    if (Math.ceil(CONFIG.Dice.randomUniform() * 100) > rule.dailyChance) continue;
    batch.state = batch.state === "fresh" ? "tainted" : "spoiled";
    lines.push(describeTurn(batch));
  }
  batch.checked = Math.max(batch.checked ?? 0, today);
  return lines;
}

/** As the days pass, rations past their keeping time may turn. Rolled once per day per batch. */
export async function checkSpoilage(members) {
  if (!isActiveGM()) return;
  const today = dayOf();
  const turned = [];
  for (const { name, actor } of foodHolders(members)) {
    const updates = [];
    const taintedItems = new Set();
    for (const item of mealsOf(actor)) {
      const before = JSON.stringify(item.getFlag(MODULE, "batches") ?? []);
      const batches = batchesOf(item);
      const describeTurn = batch => {
        if (batch.state === "tainted") taintedItems.add(item.name);
        return t(batch.state === "tainted" ? "Rations.LogTurnedTainted" : "Rations.LogTurnedSpoiled",
          { name, n: batch.n, item: item.name, date: shortDate(batch.t) });
      };
      for (const batch of batches) turned.push(...rollBatch(batch, keepRule(item), today, describeTurn));
      if (JSON.stringify(batches) !== before) updates.push(rationUpdate(item, quantity(item), batches));
    }
    await updateItems(actor, updates);
    // Only a character can smell it going off
    if (actor.type !== "character") continue;
    for (const item of taintedItems) {
      if (await noticesTaint(actor)) turned.push(t("Sickness.Noticed", { name, item }));
    }
  }
  if (turned.length) await updateState(state => turned.forEach(text => addLog(state, text, { kind: "warn" })));
}

/** Throw away rations that are plainly spoiled. */
export async function discardSpoiled(members) {
  const tossed = [];
  for (const { name, actor } of foodHolders(members)) {
    let count = 0;
    const updates = mealsOf(actor).flatMap(item => {
      const batches = batchesOf(item);
      const bad = mealsIn(batches, "spoiled");
      if (!bad) return [];
      count += bad;
      return [rationUpdate(item, quantity(item) - bad, batches.filter(b => b.state !== "spoiled"))];
    });
    if (await updateItems(actor, updates)) tossed.push(`${name} ${count}`);
  }
  if (tossed.length) await log(t("Rations.LogDiscard", { names: tossed.join(", ") }));
}
