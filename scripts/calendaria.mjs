/* Season and climate zone from the Calendaria module, when it's installed and active. */

const api = () => (game.modules.get("calendaria")?.active ? globalThis.CALENDARIA?.api ?? null : null);

/** Whether Calendaria is there to read from. */
export const calendariaActive = () => !!api();

/**
 * The key from a list that a Calendaria name matches ("CALENDARIA.Season.Autumn", "Subtropical", a custom
 * name). Longer keys are tried first, so "subarctic" isn't taken for "arctic".
 */
function matchKey(keys, ...names) {
  const text = names.filter(Boolean).map(name => `${name} ${game.i18n.localize(name)}`).join(" ").toLowerCase()
    .replace(/\bfall\b/, "autumn");
  return [...keys].sort((a, b) => b.length - a.length).find(key => text.includes(key)) ?? null;
}

/** The climate zone for the active scene: the scene's own override, else the calendar's active zone. */
function activeZone(cal) {
  const override = game.scenes?.active?.getFlag("calendaria", "climateZoneOverride");
  if (override === "none") return null;
  if (override) {
    const zone = cal.getCalendarZones?.()?.find(z => z.id === override);
    if (zone) return zone;
  }
  return cal.getActiveZone?.() ?? null;
}

/**
 * Today's season and the scene's climate, as keys from the given lists, or null where Calendaria has
 * nothing that matches.
 * @param {{climates: string[], seasons: string[]}} keys
 * @returns {{climate: string|null, season: string|null}}
 */
export function calendariaWeather({ climates, seasons }) {
  const cal = api();
  if (!cal) return { climate: null, season: null };
  const season = cal.getCurrentSeason?.();
  const zone = activeZone(cal);
  return {
    season: season ? matchKey(seasons, season.seasonalType, season.name) : null,
    climate: zone ? matchKey(climates, zone.id, zone.name) : null
  };
}
