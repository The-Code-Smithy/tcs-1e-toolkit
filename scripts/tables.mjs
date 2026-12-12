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
  // Some compendium tables carry a plain number as their formula (a data slip), which always
  // gives the same result. Roll the die their ranges imply instead.
  let override;
  if (rollTable.formula && !/d/i.test(rollTable.formula)) {
    const top = Math.max(...rollTable.results.map(r => r.range?.[1] ?? 0));
    if (top > 1) override = new Roll(`1d${top}`);
  }
  const { roll, results } = await rollTable.roll(override ? { roll: override } : {});
  const lines = await Promise.all(results.map(resultText));
  return { roll, rolls: [roll], lines };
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
