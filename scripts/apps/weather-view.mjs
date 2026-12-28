/* Dropdowns for terrain, climate and season on the dashboard. */
import { t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { calendariaActive } from "../calendaria.mjs";
import { currentWeather } from "../rules/terrain.mjs";
import { choices } from "./forms.mjs";

/** Terrain dropdown: the terrain list, then (for wandering monsters) the extra OSRIC tables. */
export function terrainChoices({ extras = false } = {}) {
  const c = DATA.config.compendium;
  const list = choices(c.terrains);
  if (!extras) return list;
  const group = t("Terrain.Extras");
  return [...list, ...c.terrainExtras.map(value => ({ value, label: value, group }))];
}

/** Climate and season pickers, and what they come to now. */
export function weatherView(state) {
  const now = currentWeather(state);
  const { climates, seasons } = DATA.config.weather;
  return {
    ...now,
    calendariaInstalled: calendariaActive(),
    useCalendaria: !!state.weather.calendaria,
    climates: choices(climates, value => t(`Terrain.Climate.${value}`)),
    seasons: choices(seasons, value => t(`Terrain.Season.${value}`)),
    climateLabel: t(`Terrain.Climate.${now.climate}`),
    seasonLabel: t(`Terrain.Season.${now.season}`)
  };
}
