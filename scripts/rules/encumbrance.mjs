/*
 * How much a character can carry before each ARS encumbrance band, from ARS's own Strength table,
 * so the dashboard's load bar agrees with the band ARS names.
 *   Variants 0 and 1 (1e): the Strength weight allowance plus 35, 70, 105 and 150 lb end the
 *   unencumbered, light, moderate and heavy bands; anything more is severe.
 *   Variant 2 (2e): the Strength row lists the limits itself.
 */
const STEPS_1E = [35, 70, 105, 150];

/** The Strength table row ARS uses: 18/50, 18/75 and so on have rows of their own. */
function strengthRow(table, strength) {
  const score = Number(strength);
  if (score > 25 && table[score]) return table[score];
  return table[Math.clamp(Math.round(score) || 1, 1, 25)] ?? table[1];
}

/** The weights (lb) at which each band ends, lightest first. */
export function bandLimits(actor) {
  const variant = Number(game.settings.get("ars", "systemVariant"));
  const tables = CONFIG.ARS?.strengthTable ?? {};
  const table = tables[variant] ?? tables[0];
  if (!table) return [...STEPS_1E];
  const row = strengthRow(table, actor.computedStrengthValue);
  if (variant === 2) return row.slice(6, 11).map(Number);
  const allowance = Number(row[2]) || 0;
  return STEPS_1E.map(step => step + allowance);
}

/**
 * The load bar: full at the last limit, with a tick where each earlier band ends.
 * @returns {{ pct: number, ticks: number[], limitText: string }}
 */
export function loadBar(carried, limits) {
  const full = limits.at(-1) || 1;
  return {
    pct: Math.clamp(Math.round((carried / full) * 100), 0, 100),
    ticks: limits.slice(0, -1).map(limit => Math.round((limit / full) * 100)),
    limitText: limits.map(limit => `${Math.round(limit)}`).join(" / ")
  };
}
