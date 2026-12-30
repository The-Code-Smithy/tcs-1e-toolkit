/* Encounter distance and direction from the OSRIC compendium tables, drawn when surprise is settled. */
import { t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { roll } from "../chat.mjs";
import { drawDeep, drawDistance, findTable, plain } from "../tables.mjs";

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
 * Which way the foe comes from: a table the encounter or distance table pointed at, else the usual one.
 * @returns {Promise<{short: string, full: string, trace: object[]}|null>}
 */
export async function encounterDirection({ outdoors, linked = [] }) {
  const c = DATA.config.compendium;
  const directionTable = linked[0] ?? await findTable(outdoors ? c.directionOverland : c.direction);
  if (!directionTable) return null;
  const direction = await drawDeep(directionTable);
  const full = direction.lines.join(" ");
  return { short: shortDirection(full), full, trace: direction.refs.trace };
}

/** The overland distance table for a terrain (forest, tundra and wetlands have their own). */
export function overlandDistanceTable(terrain) {
  const c = DATA.config.compendium;
  return c.distanceOverland.replace("{kind}", c.distanceTerrain[terrain] ?? c.distanceTerrain._other);
}

/**
 * How far apart the two sides are.
 * @param {object} args
 * @param {boolean} args.outdoors
 * @param {string} [args.terrain]       Outdoors: picks the terrain's distance table
 * @param {boolean} args.surprised      Either side surprised
 * @param {number} [args.surpriseDie]   The surprise die that came up (outdoors it comes off the distance)
 * @param {boolean} [args.noisy]
 * @param {RollTable[]} [args.linked]   Distance tables an encounter table pointed at, tried first
 * @returns {Promise<{short: string, full: string, trace: object[], direction: RollTable[]}|null>}
 */
export async function encounterDistance({ outdoors, terrain, surprised, surpriseDie = 0, noisy = false, linked = [] }) {
  const c = DATA.config.compendium;
  const pick = word => linked.find(tbl => tbl.name.includes(word));
  let distanceTable = (surprised && pick("(Surprised)")) || (noisy && pick("(Noisy Party)")) || pick("(Normal)") || linked[0];
  if (!distanceTable) {
    distanceTable = await findTable(outdoors
      ? overlandDistanceTable(terrain)
      : surprised ? c.distanceIndoorsSurprised : noisy ? c.distanceIndoorsNoisy : c.distanceIndoors);
  }
  let yards;
  let full = "";
  let short = "";
  const trace = [];
  const direction = [];
  if (distanceTable) {
    const distance = await drawDistance(distanceTable);
    trace.push(...distance.refs.trace);
    direction.push(...distance.refs.direction);
    full = distance.yards !== undefined ? t("Wandering.Yards", { n: distance.yards }) : distance.lines.join(" ");
    short = distance.yards !== undefined ? `${distance.yards} yd` : shortDistance(full);
    yards = distance.yards ?? Number(plain(full).match(/(\d+)\s*yards/i)?.[1] ?? NaN);
  } else if (outdoors) {
    // No compendium table: the DMG's 6d4" (1" outdoors is 10 yards)
    const dice = await roll("6d4");
    trace.push({ name: "6d4\"", formula: "6d4", total: dice.total });
    yards = dice.total * 10;
    full = t("Wandering.Yards", { n: yards });
    short = `${yards} yd`;
  } else {
    return null;
  }
  if (outdoors && surpriseDie && Number.isFinite(yards)) {
    const left = Math.max(0, yards - surpriseDie * 10);
    short = t("Wandering.YardsAfterSurprise", { n: left, was: yards, cut: surpriseDie * 10 });
    full = `${full} ${short}`;
  }
  return full ? { short, full, trace, direction } : null;
}
