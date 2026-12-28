/*
 * Searching for water, shelter or firewood. Everyone sent to search rolls d100 against the GM's
 * chance for the terrain, climate and season; more searchers, more chances. Water found by anyone
 * fills everyone's empty skins, and one more roll says whether it's tainted.
 */
import { roll } from "../../chat.mjs";
import { t } from "../../config.mjs";
import { party } from "../../party.mjs";
import { getState } from "../../state.mjs";
import { refill } from "../provisions/water.mjs";
import { currentWeather } from "../terrain.mjs";
import { chancesFor } from "./chances.mjs";

/** The party's terrain, climate and season, and how that reads on a card ("Temperate forest, spring"). */
export function whereNow(state = getState()) {
  const { climate, season } = currentWeather(state);
  const terrain = state.wandering.terrain;
  return {
    terrain, climate, season,
    label: t("Forage.Where", { climate: t(`Terrain.Climate.${climate}`), terrain, season: t(`Terrain.Season.${season}`) })
  };
}

/**
 * The chances for a search here, or null (with a warning) when the GM hasn't set them.
 * @param {string} kind
 * @param {object} where  From whereNow
 */
export function chancesHere(kind, where) {
  const chances = chancesFor(kind, where);
  if (!chances) ui.notifications.warn(t("Forage.NotSet", { search: t(`Forage.Chances.${kind}`), where: where.label }));
  return chances;
}

/** d100 against a chance, as a card line. */
export async function percentRoll(chance, key) {
  const die = await roll("1d100");
  const passed = die.total <= chance;
  return { die, passed, line: t(key, { roll: die.total, chance }) };
}

/**
 * Everyone searching rolls against the chance.
 * @param {{member: object}[]} entries
 * @param {number} chance
 * @returns {Promise<{lines: string[], rolls: Roll[], found: Set<string>}>}  found: the member ids who found it
 */
async function rollEach(entries, chance) {
  const lines = [];
  const rolls = [];
  const found = new Set();
  for (const { member } of entries) {
    const result = await percentRoll(chance, "Forage.Rolled");
    rolls.push(result.die);
    if (result.passed) found.add(member.id);
    lines.push(`<strong>${member.shortName}</strong>: ${result.line} ${t(result.passed ? "Forage.Yes" : "Forage.No")}`);
  }
  return { lines, rolls, found };
}

/** Shelter or firewood: each searcher finds it or doesn't. */
export async function searchFor(entries, chances) {
  const { lines, rolls, found } = await rollEach(entries, chances.find);
  if (chances.modifier) lines.unshift(t("Forage.WithModifier", { modifier: chances.modifier.signedString() }));
  return { lines, rolls, found };
}

/** Water: if anyone finds it, everyone's empty skins are filled, maybe with tainted water. */
export async function searchWater(entries, chances) {
  const { lines, rolls, found } = await rollEach(entries, chances.find);
  if (!found.size) {
    lines.push(`<strong>${t("Forage.WaterNone")}</strong>`);
    return { lines, rolls, found };
  }
  const bad = await percentRoll(chances.bad, "Forage.TaintRolled");
  rolls.push(bad.die);
  await refill(party(), { tainted: bad.passed });
  lines.push(bad.line, `<strong>${t(bad.passed ? "Forage.WaterTainted" : "Forage.WaterGood")}</strong>`);
  return { lines, rolls, found };
}
