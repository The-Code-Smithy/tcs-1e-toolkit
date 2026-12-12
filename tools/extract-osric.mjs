#!/usr/bin/env node
/*
 * Dumps the installed OSRIC Compendium (journals and roll tables) to reference/osric as JSON and
 * plain text, so rules can be looked up and curated into data/. Output is gitignored.
 *
 *   npm run extract -- "C:/Users/<you>/AppData/Local/FoundryVTT/Data"
 *
 * Packs are copied to a temp folder first, so Foundry can stay open.
 */
import { ClassicLevel } from "classic-level";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dataDir = process.argv[2] ?? process.env.FOUNDRY_DATA;
if (!dataDir) {
  console.error("Usage: npm run extract -- <Foundry Data folder>   (or set FOUNDRY_DATA)");
  process.exit(1);
}
const packsDir = path.join(dataDir, "modules", "osric-compendium", "packs");
const outDir = path.resolve("reference", "osric");

const htmlToText = html => String(html ?? "")
  .replace(/<\/(p|div|h\d|li|tr|table)>/gi, "\n")
  .replace(/<br\s*\/?>/gi, "\n")
  .replace(/<\/t[dh]>/gi, " | ")
  .replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&#39;|&rsquo;/g, "'")
  .replace(/\n\s*\n+/g, "\n")
  .trim();

const safe = name => name.replace(/[^\w.-]+/g, "_").slice(0, 120);

async function readPack(name) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "osric-"));
  fs.cpSync(path.join(packsDir, name), temp, { recursive: true });
  fs.rmSync(path.join(temp, "LOCK"), { force: true });
  const db = new ClassicLevel(temp, { valueEncoding: "json" });
  const entries = [];
  for await (const [key, value] of db.iterator()) entries.push([key, value]);
  await db.close();
  fs.rmSync(temp, { recursive: true, force: true });
  return entries;
}

async function journals(name) {
  const entries = await readPack(name);
  const books = Object.fromEntries(entries.filter(([k]) => k.startsWith("!journal!")).map(([, v]) => [v._id, v.name]));
  const dir = path.join(outDir, name);
  fs.mkdirSync(dir, { recursive: true });
  const index = [];
  for (const [key, page] of entries.filter(([k]) => k.startsWith("!journal.pages!"))) {
    const text = htmlToText(page.text?.content);
    if (!text) continue;
    const book = books[key.split("!")[2].split(".")[0]] ?? "unknown";
    const file = `${safe(book)}__${safe(page.name)}__${page._id}.txt`;
    fs.writeFileSync(path.join(dir, file), `# ${book} > ${page.name}\n\n${text}\n`);
    index.push({ book, page: page.name, file, length: text.length });
  }
  index.sort((a, b) => `${a.book}${a.page}`.localeCompare(`${b.book}${b.page}`));
  fs.writeFileSync(path.join(dir, "_index.json"), JSON.stringify(index, null, 2));
  return index.length;
}

async function rollTables(name) {
  const entries = await readPack(name);
  const results = Object.fromEntries(entries.filter(([k]) => k.startsWith("!tables.results!")).map(([k, v]) => [k.split("!")[2], v]));
  const tables = entries.filter(([k]) => k.startsWith("!tables!")).map(([, t]) => ({
    name: t.name,
    formula: t.formula,
    results: t.results.map(id => results[`${t._id}.${id}`]).filter(Boolean).map(r => ({
      range: r.range, text: r.description || r.name || r.text || "", type: r.type, documentUuid: r.documentUuid ?? null
    }))
  })).sort((a, b) => a.name.localeCompare(b.name));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(tables, null, 2));
  return tables.length;
}

if (!fs.existsSync(packsDir)) {
  console.error(`OSRIC Compendium not found at ${packsDir}`);
  process.exit(1);
}
for (const pack of ["journals", "journals-gm"]) console.log(`${pack}: ${await journals(pack)} pages`);
for (const pack of ["rolltables", "rolltables-gm"]) console.log(`${pack}: ${await rollTables(pack)} tables`);
console.log(`Written to ${outDir}`);
