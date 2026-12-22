/* Coins an actor carries, and what they're worth in gold pieces (1 XP per gp, OSRIC). */

export const DENOMINATIONS = ["pp", "gp", "ep", "sp", "cp"];

/** Copper value of each coin, for the ARS variant in use. */
export const rates = () => {
  const table = CONFIG.ARS?.currencyValue ?? {};
  return table[game.settings.get("ars", "systemVariant")] ?? table[0] ?? { cp: 1, sp: 10, ep: 100, gp: 200, pp: 1000 };
};

/** Two sets of coins together (anything that isn't a coin is left out). */
export function addCoins(a, b) {
  const coins = { ...a };
  for (const [denomination, amount] of Object.entries(b ?? {})) {
    const n = Math.floor(Number(amount) || 0);
    if (DENOMINATIONS.includes(denomination) && n > 0) coins[denomination] = (coins[denomination] ?? 0) + n;
  }
  return coins;
}

/** Coins by denomination in a list of items. */
export const coinsIn = items => [...items].filter(item => item.type === "currency")
  .reduce((coins, item) => addCoins(coins, { [item.system.cost?.currency]: item.system.quantity }), {});

/** Coins an actor carries: currency items, plus the older coin fields some sheets still carry. */
export const coinsOf = actor => addCoins(coinsIn(actor?.items ?? []), actor?.system?.currency);

/** Whole gold pieces the coins are worth. */
export function gpValue(coins) {
  const rate = rates();
  const copper = Object.entries(coins).reduce((sum, [denomination, n]) => sum + n * (rate[denomination] ?? 0), 0);
  return Math.floor(copper / rate.gp);
}

/** The price typed on one of an item, in gp (0 when none). */
export function priceGp(item) {
  const cost = item.system.cost ?? {};
  const rate = rates();
  return ((Number(cost.value) || 0) * (rate[cost.currency] ?? rate.gp)) / rate.gp;
}

/** Whole gold pieces a find is worth: its coins and its appraised stones. */
export const findWorth = ({ coins, stones }) => Math.floor(gpValue(coins) + stones.reduce((sum, s) => sum + s.gp, 0));

/** "1,000 gp, 40 sp" */
export const coinText = coins => DENOMINATIONS.filter(d => coins[d]).map(d => `${coins[d].toLocaleString()} ${d}`).join(", ");
