/*
 * The treasure ledger: coins, gems and jewellery the party has found but not yet brought back to
 * safety ("finds"), and what has been brought home ("banked"). Kept in one hidden world setting;
 * only a GM writes it.
 */
import { getSetting, setSetting } from "../../config.mjs";
import { addCoins, findWorth } from "./coins.mjs";

export const getLedger = () => foundry.utils.mergeObject({ finds: [], banked: [] }, getSetting("treasure") ?? {}, { inplace: false });

let queue = Promise.resolve();

/** Change the ledger; calls run one after another so quick clicks don't overwrite each other. */
export function changeLedger(change) {
  queue = queue.then(async () => {
    if (!game.user.isGM) return;
    const ledger = getLedger();
    await change(ledger);
    await setSetting("treasure", ledger);
  }).catch(err => console.error("TCS 1e Toolkit | treasure ledger update failed", err));
  return queue;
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
