/* Wandering monster checks and encounters: OSRIC dungeon, wilderness and town tables, or any world table. */
import { postCard, roll } from "../chat.mjs";
import { t } from "../config.mjs";
import { DATA, rowFor, table } from "../data.mjs";
import { addLog, getState, updateState } from "../state.mjs";
import { drawDeep, drawDistance, findTable, plain } from "../tables.mjs";

const pad = n => String(n).padStart(2, "0");

const inRange = (range, value) => {
  if (!range || range === "-") return false;
  const [lo, hi = lo] = String(range).split("-").map(Number);
  return value >= lo && value <= hi;
};

/** d12 on the dungeon level's row of the matrix -> monster level. */
export async function monsterLevel(dungeonLevel) {
  const row = rowFor("encounters.dungeonMatrix", dungeonLevel);
  const d12 = await roll("1d12");
  const columns = table("encounters.dungeonMatrix").columns.slice(1);
  const column = columns.find(col => inRange(row?.[col.key], d12.total));
  return { roll: d12, level: column ? Number(column.label) : 1 };
}

function wanderingTableName(monster, dungeon) {
  const { wandering, wanderingDeepest } = DATA.config.compendium;
  const level = dungeon >= wanderingDeepest ? `${wanderingDeepest}+` : pad(dungeon);
  return wandering.replace("{monster}", pad(monster)).replace("{dungeon}", level);
}

/** Where encounters come from. Older saved states used `source` instead of `mode`. */
export function wanderingMode(wandering) {
  if (wandering.mode) return wandering.mode;
  return wandering.source === "table" && wandering.tableUuid ? "table" : "dungeon";
}

/** Day or night for town encounters: the GM's choice, else the clock. */
export function isNight(wandering) {
  if (wandering.urbanTime === "day") return false;
  if (wandering.urbanTime === "night") return true;
  const [dawn, dusk] = DATA.config.compendium.dayHours;
  const { hour } = game.time.calendar.timeToComponents(game.time.worldTime);
  return hour < dawn || hour >= dusk;
}

/** The table to roll on, plus a heading for the card, for the current mode. */
async function encounterTable(state, rolls, parts) {
  const { wandering } = state;
  const c = DATA.config.compendium;
  switch (wanderingMode(wandering)) {
    case "table":
      return { rollTable: wandering.tableUuid ? await fromUuid(wandering.tableUuid) : null, name: wandering.tableUuid };
    case "wilderness": {
      const name = c.wilderness.replace("{terrain}", wandering.terrain);
      parts.push(`<p>${t("Wandering.WildernessHeading", { terrain: wandering.terrain })}</p>`);
      return { rollTable: await findTable(name), name, overland: true };
    }
    case "urban": {
      const night = isNight(wandering);
      const name = night ? c.urban.night : c.urban.day;
      parts.push(`<p>${t(night ? "Wandering.UrbanNight" : "Wandering.UrbanDay")}</p>`);
      return { rollTable: await findTable(name), name };
    }
    default: {
      const ml = await monsterLevel(state.dungeonLevel);
      rolls.push(ml.roll);
      parts.push(`<p>${t("Wandering.MonsterLevel", { level: ml.level, roll: ml.roll.total })}</p>`);
      const name = wanderingTableName(ml.level, state.dungeonLevel);
      return { rollTable: await findTable(name), name, fallback: t("Wandering.MonsterLevelShort", { level: ml.level }) };
    }
  }
}

/** Who meets what: monster, surprise, distance, direction. Posts a card and logs it. */
export async function rollEncounter({ quietRolls = [] } = {}) {
  const state = getState();
  const c = DATA.config.compendium;
  const rolls = [...quietRolls];
  const parts = [];
  let summary;

  const { rollTable, name, overland, fallback } = await encounterTable(state, rolls, parts);
  let refs = { distance: [], direction: [] };
  if (rollTable instanceof RollTable) {
    const drawn = await drawDeep(rollTable);
    refs = drawn.refs;
    rolls.push(...drawn.rolls);
    if (wanderingMode(state.wandering) === "table") parts.push(`<p><strong>${rollTable.name}</strong></p>`);
    parts.push(`<p>${drawn.lines.join("<br>")}</p>`);
    // The log gets the gist: the first two lines, cut short
    const gist = plain(drawn.lines.slice(0, 2).join(" "));
    summary = gist.length > 140 ? `${gist.slice(0, 137)}…` : gist;
  } else {
    parts.push(`<p class="tcs1e-warn">${t("Wandering.NoTable", { name })}</p>`);
    summary = fallback;
  }

  // Surprise first: in a dungeon or town, a surprised party meets the foe closer
  const { partySurprised = 2, monstersSurprised = 2 } = state.ui;
  const [partyDie, monsterDie] = await Promise.all([roll("1d6"), roll("1d6")]);
  rolls.push(partyDie, monsterDie);
  const surprised = partyDie.total <= partySurprised;
  const seg = (die, on) => (die.total <= on ? t("Surprise.Segments", { n: die.total }) : t("Surprise.NotSurprised"));
  parts.push(`<p>${t("Surprise.Party")}: ${partyDie.total} (${seg(partyDie, partySurprised)}) · ${t("Surprise.Monsters")}: ${monsterDie.total} (${seg(monsterDie, monstersSurprised)})</p>`);

  // Distance: the table the encounter table points at, else the usual one for the mode
  const pick = (list, word) => list.find(tbl => tbl.name.includes(word));
  let distanceTable = (surprised && pick(refs.distance, "(Surprised)")) || pick(refs.distance, "(Normal)") || refs.distance[0];
  if (!distanceTable && !overland) distanceTable = await findTable(surprised ? c.distanceIndoorsSurprised : c.distanceIndoors);
  if (distanceTable) {
    const distance = await drawDistance(distanceTable);
    rolls.push(...distance.rolls);
    refs.direction.push(...distance.refs.direction);
    const text = distance.yards !== undefined ? t("Wandering.Yards", { n: distance.yards }) : distance.lines.join(" ");
    if (text) parts.push(`<p>${t("Wandering.Distance")}: ${text}</p>`);
  }

  const directionTable = refs.direction[0] ?? await findTable(overland ? c.directionOverland : c.direction);
  if (directionTable) {
    const direction = await drawDeep(directionTable);
    rolls.push(...direction.rolls);
    parts.push(`<p><em>${direction.lines.join(" ")}</em></p>`);
  }

  await postCard({ title: t("Wandering.Encounter"), body: parts.join(""), rolls, icon: "fa-solid fa-dragon" });
  await updateState(s => addLog(s, `${t("Wandering.Encounter")}: ${summary ?? "?"}`, { kind: "danger" }));
}

/**
 * One check: roll the die, encounter on chance or less.
 * @param {object} [options]
 * @param {boolean} [options.announce]  Post a card even when nothing turns up
 */
export async function check({ announce = true } = {}) {
  const { wandering } = getState();
  const die = await roll(`1d${wandering.die}`);
  const hit = die.total <= wandering.chance;
  if (hit) return rollEncounter({ quietRolls: [die] });
  if (announce) {
    await postCard({
      title: t("Wandering.Check"),
      body: `<p>${t("Wandering.Quiet", { roll: die.total, chance: wandering.chance, die: wandering.die })}</p>`,
      rolls: [die], icon: "fa-solid fa-dragon"
    });
  }
  await updateState(s => addLog(s, t("Wandering.QuietLog", { turn: s.turn })));
}
