/* Loads the rules data that ships in data/. Everything else reads it from here. */
import { PATH } from "./config.mjs";

const TABLE_FILES = ["abilities", "encounters", "exploration", "combat", "undead", "thieves"];

export const DATA = { tables: {}, characters: null, config: null, screen: null, plainIcons: null };

async function load(path) {
  const response = await fetch(`${PATH}/data/${path}`);
  if (!response.ok) throw new Error(`TCS 1e Toolkit: could not load data/${path} (${response.status})`);
  return response.json();
}

export async function loadData() {
  const [characters, config, screen, plainIcons, ...tables] = await Promise.all([
    load("characters.json"), load("config.json"), load("screen.json"), load("plain-icons.json"),
    ...TABLE_FILES.map(file => load(`tables/${file}.json`))
  ]);
  TABLE_FILES.forEach((file, i) => {
    for (const [id, table] of Object.entries(tables[i])) DATA.tables[`${file}.${id}`] = { id: `${file}.${id}`, ...table };
  });
  Object.assign(DATA, { characters, config, screen, plainIcons });
  return DATA;
}

/** A table by "file.id", e.g. "abilities.strength". */
export const table = ref => DATA.tables[ref];

/** The row whose min..max range holds the value. */
export function rowFor(ref, value) {
  const rows = table(ref)?.rows ?? [];
  return rows.find(row => value >= row.min && value <= row.max) ?? null;
}
