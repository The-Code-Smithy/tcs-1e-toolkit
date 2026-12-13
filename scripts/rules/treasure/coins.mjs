/* Coins an actor carries, and what they're worth in gold pieces (1 XP per gp, OSRIC). */

export const DENOMINATIONS = ["pp", "gp", "ep", "sp", "cp"];

/** Copper value of each coin, for the ARS variant in use. */
export const rates = () => {
  const table = CONFIG.ARS?.currencyValue ?? {};
  return table[game.settings.get("ars", "systemVariant")] ?? table[0] ?? { cp: 1, sp: 10, ep: 100, gp: 200, pp: 1000 };
};

/** Coins by denomination: currency items, plus the older coin fields some sheets still carry. */
export function coinsOf(actor) {
  const coins = {};
  const add = (denomination, amount) => {
    const n = Math.floor(Number(amount) || 0);
    if (DENOMINATIONS.includes(denomination) && n > 0) coins[denomination] = (coins[denomination] ?? 0) + n;
  };
  for (const item of actor?.items ?? []) {
    if (item.type === "currency") add(item.system.cost?.currency, item.system.quantity);
  }
  for (const [denomination, amount] of Object.entries(actor?.system?.currency ?? {})) add(denomination, amount);
  return coins;
}

/** Whole gold pieces the coins are worth. */
export function gpValue(coins) {
  const rate = rates();
  const copper = Object.entries(coins).reduce((sum, [denomination, n]) => sum + n * (rate[denomination] ?? 0), 0);
  return Math.floor(copper / rate.gp);
}

/** "1,000 gp, 40 sp" */
export const coinText = coins => DENOMINATIONS.filter(d => coins[d]).map(d => `${coins[d].toLocaleString()} ${d}`).join(", ");
