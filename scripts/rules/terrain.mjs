/* Where the party is: terrain (the GM's pick), climate and season (picked, or read from Calendaria). */
import { calendariaActive, calendariaWeather } from "../calendaria.mjs";
import { DATA } from "../data.mjs";

/**
 * Climate and season now. With "Use Calendaria for Weather" ticked (and Calendaria active) they come
 * from Calendaria; anything it can't give falls back to the dropdown.
 * @param {object} state  Dashboard state
 * @returns {{climate: string, season: string, calendaria: boolean, fromCalendaria: {climate: boolean, season: boolean}}}
 */
export function currentWeather(state) {
  const picked = state.weather;
  const calendaria = calendariaActive() && !!picked.calendaria;
  const read = calendaria ? calendariaWeather(DATA.config.weather) : {};
  return {
    climate: read.climate ?? picked.climate,
    season: read.season ?? picked.season,
    calendaria,
    fromCalendaria: { climate: !!read.climate, season: !!read.season }
  };
}

/**
 * The OSRIC Compendium wilderness table's terrain for a terrain and climate (Swamp is Wetlands, a
 * tropical Forest is Jungle). Anything not mapped is its own table.
 */
export function tableTerrain(terrain, climate) {
  const mapped = DATA.config.compendium.terrainTables[terrain];
  if (typeof mapped === "string") return mapped;
  return mapped?.[climate] ?? terrain;
}

/** The wilderness table's terrain for the dashboard now. A reroll keeps the table its card used. */
export const encounterTerrain = state => state.wandering.tableTerrain
  ?? tableTerrain(state.wandering.terrain, currentWeather(state).climate);
