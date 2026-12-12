#!/usr/bin/env node
/* Checks the module before a release: script syntax, JSON, language keys and rules data. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const errors = [];
const fail = message => errors.push(message);
const walk = dir => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

// Scripts parse
for (const file of walk("scripts").filter(f => f.endsWith(".mjs"))) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (err) {
    fail(`${file}: ${err.stderr}`);
  }
}

// Imports: every name imported from our own files is exported there, and is used
const exportsOf = file => {
  const src = fs.readFileSync(file, "utf8");
  return new Set([...src.matchAll(/export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]));
};
for (const file of walk("scripts").filter(f => f.endsWith(".mjs"))) {
  const src = fs.readFileSync(file, "utf8");
  for (const [, names, from] of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*"(\.[^"]+)"/g)) {
    const target = path.join(path.dirname(file), from);
    if (!fs.existsSync(target)) { fail(`${file}: imports missing file ${from}`); continue; }
    const exported = exportsOf(target);
    for (const name of names.split(",").map(n => n.trim()).filter(Boolean)) {
      if (!exported.has(name)) fail(`${file}: ${from} has no export "${name}"`);
      const uses = src.match(new RegExp(`(?<![\\w$])(?<![^.]\\.)${name.replace("$", "\\$")}(?![\\w$])`, "g"))?.length ?? 0;
      if (uses < 2) fail(`${file}: "${name}" is imported but not used`);
    }
  }
}

// JSON parses
const json = {};
for (const file of ["module.json", ...walk("lang"), ...walk("data")].filter(f => f.endsWith(".json"))) {
  try {
    json[file.replaceAll("\\", "/")] = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    fail(`${file}: ${err.message}`);
  }
}

// Every TCS1E key used in code and templates exists in en.json
const lang = json["lang/en.json"];
const has = key => key.split(".").reduce((node, part) => node?.[part], lang) !== undefined;
for (const file of [...walk("scripts"), ...walk("templates")]) {
  const text = fs.readFileSync(file, "utf8");
  for (const [, key, dynamic] of text.matchAll(/TCS1E\.([\w.]+)(\$\{)?/g)) {
    if (dynamic) continue; // built at runtime, e.g. `TCS1E.Settings.${key}.name`
    if (!has(`TCS1E.${key.replace(/\.$/, "")}`)) fail(`${file}: missing lang key TCS1E.${key}`);
  }
  for (const [, key] of text.matchAll(/\bt\(\s*"([\w.]+)"/g)) if (!has(`TCS1E.${key}`)) fail(`${file}: missing lang key TCS1E.${key}`);
}

// Rules tables: ranged rows must not overlap; screen refs must exist
const tables = {};
for (const [file, content] of Object.entries(json).filter(([f]) => f.startsWith("data/tables/"))) {
  const prefix = path.basename(file, ".json");
  for (const [id, tbl] of Object.entries(content)) {
    tables[`${prefix}.${id}`] = tbl;
    if (!Array.isArray(tbl.columns) || !Array.isArray(tbl.rows)) fail(`${file} ${id}: needs columns and rows`);
    if (!tbl.source) fail(`${file} ${id}: needs a source`);
    const ranged = tbl.rows.filter(r => typeof r.min === "number");
    ranged.forEach((row, i) => {
      if (row.max < row.min) fail(`${file} ${id}: row "${row.label}" max < min`);
      const next = ranged[i + 1];
      if (next && next.min <= row.max) fail(`${file} ${id}: rows "${row.label}" and "${next.label}" overlap`);
    });
  }
}
for (const tab of json["data/screen.json"]?.tabs ?? []) {
  for (const ref of tab.tables ?? []) if (!tables[ref]) fail(`data/screen.json: unknown table ${ref}`);
}

// The d12 wandering matrix covers 1-12 exactly once per dungeon level
for (const row of tables["encounters.dungeonMatrix"]?.rows ?? []) {
  const hits = Array(13).fill(0);
  for (let m = 1; m <= 10; m++) {
    const range = row[`m${m}`];
    if (range === "-") continue;
    const [lo, hi = lo] = range.split("-").map(Number);
    for (let n = lo; n <= hi; n++) hits[n]++;
  }
  if (hits.slice(1).some(h => h !== 1)) fail(`dungeonMatrix row ${row.label} does not cover 1-12 once`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("All checks passed.");
