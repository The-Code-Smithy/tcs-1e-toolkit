/* What the dashboard needs to know about each party member, read from ARS. Reads only. */
import { DATA, rowFor } from "./data.mjs";
import { getState } from "./state.mjs";

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const num = value => {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

const isPC = actor => actor?.type === "character" && actor.hasPlayerOwner;

/** Party actors: the GM's chosen list, else player characters on the scene, else every player character. */
export function partyActors() {
  const chosen = getState().party.map(id => game.actors.get(id)).filter(Boolean);
  if (chosen.length) return chosen;
  const onScene = [...new Set((canvas.scene?.tokens ?? []).map(token => token.actor).filter(isPC))];
  if (onScene.length) return onScene;
  return game.actors.filter(isPC);
}

/** ARS movement is usually in tens of feet (12 = 120 ft); larger numbers are already feet. */
export function moveToFeet(value) {
  const n = num(value);
  return n > 0 && n <= 30 ? n * 10 : n;
}

function matchKey(groups, text) {
  const name = String(text ?? "").toLowerCase();
  return Object.entries(groups).find(([, def]) =>
    def.match.some(word => name.includes(word)) && !(def.exclude ?? []).some(word => name.includes(word))
  )?.[0] ?? null;
}

function classesOf(actor) {
  const classes = actor.getUsableClasses?.() ?? actor.items.filter(item => item.type === "class");
  return Array.from(classes).map(cls => ({
    name: cls.name,
    key: matchKey(DATA.characters.classes, cls.name),
    level: Number(actor.getClassLevel?.(cls) ?? cls.system?.level ?? 1) || 1
  }));
}

/** Effective strength as one number: 18/50 -> 18.5, 18/00 -> 19. */
function strengthValue(str) {
  const value = num(str?.value);
  const pct = num(str?.percent);
  if (value === 18 && pct > 0) return pct >= 100 ? 19 : 18 + pct / 100;
  return value;
}

function strengthLabel(str) {
  const value = num(str?.value);
  const pct = num(str?.percent);
  if (value === 18 && pct > 0) return pct >= 100 ? "18/00" : `18/${String(pct).padStart(2, "0")}`;
  return String(value);
}

/** Chance for an ARS skill item rolled on d%, or null. */
function skillChance(actor, pattern) {
  const skill = actor.items.find(item => item.type === "skill" && pattern.test(item.name));
  const features = skill?.system?.features;
  if (!features || !/d100|d%/i.test(features.formula ?? "")) return null;
  const mods = Object.values(features.modifiers ?? {}).reduce((sum, v) => sum + (Number(v) || 0), 0);
  const chance = Number.parseInt(features.target) + mods;
  return Number.isFinite(chance) ? chance : null;
}

/** One party member, flattened for templates and rules. */
export function describe(actor) {
  const system = actor.system ?? {};
  const abilities = Object.fromEntries(ABILITIES.map(key => [key, num(system.abilities?.[key]?.value)]));
  abilities.str = strengthValue(system.abilities?.str);
  const raceItem = actor.items.find(item => item.type === "race");
  const raceKey = matchKey(DATA.characters.races, raceItem?.name) ?? "human";
  const race = DATA.characters.races[raceKey];
  const classes = classesOf(actor);
  const classDefs = classes.map(cls => DATA.characters.classes[cls.key]).filter(Boolean);
  const hp = { value: num(system.attributes?.hp?.value), max: num(system.attributes?.hp?.max) };
  const moveFeet = moveToFeet(actor.movement ?? system.attributes?.movement?.value);
  // Every ARS character carries a flat Hear Noise skill; only a thief's or assassin's can beat the race chance
  const hearSkill = classDefs.some(def => def.skills) ? skillChance(actor, /hear\s*noise/i) : null;
  const hearRace = race.hearNoise ?? 10;
  const hearNoise = Math.max(hearSkill ?? 0, hearRace);

  return {
    id: actor.id,
    uuid: actor.uuid,
    name: actor.name,
    shortName: actor.name.split(/\s+/)[0],
    img: actor.img,
    hp,
    hpPct: hp.max > 0 ? Math.clamp(Math.round((hp.value / hp.max) * 100), 0, 100) : 0,
    ac: system.attributes?.ac?.value ?? "-",
    moveFeet,
    moveInches: Math.round(moveFeet / 10),
    encumbrance: actor.encumbrance ?? null,
    carried: num(actor.carriedweight),
    raceKey,
    raceName: raceItem?.name ?? "Human",
    classes,
    classLabel: classes.map(cls => `${cls.name} ${cls.level}`).join(" / "),
    abilities,
    strLabel: strengthLabel(system.abilities?.str),
    str: rowFor("abilities.strength", abilities.str),
    dex: rowFor("abilities.dexterity", abilities.dex),
    cha: rowFor("abilities.charisma", abilities.cha),
    hearNoise,
    hearNoiseFromSkill: hearSkill !== null && hearSkill > hearRace,
    secretDoor: race.secretDoor ?? 1,
    surprisedOn: Math.min(...classDefs.map(def => def.surprisedOn ?? 2), 2),
    surprisesOthers: Math.max(...classDefs.map(def => def.surprisesOthers ?? 2), race.surprisesOthers ?? 2),
    tracking: classDefs.find(def => def.tracking)?.tracking ?? null,
    notes: [...(race.notes ?? []), ...classDefs.flatMap(def => def.notes ?? [])]
  };
}

export const party = () => partyActors().map(describe);
