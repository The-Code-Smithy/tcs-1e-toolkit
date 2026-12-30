/* Wandering monster checks and encounters: OSRIC dungeon, wilderness and town tables, or any world table. */
import { diceList, postCard, roll } from "../chat.mjs";
import { MODULE, t } from "../config.mjs";
import { DATA, rowFor, table } from "../data.mjs";
import { pad2 } from "../format.mjs";
import { getState, log, updateState } from "../state.mjs";
import { drawDeep, findTable, plain } from "../tables.mjs";
import { encounterTerrain } from "./terrain.mjs";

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
  const level = dungeon >= wanderingDeepest ? `${wanderingDeepest}+` : pad2(dungeon);
  return wandering.replace("{monster}", pad2(monster)).replace("{dungeon}", level);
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
      const rollTable = wandering.tableUuid ? await fromUuid(wandering.tableUuid) : null;
      return { rollTable, name: wandering.tableUuid, place: rollTable?.name };
    case "wilderness": {
      const terrain = encounterTerrain(state);
      const name = c.wilderness.replace("{terrain}", terrain);
      parts.push(`<p>${t("Wandering.WildernessHeading", { terrain })}</p>`);
      return { rollTable: await findTable(name), name, overland: true, place: terrain };
    }
    case "urban": {
      const night = isNight(wandering);
      const name = night ? c.urban.night : c.urban.day;
      parts.push(`<p>${t(night ? "Wandering.UrbanNight" : "Wandering.UrbanDay")}</p>`);
      return { rollTable: await findTable(name), name, place: t(night ? "Wandering.UrbanNight" : "Wandering.UrbanDay") };
    }
    default: {
      const ml = await monsterLevel(state.dungeonLevel);
      rolls.push(ml.roll);
      parts.push(`<p>${t("Wandering.MonsterLevel", { level: ml.level, roll: ml.roll.total })}</p>`);
      const name = wanderingTableName(ml.level, state.dungeonLevel);
      return {
        rollTable: await findTable(name), name, place: t("Wandering.DungeonPlace", { level: state.dungeonLevel }),
        fallback: t("Wandering.MonsterLevelShort", { level: ml.level })
      };
    }
  }
}

/** The first plain sentence of the results, e.g. "4 dryad(s) are encountered away from their lair". */
function headlineOf(lines) {
  const text = lines.find(line => !line.includes("content-link") && plain(line).length > 3);
  if (!text) return null;
  const sentence = plain(text).replace(/\.$/, "");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** A monster's link with its portrait. Drag it onto the map to place a token (Foundry imports it). */
async function monsterChip({ uuid, name }) {
  const doc = await fromUuid(uuid).catch(() => null);
  const html = await foundry.applications.ux.TextEditor.implementation.enrichHTML(`@UUID[${uuid}]{${name}}`, { documents: true });
  const img = doc?.img ? `<img src="${doc.img}" alt="">` : "";
  return html
    .replace("content-link", "content-link tcs1e-monster")
    .replace(/<i\b[^>]*><\/i>/, img)
    .replace(/data-tooltip="[^"]*"/, `data-tooltip="${t("Wandering.DragTip")}"`);
}


/**
 * Who meets what. The card leads with a one-line summary and the monsters as draggable links; the
 * rest (sub-tables, full text, dice) is folded under Details. Surprise, distance and direction come
 * when the party rolls for surprise (encounters.mjs, the Encounters panel).
 */
export async function rollEncounter({ quietRolls = [], setup } = {}) {
  const current = getState();
  // A reroll repeats the original's place, even if the panel has changed since
  const state = setup
    ? { ...current, dungeonLevel: setup.dungeonLevel, wandering: { ...current.wandering, ...setup.wandering } }
    : current;
  const shownRolls = [...quietRolls];
  const where = [];
  const details = [];
  let trace = [];

  const { rollTable, name, overland, fallback, place } = await encounterTable(state, shownRolls, where);
  let refs = { distance: [], direction: [], actors: [], trace: [] };
  let headline;
  if (rollTable instanceof RollTable) {
    const drawn = await drawDeep(rollTable);
    refs = drawn.refs;
    trace = refs.trace;
    headline = headlineOf(drawn.lines) || refs.actors.map(a => a.name).join(", ") || rollTable.name;
    details.push(`<p>${drawn.lines.join("<br>")}</p>`);
  } else {
    details.push(`<p class="tcs1e-warn">${t("Wandering.NoTable", { name })}</p>`);
    headline = fallback ?? t("Wandering.NoTable", { name });
  }

  // Surprise, distance and direction wait for the party's own surprise roll (Encounters panel): the
  // monsters' die is rolled now, and the tables the encounter table points at are kept for then
  const monsterDie = await roll("1d6");
  shownRolls.push(monsterDie);
  const facts = [`<li><strong>${t("Surprise.Title")}</strong> ${t("Encounters.Waiting")}</li>`];
  await updateState(next => {
    next.encounter = {
      headline: plain(headline),
      monsterDie: monsterDie.total,
      outdoors: !!overland,
      terrain: encounterTerrain(state),
      distance: refs.distance.map(tbl => tbl.uuid),
      direction: refs.direction.map(tbl => tbl.uuid)
    };
  });

  const chips = (await Promise.all(refs.actors.slice(0, 12).map(monsterChip))).join("");
  const dice = diceList(trace);
  const body = `
    ${where.length ? `<p class="tcs1e-where">${where.map(plain).join(" · ")}</p>` : ""}
    <p class="tcs1e-result">${headline}</p>
    ${chips ? `<div class="tcs1e-monsters">${chips}</div>` : ""}
    <ul class="tcs1e-facts">${facts.join("")}</ul>
    <details class="tcs1e-details">
      <summary>${t("Wandering.Details")}</summary>
      ${details.join("")}
      <ul class="tcs1e-dice">${dice}<li>${t("Surprise.Monsters")}: d6 → ${monsterDie.total}</li></ul>
    </details>
    <button type="button" class="tcs1e-reroll" data-tcs1e-reroll><i class="fa-solid fa-rotate"></i> ${t("Wandering.Reroll")}</button>`;
  const { terrain, urbanTime, tableUuid } = state.wandering;
  const wandering = { mode: wanderingMode(state.wandering), terrain, tableTerrain: encounterTerrain(state), urbanTime, tableUuid };
  const flags = { [MODULE]: { encounter: { dungeonLevel: state.dungeonLevel, wandering } } };

  // Only the check and surprise dice go on the message, so Dice So Nice doesn't throw a dozen hidden table rolls
  await postCard({ title: t("Wandering.Encounter"), body, rolls: shownRolls, icon: "fa-solid fa-dragon", flags });
  const short = headline.length > 100 ? `${headline.slice(0, 97)}…` : headline;
  await log(`${t("Wandering.Encounter")} ${short}${place ? ` (${place})` : ""}`, { kind: "danger" });
}

/** Roll a card's encounter again with the same settings, and mark the old card as rerolled. */
export async function rerollEncounter(message) {
  const setup = message.getFlag(MODULE, "encounter");
  if (!setup || message.getFlag(MODULE, "rerolled")) return;
  await message.setFlag(MODULE, "rerolled", true);
  await rollEncounter({ setup });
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
  await log(t("Wandering.QuietLog", { turn: getState().turn }));
}
