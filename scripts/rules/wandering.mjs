/* Wandering monster checks and encounters: OSRIC dungeon, wilderness and town tables, or any world table. */
import { postCard, roll } from "../chat.mjs";
import { MODULE, t } from "../config.mjs";
import { DATA, rowFor, table } from "../data.mjs";
import { addLog, getState, updateState } from "../state.mjs";
import { drawDeep, drawDistance, findTable, plain } from "../tables.mjs";
import { party } from "../party.mjs";
import { surpriseChances, surpriseRange } from "./encounter.mjs";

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
      const rollTable = wandering.tableUuid ? await fromUuid(wandering.tableUuid) : null;
      return { rollTable, name: wandering.tableUuid, place: rollTable?.name };
    case "wilderness": {
      const name = c.wilderness.replace("{terrain}", wandering.terrain);
      parts.push(`<p>${t("Wandering.WildernessHeading", { terrain: wandering.terrain })}</p>`);
      return { rollTable: await findTable(name), name, overland: true, place: wandering.terrain };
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

const shortDistance = text => {
  const m = plain(text).match(/(\d+)\s*(feet|foot|ft|yards?|yd)/i);
  return m ? `${m[1]} ${/^y/i.test(m[2]) ? "yd" : "ft"}` : plain(text);
};
const shortDirection = text => {
  const p = plain(text);
  const m = p.match(/from (\d+ o'clock)/i) ?? p.match(/to the ([a-z-]+)/i);
  return m ? m[1].replace(/O'Clock/i, "o'clock") : p;
};

/**
 * Who meets what. The card leads with a one-line summary, the monsters as draggable links, and
 * surprise, distance and direction; the rest (sub-tables, full text, dice) is folded under Details.
 */
export async function rollEncounter({ quietRolls = [], setup } = {}) {
  const current = getState();
  // A reroll repeats the original's place, even if the panel has changed since
  const state = setup
    ? { ...current, dungeonLevel: setup.dungeonLevel, wandering: { ...current.wandering, ...setup.wandering } }
    : current;
  const c = DATA.config.compendium;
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

  // Surprise first: in a dungeon or town, a surprised party meets the foe closer
  // Same conditions as the Surprise panel: light, noise, scouts, alert or stealthy monsters
  const chances = surpriseChances({ ui: state.ui, lights: state.lights, members: party() });
  const [partyDie, monsterDie] = await Promise.all([roll("1d6"), roll("1d6")]);
  shownRolls.push(partyDie, monsterDie);
  const partyCaught = partyDie.total <= chances.party;
  const monstersCaught = monsterDie.total <= chances.monsters;
  // DMG: surprise on either side brings the encounter close; outdoors the surprise die comes off the distance
  const surprised = partyCaught || monstersCaught;
  const surpriseDie = Math.max(partyCaught ? partyDie.total : 0, monstersCaught ? monsterDie.total : 0);
  const seg = (die, on) => (die.total <= on ? t("Wandering.SurprisedFor", { n: die.total }) : t("Wandering.NotSurprised"));
  const facts = [`<li><strong>${t("Surprise.Title")}</strong> ${t("Surprise.Party")} ${seg(partyDie, chances.party)} · ${t("Surprise.Monsters")} ${seg(monsterDie, chances.monsters)}</li>`];
  if (chances.notes.length) details.push(`<p>${t("Surprise.Title")}: ${t("Surprise.Now", { party: surpriseRange(chances.party), monsters: surpriseRange(chances.monsters) })} (${chances.notes.join("; ")})</p>`);

  // Distance: the table the encounter table points at, else the usual one for the mode
  const pick = (list, word) => list.find(tbl => tbl.name.includes(word));
  let distanceTable = (surprised && pick(refs.distance, "(Surprised)"))
    || (chances.on.noisy && pick(refs.distance, "(Noisy Party)"))
    || pick(refs.distance, "(Normal)") || refs.distance[0];
  if (!distanceTable && !overland) {
    distanceTable = await findTable(surprised ? c.distanceIndoorsSurprised : chances.on.noisy ? c.distanceIndoorsNoisy : c.distanceIndoors);
  }
  if (distanceTable) {
    const distance = await drawDistance(distanceTable);
    trace.push(...distance.refs.trace);
    refs.direction.push(...distance.refs.direction);
    let full = distance.yards !== undefined ? t("Wandering.Yards", { n: distance.yards }) : distance.lines.join(" ");
    let short = distance.yards !== undefined ? `${distance.yards} yd` : shortDistance(full);
    const yards = distance.yards ?? Number(plain(full).match(/(\d+)\s*yards/i)?.[1] ?? NaN);
    if (overland && surpriseDie && Number.isFinite(yards)) {
      // 1" outdoors is 10 yards
      const left = Math.max(0, yards - surpriseDie * 10);
      short = t("Wandering.YardsAfterSurprise", { n: left, was: yards, cut: surpriseDie * 10 });
      full = `${full} ${short}`;
    }
    if (full) {
      facts.push(`<li><strong>${t("Wandering.Distance")}</strong> ${short}</li>`);
      details.push(`<p>${t("Wandering.Distance")}: ${full}</p>`);
    }
  }

  const directionTable = refs.direction[0] ?? await findTable(overland ? c.directionOverland : c.direction);
  if (directionTable) {
    const direction = await drawDeep(directionTable);
    trace.push(...direction.refs.trace);
    const full = direction.lines.join(" ");
    facts.push(`<li><strong>${t("Wandering.From")}</strong> ${shortDirection(full)}</li>`);
    details.push(`<p>${full}</p>`);
  }

  const chips = (await Promise.all(refs.actors.slice(0, 12).map(monsterChip))).join("");
  const dice = trace.map(r => `<li>${r.name}: ${r.formula} → ${r.total}</li>`).join("");
  const body = `
    ${where.length ? `<p class="tcs1e-where">${where.map(plain).join(" · ")}</p>` : ""}
    <p class="tcs1e-result">${headline}</p>
    ${chips ? `<div class="tcs1e-monsters">${chips}</div>` : ""}
    <ul class="tcs1e-facts">${facts.join("")}</ul>
    <details class="tcs1e-details">
      <summary>${t("Wandering.Details")}</summary>
      ${details.join("")}
      ${dice ? `<ul class="tcs1e-dice">${dice}<li>${t("Surprise.Party")}: d6 → ${partyDie.total} · ${t("Surprise.Monsters")}: d6 → ${monsterDie.total}</li></ul>` : ""}
    </details>
    <button type="button" class="tcs1e-reroll" data-tcs1e-reroll><i class="fa-solid fa-rotate"></i> ${t("Wandering.Reroll")}</button>`;
  const { terrain, urbanTime, tableUuid } = state.wandering;
  const flags = { [MODULE]: { encounter: { dungeonLevel: state.dungeonLevel, wandering: { mode: wanderingMode(state.wandering), terrain, urbanTime, tableUuid } } } };

  // Only the check and surprise dice go on the message, so Dice So Nice doesn't throw a dozen hidden table rolls
  await postCard({ title: t("Wandering.Encounter"), body, rolls: shownRolls, icon: "fa-solid fa-dragon", flags });
  const short = headline.length > 100 ? `${headline.slice(0, 97)}…` : headline;
  await updateState(st => addLog(st, `${t("Wandering.Encounter")} ${short}${place ? ` (${place})` : ""}`, { kind: "danger" }));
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
  await updateState(s => addLog(s, t("Wandering.QuietLog", { turn: s.turn })));
}
