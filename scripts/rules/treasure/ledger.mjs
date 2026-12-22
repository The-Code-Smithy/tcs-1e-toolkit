/*
 * The treasure ledger: coins, gems and jewellery the party has found but not yet brought back to
 * safety ("finds"), and what has been brought home ("banked"). Kept in one hidden world setting;
 * only a GM writes it.
 */
import { trackerMembers } from "../../ars-party.mjs";
import { getSetting, setSetting, t } from "../../config.mjs";
import { serialQueue } from "../../queue.mjs";
import { addCoins, findWorth } from "./coins.mjs";

export const getLedger = () => foundry.utils.mergeObject({ finds: [], banked: [] }, getSetting("treasure") ?? {}, { inplace: false });

const enqueue = serialQueue("treasure ledger update");

/** Change the ledger; calls run one after another so quick clicks don't overwrite each other. */
export function changeLedger(change) {
  return enqueue(async () => {
    if (!game.user.isGM) return;
    const ledger = getLedger();
    await change(ledger);
    await setSetting("treasure", ledger);
  });
}

/** When something happened: world time (shown as a calendar date and campaign day) and the real date. */
export const stamp = () => ({ worldTime: game.time.worldTime, real: new Date().toLocaleDateString() });

/**
 * Record a find. It starts as looted (the GM unticks bodies the party left behind); not XP until
 * it is brought back to safety.
 * @param {object} find  { source, sourceId, coins, stones: [{ name, quantity, gp, working }], gp, present: [{ id, name }] }
 */
export const addFind = find => changeLedger(ledger => {
  ledger.finds.push({ id: foundry.utils.randomID(), looted: true, ...find, found: stamp() });
});

const sameParty = (a, b) => a.length === b.length && a.every(p => b.some(q => q.id === p.id));

/**
 * Record loot taken from a chest. More from the same chest, with the same party there, adds to the
 * same find (and to any value the GM typed over it).
 * @param {object} loot  { source, sourceId, coins, stones, present }, as for addFind
 */
export const addLoot = loot => changeLedger(ledger => {
  const find = ledger.finds.find(f => f.sourceId === loot.sourceId && sameParty(f.present, loot.present));
  if (!find) {
    ledger.finds.push({ id: foundry.utils.randomID(), looted: true, ...loot, gp: findWorth(loot), found: stamp() });
    return;
  }
  const before = findWorth(find);
  find.coins = addCoins(find.coins, loot.coins);
  find.stones = [...find.stones, ...loot.stones];
  find.gp += findWorth(find) - before;
});

/**
 * Something the party sold: the price counts as treasure taken (DMG p. 85), a looted find shared
 * among the party at the next Back to safety.
 */
export const addSale = (item, gp) => addFind({
  source: t("Treasure.SoldSource", { item: item.name }), sourceId: null, coins: {}, stones: [], gp,
  present: trackerMembers().map(actor => ({ id: actor.id, name: actor.name }))
});

export const updateFind = (id, change) => changeLedger(ledger => {
  const find = ledger.finds.find(f => f.id === id);
  if (find) change(find);
});

export const removeFind = id => changeLedger(ledger => {
  ledger.finds = ledger.finds.filter(f => f.id !== id);
});

/** Has this token already been recorded (found or banked)? */
export const recorded = sourceId => {
  const { finds, banked } = getLedger();
  return finds.some(f => f.sourceId === sourceId) || banked.some(b => b.finds?.some(f => f.sourceId === sourceId));
};
