/* What the dashboard needs to know about each party member, read from ARS. */
import { DATA, rowFor } from "./data.mjs";
import { pad2 } from "./format.mjs";
import { isAway, trackerIds, trackerMembers } from "./ars-party.mjs";
import { bandLimits } from "./rules/encumbrance.mjs";

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const num = value => {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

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

/** The party before henchmen join: the ARS Party Tracker's members. An empty tracker is an empty party. */
export const baseParty = trackerMembers;

/** The party's ids, to edit. */
export const partyIds = trackerIds;

/**
 * Party actors: the ARS Party Tracker's members. Henchmen (character companions) travel with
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

/** A stored movement rate can be in tens of feet (12 = 120 ft) or in feet (120); small numbers are tens. */
function moveToFeet(value) {
  const n = num(value);
  return n > 0 && n <= 30 ? n * 10 : n;
}

/** An actor's base movement in feet, as stored, before anything slows it. */
export const baseFeetOf = actor => moveToFeet(actor.moveBase ?? actor.system?.movement ?? actor.system?.attributes?.movement?.value);

/**
 * An actor's movement in feet now. ARS slows its base for encumbrance (with Automate Encumbrance on, a
 * 120 base is capped at 90, 60, 30 or 10 feet), haste, slow and so on; only the stored base needs
 * reading as tens of feet or feet, so ARS's change is applied to the base in feet as a proportion.
 */
export function moveFeetOf(actor) {
  const base = num(actor.moveBase);
  const now = num(actor.movement ?? actor.system?.attributes?.movement?.value);
  return base > 0 ? Math.round(moveToFeet(base) * now / base) : moveToFeet(now);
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

/** OSRIC's thief skills, by the names ARS gives the skill items on a thief's sheet. */
const THIEF_SKILLS = [
  ["climb", /climb\s*walls/i],
  ["findTraps", /find\s*traps/i],
  ["hear", /hear\s*noise/i],
  ["hide", /hide\s*in\s*shadows/i],
  ["move", /move\s*quietly/i],
  ["locks", /open\s*locks/i],
  ["pockets", /pick\s*pockets/i],
  ["read", /read\s*languages/i]
];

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
  const hp = { value: num(actor.system?.attributes?.hp?.value), max: num(actor.system?.attributes?.hp?.max), temp: num(actor.system?.attributes?.hp?.temp?.hp?.value) };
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
  const moveFeet = moveFeetOf(actor);
  // Every ARS character carries a flat Hear Noise skill; only a thief's or assassin's can beat the race chance
  const hasThiefSkills = classDefs.some(def => def.skills);
  const hearSkill = hasThiefSkills ? skillChance(actor, /hear\s*noise/i) : null;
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
    master: master ? { id: master.id, name: master.name, shortName: master.name.split(/\s+/)[0] } : null,
    henchman: !!actor.getFlag?.("world", "henchman") || master?.type === "character",
    // Marked as away in the ARS Party Tracker: on the strip, but left out of everything the party does
    away: isAway(actor.id),
    pets,
    // ARS works armour class out into armorClass.display; attributes.ac is only the unarmoured base
    ac: system.armorClass?.display?.normal ?? system.attributes?.ac?.value ?? "-",
    acShieldless: system.armorClass?.display?.shieldless ?? null,
    acRear: system.armorClass?.display?.rear ?? null,
    moveFeet,
    moveInches: Math.round(moveFeet / 10),
    encumbrance: actor.encumbrance ?? null,
    carried: num(actor.carriedweight),
    loadLimits: bandLimits(actor),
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
    // A thief's or assassin's chances as their sheet has them (race, Dexterity and level included)
    thiefSkills: hasThiefSkills ? THIEF_SKILLS.map(([key, pattern]) => ({ key, chance: skillChance(actor, pattern) })) : null,
    secretDoor: race.secretDoor ?? 1,
    surprisedOn: Math.min(...classDefs.map(def => def.surprisedOn ?? 2), 2),
    surprisesOthers: Math.max(...classDefs.map(def => def.surprisesOthers ?? 2), race.surprisesOthers ?? 2),
    tracking: classDefs.find(def => def.tracking)?.tracking ?? null,
    notes: [...(race.notes ?? []), ...classDefs.flatMap(def => def.notes ?? [])]
  };
}

/** Everyone in the party, also those marked as away (for the party strip). */
export const wholeParty = () => partyActors().map(describe);

/** The party that is here: everyone not marked as away. Panels, the DM screen and rations use this. */
export const party = () => wholeParty().filter(member => !member.away);

/** Party members paired with their actors, skipping any whose actor has gone. */
export const membersWithActors = members => members
  .map(member => ({ member, actor: game.actors.get(member.id) }))
  .filter(entry => entry.actor);
