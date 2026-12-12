/* What the dashboard needs to know about each party member, read from ARS. */
import { DATA, rowFor } from "./data.mjs";
import { pad2 } from "./format.mjs";
import { getState } from "./state.mjs";

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const num = value => {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

const isPC = actor => actor?.type === "character" && actor.hasPlayerOwner;

/*
 * Companions and henchmen use the ARS Party Tracker's own flags, so both tools agree:
 * flags.world.companions on the master is [{id, uuid, name}], and flags.world.henchman
 * marks a henchman (ARS halves their share of party XP).
 */
const companionList = actor => actor?.getFlag?.("world", "companions") ?? [];

/** The actors linked to this one as companions. */
export function companionsOf(actor) {
  return companionList(actor).map(entry => game.actors.get(entry.id)).filter(Boolean);
}

/** The actor this one is a companion of, or null. If copies of a character both list it, prefer the player's. */
export function masterOf(actor) {
  if (!actor) return null;
  const masters = game.actors.filter(other => other.id !== actor.id && companionList(other).some(entry => entry.id === actor.id));
  return masters.find(other => other.hasPlayerOwner) ?? masters[0] ?? null;
}

/** Make `actor` work for `master` (null to release them). Character companions are marked as henchmen. */
export async function setMaster(actor, master) {
  for (const other of game.actors) {
    const list = companionList(other);
    if (other.id !== master?.id && list.some(entry => entry.id === actor.id)) {
      await other.setFlag("world", "companions", list.filter(entry => entry.id !== actor.id));
    }
  }
  if (master && master.id !== actor.id) {
    const list = companionList(master);
    if (!list.some(entry => entry.id === actor.id)) {
      await master.setFlag("world", "companions", [...list, { id: actor.id, uuid: actor.uuid, name: actor.name }]);
    }
  }
  if (actor.type === "character") await actor.setFlag("world", "henchman", !!master);
}

/** True if `actor` is `other`, or serves them somewhere up the chain. */
export function serves(actor, other) {
  const seen = new Set();
  for (let current = actor; current && !seen.has(current.id); current = masterOf(current)) {
    if (current.id === other.id) return true;
    seen.add(current.id);
  }
  return false;
}

/** Members of the ARS Party Tracker, if it has any. */
function arsPartyMembers() {
  try {
    return (game.settings.get("ars", "partyMembers") ?? []).map(entry => game.actors.get(entry.id)).filter(Boolean);
  } catch {
    return [];
  }
}

/** Where the party comes from when the GM hasn't chosen one. */
export function partySource() {
  if (getState().party.some(id => game.actors.has(id))) return "chosen";
  if (arsPartyMembers().length) return "tracker";
  if ((canvas.scene?.tokens ?? []).some(token => isPC(token.actor))) return "scene";
  return "all";
}

/** The party before henchmen join: the chosen list or the default source. */
export function baseParty() {
  switch (partySource()) {
    case "chosen": return getState().party.map(id => game.actors.get(id)).filter(Boolean);
    case "tracker": return arsPartyMembers();
    case "scene": return [...new Set(canvas.scene.tokens.map(token => token.actor).filter(isPC))];
    default: return game.actors.filter(isPC);
  }
}

/** The party as a list of ids to edit: the first change starts from whatever the party is now, not from nothing. */
export function partyIds() {
  return partySource() === "chosen" ? [...getState().party] : baseParty().map(actor => actor.id);
}

/**
 * Party actors: the GM's chosen list, else the ARS Party Tracker, else player characters
 * on the scene, else every player character. Henchmen (character companions) travel with
 * their master and are listed right after them. Animals and familiars are not members;
 * they ride along on their master's card.
 */
export function partyActors() {
  const base = baseParty().filter(actor => actor.type === "character");
  const inBase = new Set(base.map(actor => actor.id));
  const out = [];
  const seen = new Set();
  const add = actor => {
    if (seen.has(actor.id)) return;
    seen.add(actor.id);
    out.push(actor);
    for (const companion of companionsOf(actor)) if (companion.type === "character") add(companion);
  };
  // Masters first, so each henchman lands right after the one they serve
  for (const actor of base) {
    const master = masterOf(actor);
    if (!master || !inBase.has(master.id)) add(actor);
  }
  for (const actor of base) add(actor);
  return out;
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

/** Strength as one number (18/50 -> 18.5, 18/00 -> 19) and as written (18/50). */
function strengthOf(str) {
  const value = num(str?.value);
  const pct = num(str?.percent);
  if (value !== 18 || pct <= 0) return { value, label: String(value) };
  return pct >= 100 ? { value: 19, label: "18/00" } : { value: 18 + pct / 100, label: `18/${pad2(pct)}` };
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

const hpOf = actor => {
  const hp = { value: num(actor.system?.attributes?.hp?.value), max: num(actor.system?.attributes?.hp?.max) };
  return { hp, hpPct: hp.max > 0 ? Math.clamp(Math.round((hp.value / hp.max) * 100), 0, 100) : 0 };
};
const hpTone = pct => (pct > 50 ? "good" : pct > 25 ? "warn" : "bad");

/** One party member, flattened for templates and rules. */
export function describe(actor) {
  const system = actor.system ?? {};
  const abilities = Object.fromEntries(ABILITIES.map(key => [key, num(system.abilities?.[key]?.value)]));
  const strength = strengthOf(system.abilities?.str);
  abilities.str = strength.value;
  const raceItem = actor.items.find(item => item.type === "race");
  const raceKey = matchKey(DATA.characters.races, raceItem?.name) ?? "human";
  const race = DATA.characters.races[raceKey];
  const classes = classesOf(actor);
  const classDefs = classes.map(cls => DATA.characters.classes[cls.key]).filter(Boolean);
  const { hp, hpPct } = hpOf(actor);
  const master = masterOf(actor);
  const pets = companionsOf(actor).filter(companion => companion.type !== "character").map(pet => {
    const { hp: petHp, hpPct: petPct } = hpOf(pet);
    // Many NPCs in ARS have no max HP filled in; then show what they have left
    const hpLabel = petHp.max > 0 ? `${petHp.value} / ${petHp.max}` : String(petHp.value);
    return { id: pet.id, name: pet.name, img: pet.img, hpLabel, hpTone: petHp.max > 0 ? hpTone(petPct) : petHp.value > 0 ? "good" : "bad" };
  });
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
    hpPct,
    master: master ? { id: master.id, name: master.name } : null,
    henchman: !!actor.getFlag?.("world", "henchman") || master?.type === "character",
    pets,
    // ARS works armour class out into armorClass.display; attributes.ac is only the unarmoured base
    ac: system.armorClass?.display?.normal ?? system.attributes?.ac?.value ?? "-",
    acShieldless: system.armorClass?.display?.shieldless ?? null,
    acRear: system.armorClass?.display?.rear ?? null,
    moveFeet,
    moveInches: Math.round(moveFeet / 10),
    encumbrance: actor.encumbrance ?? null,
    carried: num(actor.carriedweight),
    raceKey,
    raceName: raceItem?.name ?? "Human",
    classes,
    classLabel: classes.map(cls => `${cls.name} ${cls.level}`).join(" / "),
    abilities,
    strLabel: strength.label,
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

/** Party members paired with their actors, skipping any whose actor has gone. */
export const membersWithActors = members => members
  .map(member => ({ member, actor: game.actors.get(member.id) }))
  .filter(entry => entry.actor);
