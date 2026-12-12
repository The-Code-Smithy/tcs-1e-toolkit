/* Finds and draws roll tables: OSRIC compendium tables by name, or any table by UUID. */
import { DATA } from "./data.mjs";

const TextEditor = () => foundry.applications.ux.TextEditor.implementation;

/** Index entry for a table in the configured compendiums, by exact name. */
export async function findTable(name) {
  for (const id of DATA.config.compendium.rollTables) {
    const pack = game.packs.get(id);
    if (!pack) continue;
    const index = await pack.getIndex();
    const entry = index.find(e => e.name === name);
    if (entry) return pack.getDocument(entry._id);
  }
  return game.tables.getName(name) ?? null;
}

export const osricAvailable = () => DATA.config.compendium.rollTables.some(id => game.packs.has(id));

/** Plain text of a result, with inline rolls like [[1d4]] rolled and shown as numbers. */
async function resultText(result) {
  const raw = result.description || result.name || "";
  const html = await TextEditor().enrichHTML(raw, { rolls: true, documents: true });
  return html;
}

/**
 * Roll a table without posting to chat. Core rolls any sub-tables the results point at.
 * @returns {Promise<{ roll: Roll, lines: string[], rolls: Roll[] }>}
 */
export async function drawTable(rollTable) {
  const { roll, results } = await rollOnce(rollTable);
  const lines = await Promise.all(results.map(resultText));
  return { roll, rolls: [roll], lines };
}

/** Roll a table once and return the results, without following links. */
async function rollOnce(rollTable, options = {}) {
  // Some compendium tables carry a plain number as their formula (a data slip), which always
  // gives the same result. Roll the die their ranges imply instead.
  let override;
  if (rollTable.formula && !/d/i.test(rollTable.formula)) {
    const top = Math.max(...rollTable.results.map(r => r.range?.[1] ?? 0));
    if (top > 1) override = new Roll(`1d${top}`);
  }
  return rollTable.roll({ ...options, ...(override ? { roll: override } : {}) });
}

/**
 * A result's document UUID, repaired. Many OSRIC Compendium links leave the document type out
 * ("Compendium.osric-compendium.rolltables-gm.<id>"), so Foundry can't follow them.
 */
function resultUuid(result) {
  if (result.type !== "document") return null;
  const uuid = result.documentUuid ?? "";
  const match = uuid.match(/^Compendium\.([^.]+\.[^.]+)\.([A-Za-z0-9]{16})$/);
  const pack = match && game.packs.get(match[1]);
  return pack ? `Compendium.${match[1]}.${pack.documentName}.${match[2]}` : uuid || null;
}

/** The roll table a result points at, if any. */
async function linkedTable(result) {
  const uuid = resultUuid(result);
  if (!uuid?.includes("RollTable")) return null;
  const doc = await fromUuid(uuid).catch(() => null);
  return doc instanceof RollTable ? doc : null;
}

/** A result as HTML; links to other documents (monsters, tables) become clickable and draggable. */
async function resultLine(result) {
  const uuid = resultUuid(result);
  if (uuid && result.name) {
    return TextEditor().enrichHTML(`@UUID[${uuid}]{${result.name}}`, { documents: true });
  }
  return resultText(result);
}

/** Same line several times in a row becomes "line ×3". */
function collapse(lines) {
  const out = [];
  for (const line of lines) {
    const last = out.at(-1);
    if (last && last.line === line) last.count++;
    else out.push({ line, count: 1 });
  }
  return out.map(({ line, count }) => (count > 1 ? `${line} ×${count}` : line));
}

const newRefs = () => ({ distance: [], direction: [], actors: [], trace: [] });
const DISTANCE = /^Encounter Distance/i;
const DIRECTION = /^Encounter Direction/i;
// Detail that belongs to the fight's aftermath, not the encounter: linked, not rolled
const DONT_FOLLOW = /\b(treasure|gem|jewel|spell|scroll|magic items|rods, staves|misc magic|potion|ring|armou?r and shields|sword|ability scores)/i;

/**
 * Roll a table and follow its links to sub-tables (up to 5 deep). Links to encounter distance and
 * direction tables are not rolled; they come back in `refs` for the caller to choose from, along
 * with every actor the results name (`refs.actors`) and each table rolled (`refs.trace`).
 * @param {RollTable} rollTable
 * @param {object} [options]
 * @param {boolean} [options.distance]  Rolling a distance table: follow its distance sub-tables
 */
export async function drawDeep(rollTable, { distance = false, depth = 0, refs = newRefs() } = {}) {
  const { roll, results } = await rollOnce(rollTable, { recursive: false });
  refs.trace.push({ name: rollTable.name, formula: roll.formula, total: roll.total });
  const rolls = [roll];
  const lines = [];
  for (const result of results) {
    const uuid = resultUuid(result);
    if (/(^|\.)Actor\./.test(uuid ?? "") && !refs.actors.some(a => a.uuid === uuid)) refs.actors.push({ uuid, name: result.name });
    const sub = await linkedTable(result);
    if (sub) {
      if (DIRECTION.test(sub.name)) { refs.direction.push(sub); continue; }
      if (DISTANCE.test(sub.name) && !distance) { refs.distance.push(sub); continue; }
      if (depth < 5 && !DONT_FOLLOW.test(sub.name)) {
        const inner = await drawDeep(sub, { distance, depth: depth + 1, refs });
        rolls.push(...inner.rolls);
        lines.push(...inner.lines);
        continue;
      }
    }
    lines.push(await resultLine(result));
  }
  return { table: rollTable, roll, rolls, lines: depth ? lines : collapse(lines), refs };
}

/**
 * Roll an OSRIC encounter distance table. The forest, tundra and wetlands tables roll six dice
 * that each "add N yards"; those are added up into one distance.
 */
export async function drawDistance(rollTable) {
  const drawn = await drawDeep(rollTable, { distance: true });
  const adds = drawn.lines.map(line => plain(line).match(/adds (?:nothing|(\d+) yards)/i)).filter(Boolean);
  if (adds.length) {
    const yards = adds.reduce((sum, m) => sum + Number(m[1] ?? 0), 0);
    return { ...drawn, yards, lines: [] };
  }
  return { ...drawn, lines: drawn.lines.filter(line => !/sum of the following|add the total of all results/i.test(plain(line))) };
}

/** Draw from a table found by name or UUID. Returns null if it doesn't exist. */
export async function draw({ name, uuid }) {
  const rollTable = uuid ? await fromUuid(uuid) : await findTable(name);
  if (!(rollTable instanceof RollTable)) return null;
  return { table: rollTable, ...(await drawTable(rollTable)) };
}

/** Strip HTML for log lines. */
export const plain = html => {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div.textContent.replace(/\s+/g, " ").trim();
};
