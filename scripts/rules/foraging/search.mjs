/*
 * Searching for water, shelter or firewood. A player says what they're looking for; the GM clicks
 * and the toolkit rolls d100 against the GM's chance for the terrain, climate and season. Water
 * found fills everyone's empty skins; a second roll says whether it's tainted. Water searches are
 * counted for the day, so the GM can see how many have been made.
 */
import { postCard, roll } from "../../chat.mjs";
import { t } from "../../config.mjs";
import { dayOf } from "../../clock.mjs";
import { party } from "../../party.mjs";
import { getState, log, updateState } from "../../state.mjs";
import { refill } from "../provisions/water.mjs";
import { currentWeather } from "../terrain.mjs";
import { chancesFor } from "./chances.mjs";

const ICONS = { water: "fa-solid fa-droplet", shelter: "fa-solid fa-tent", firewood: "fa-solid fa-tree", food: "fa-solid fa-seedling" };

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

/** Water searches made today (the count starts again each day). */
export const waterSearchesToday = (state = getState()) => (state.forage?.day === dayOf() ? state.forage.water ?? 0 : 0);

/** A search card, plus its log line. */
export async function searchCard(kind, { title, lines, rolls, logLine }) {
  await postCard({ title, body: lines.map(line => `<p>${line}</p>`).join(""), rolls, icon: ICONS[kind] });
  await log(logLine);
}

/**
 * The party searches for water, shelter or firewood.
 * @param {"water"|"shelter"|"firewood"} kind
 */
export async function search(kind) {
  const where = whereNow();
  const chances = chancesHere(kind, where);
  if (!chances) return;
  const name = t(`Forage.Chances.${kind}`);
  const find = await percentRoll(chances.find, "Forage.Rolled");
  const rolls = [find.die];
  const lines = [where.label];
  if (chances.modifier) lines.push(t("Forage.WithModifier", { modifier: chances.modifier.signedString() }));
  lines.push(find.line);

  let result = find.passed ? t("Forage.Found", { search: name }) : t("Forage.NotFound", { search: name });
  if (kind === "water") {
    const count = waterSearchesToday() + 1;
    await updateState(state => { state.forage = { day: dayOf(), water: count }; });
    lines.unshift(t("Forage.WaterCount", { n: count }));
    if (find.passed) {
      const bad = await percentRoll(chances.bad, "Forage.TaintRolled");
      rolls.push(bad.die);
      lines.push(bad.line);
      result = bad.passed ? t("Forage.WaterTainted") : t("Forage.WaterGood");
      await refill(party(), { tainted: bad.passed });
    }
  }
  lines.push(`<strong>${result}</strong>`);
  await searchCard(kind, { title: t("Forage.SearchTitle", { search: name }), lines, rolls, logLine: `${t("Forage.SearchTitle", { search: name })}: ${result}` });
}
