/* Reactions, morale, surprise and turning undead. Each rolls, posts a card, logs, and returns the result. */
import { diceList, postCard, roll } from "../chat.mjs";
import { t } from "../config.mjs";
import { DATA, rowFor, table } from "../data.mjs";
import { signed } from "../format.mjs";
import { describe } from "../party.mjs";
import { log } from "../state.mjs";
import { encounterDirection, encounterDistance } from "./distance.mjs";

/** "on 1-3", "on 1", or "never" when a side can't be surprised. */
/** "3 in 6 (1-3)", "1 in 6 (a roll of 1)", or "never": the chance and the rolls that surprise. */
export const surpriseOdds = n => (n > 1 ? t("Surprise.OddsRange", { n }) : n === 1 ? t("Surprise.OddsOne") : t("Surprise.Never"));

export const surpriseRange = n => (n > 1 ? t("Surprise.OnRange", { n }) : n === 1 ? t("Surprise.OnOne") : t("Surprise.Never"));

/**
 * Who the surprise dice caught. DMG: surprise on either side brings the encounter close, and
 * outdoors the higher surprise die that came up comes off the distance.
 */
export function surpriseOutcome({ partyDie, monsterDie, partyChance, monsterChance, monstersAlert = false }) {
  const partyCaught = partyDie <= partyChance;
  const monstersCaught = !monstersAlert && monsterDie <= monsterChance;
  return {
    partyCaught,
    monstersCaught,
    surprised: partyCaught || monstersCaught,
    surpriseDie: Math.max(partyCaught ? partyDie : 0, monstersCaught ? monsterDie : 0)
  };
}

/**
 * Encounter reaction: d% + Charisma reaction bonus + situational modifier.
 * @param {object} args
 * @param {string} [args.actorId]  Who speaks for the party
 * @param {number} [args.modifier]
 */
export async function reaction({ actorId, modifier = 0 } = {}) {
  const actor = game.actors.get(actorId);
  const cha = actor ? describe(actor).cha?.reaction ?? 0 : 0;
  const die = await roll("1d100");
  const total = die.total + cha + modifier;
  const band = rowFor("encounters.reaction", total);
  const who = actor?.name ?? t("Reaction.NoSpeaker");
  const body = `<p>${t("Reaction.Detail", { who, roll: die.total, cha: signed(cha), mod: signed(modifier), total })}</p>
    <p class="tcs1e-result tone-${band?.tone ?? "none"}">${band?.result ?? "?"}</p>`;
  await postCard({ title: t("Reaction.Title"), body, rolls: [die], icon: "fa-solid fa-masks-theater" });
  await log(`${t("Reaction.Title")} (${who}): ${total}, ${band?.result ?? "?"}`);
  return { total, band };
}

/** Hit dice from an ARS NPC, e.g. "8+1" -> 8. */
export function hitDiceOf(actor) {
  const hd = Number.parseInt(actor?.system?.hitdice ?? actor?.system?.hd ?? "");
  return Number.isFinite(hd) ? hd : null;
}

/**
 * OSRIC morale: passes on d% + modifiers at or under 50% + 5% per HD (+ GM adjustment).
 * @param {object} args
 * @param {number} args.hd
 * @param {number} [args.adjust]           GM's cowardly/heroic adjustment to the morale score
 * @param {Record<string, number>} [args.counts]  How many times each modifier applies, by key
 * @param {string} [args.label]            Who is checking
 */
export async function morale({ hd = 1, adjust = 0, counts = {}, label = "" } = {}) {
  const score = 50 + 5 * hd + adjust;
  const rows = table("encounters.moraleModifiers").rows;
  const mod = rows.reduce((sum, row) => sum + row.value * (Number(counts[row.key]) || 0), 0);
  const die = await roll("1d100");
  const total = die.total + mod;
  const passed = total <= score;
  const failure = passed ? null : rowFor("encounters.moraleFailure", total - score);
  const result = passed ? t("Morale.Holds") : failure?.result ?? "?";
  const body = `<p>${t("Morale.Detail", { label: label || t("Morale.Monsters"), score, roll: die.total, mod: signed(mod), total })}</p>
    <p class="tcs1e-result tone-${passed ? "good" : failure?.tone ?? "bad"}">${result}${passed ? "" : ` (${t("Morale.FailedBy", { n: total - score })})`}</p>`;
  await postCard({ title: t("Morale.Title"), body, rolls: [die], icon: "fa-solid fa-flag" });
  await log(`${t("Morale.Title")}${label ? ` (${label})` : ""}: ${total} vs ${score}, ${result}`, { kind: passed ? "info" : "warn" });
  return { score, total, passed, failure };
}

/**
 * Surprise chances after conditions. Each side is surprised on a d6 roll of 1 to its chance.
 * Conditions come from data/config.json (surprise.conditions): "=n" sets a chance, "+n"/"-n"
 * shifts it; sets apply first, in the data's order, then shifts. A stealthy monster sets the
 * party's chance directly. Light and an elf/halfling scout follow the dashboard unless the GM
 * has ticked them by hand ("auto").
 * @param {object} args
 * @param {object} args.ui         state.ui
 * @param {object[]} args.lights   state.lights
 * @param {object[]} args.members  From describe()
 * @returns {{ party: number, monsters: number, on: object, auto: object, notes: string[] }}
 */
export function surpriseChances({ ui, lights = [], members = [] }) {
  const config = DATA.config.surprise;
  const lightBurning = lights.some(light => light.lit && light.turnsLeft > 0);
  const allScouts = members.length > 0 && members.every(m => config.scoutRaces.includes(m.raceKey));
  const auto = { light: lightBurning, scout: allScouts };
  const pick = (key, fallback) => (ui[key] === "auto" || ui[key] === undefined ? fallback : !!ui[key]);
  const on = {
    ranger: !!ui.rangerLead,
    scout: pick("scout", auto.scout),
    scoutDoor: !!ui.scoutDoor,
    noisy: !!ui.noisy,
    alert: !!ui.monstersAlert,
    light: pick("light", auto.light)
  };
  if (!on.scout) on.scoutDoor = false;

  const chance = { party: Number(ui.partySurprised ?? config.base), monsters: Number(ui.monstersSurprised ?? config.base) };
  const notes = [];
  if (ui.stealthy > 0) {
    chance.party = Number(ui.stealthy);
    notes.push(t("Surprise.Cond.stealthyNote", { n: ui.stealthy }));
  }
  // DMG: a side rolls with its most favourable member (a ranger makes the whole party 1 better),
  // and that advantage comes off a stealthy foe's chance too (5 in 6 against it becomes 4 in 6)
  const best = members.reduce((top, m) => (config.base - m.surprisedOn > (top?.edge ?? 0) ? { edge: config.base - m.surprisedOn, name: m.shortName } : top), null);
  if (best) {
    chance.party -= best.edge;
    notes.push(t("Surprise.Cond.bestMemberNote", { name: best.name, n: best.edge }));
  }
  const entries = Object.entries(config.conditions).filter(([key]) => on[key]);
  for (const pass of ["=", "shift"]) {
    for (const [key, effect] of entries) {
      for (const side of ["party", "monsters"]) {
        const rule = effect[side];
        if (!rule) continue;
        const isSet = rule.startsWith("=");
        if ((pass === "=") !== isSet) continue;
        chance[side] = isSet ? Number(rule.slice(1)) : chance[side] + Number(rule);
      }
    }
  }
  notes.push(...entries.map(([key]) => t(`Surprise.Cond.${key}Note`)));
  chance.party = Math.clamp(chance.party, 0, 6);
  chance.monsters = Math.clamp(chance.monsters, 0, 6);
  return { ...chance, on, auto, notes };
}

/** Segments of surprise: a roll at or under the chance surprises for that many segments. */
const segmentsFor = (die, chance) => (die <= chance ? die : 0);

/**
 * Surprise: one d6 per side; Dexterity adjusts each party member's segments.
 * @param {object} args
 * @param {object[]} args.members        From describe()
 * @param {number} [args.partyChance]    Party is surprised on this or less (default 2)
 * @param {number} [args.monsterChance]  Monsters are surprised on this or less (default 2)
 * @param {boolean} [args.monstersAlert] Monsters were warned and don't roll
 * @param {number} [args.partyRoll]      The players rolled their own d6: use it instead of rolling
 * @param {string[]} [args.notes]        Conditions behind the chances, shown on the card
 * @param {object[]} [args.asleep]       Those asleep while others keep watch, named on the card
 * @param {number} [args.monsterRoll]    The monsters' d6, already rolled with the encounter
 * @param {object} [args.where]          Draw the distance: { outdoors, terrain, noisy, linked }; with
 *                                       direction: { linked } the direction too (an encounter waiting on this)
 */
export async function surprise({ members, asleep = [], partyChance = 2, monsterChance = 2, monstersAlert = false, partyRoll = 0, monsterRoll = 0, notes = [], where = null }) {
  const manual = partyRoll >= 1 && partyRoll <= 6;
  const rolledBefore = monsterRoll >= 1 && monsterRoll <= 6;
  const [partyDie, monsterDie] = await Promise.all([manual ? roll(String(partyRoll)) : roll("1d6"), rolledBefore ? roll(String(monsterRoll)) : roll("1d6")]);
  const monsterSeg = monstersAlert ? 0 : segmentsFor(monsterDie.total, monsterChance);
  const people = members.map(member => {
    // DMG: the party's best member (a ranger) already set the party's chance; only Dexterity is personal
    const chance = partyChance;
    const base = segmentsFor(partyDie.total, chance);
    const dex = member.dex?.surprise ?? 0;
    // Dexterity can shorten surprise, or lengthen it, but never create it
    const segments = base > 0 ? Math.max(0, base - dex) : 0;
    return { name: member.shortName, segments, dex };
  });
  const partySeg = Math.max(0, ...people.map(p => p.segments));
  const segText = n => (n ? t("Surprise.Segments", { n }) : t("Surprise.NotSurprised"));
  const lines = people.map(p => `<li>${p.name}: ${segText(p.segments)}${p.dex ? ` (Dex ${signed(p.dex)})` : ""}</li>`).join("");
  const edge = monsterSeg > partySeg
    ? t("Surprise.PartyActs", { n: monsterSeg - partySeg })
    : partySeg > monsterSeg ? t("Surprise.MonstersAct", { n: partySeg - monsterSeg }) : t("Surprise.Even");
  let distanceLine = "";
  let distanceTrace = [];
  if (where) {
    const { surprised, surpriseDie } = surpriseOutcome({ partyDie: partyDie.total, monsterDie: monsterDie.total, partyChance, monsterChance, monstersAlert });
    const distance = await encounterDistance({ ...where, surprised, surpriseDie });
    if (distance) {
      distanceTrace = distance.trace;
      const place = where.outdoors ? t("Surprise.Where.outdoorsIn", { terrain: where.terrain }) : t("Surprise.Where.indoors");
      distanceLine = `<p><strong>${t("Wandering.Distance")}</strong> ${distance.short} <span class="tcs1e-hint">(${place})</span></p>`;
    }
    const direction = where.direction ? await encounterDirection({ outdoors: where.outdoors, linked: [...(where.direction.linked ?? []), ...(distance?.direction ?? [])] }) : null;
    if (direction) {
      distanceTrace.push(...direction.trace);
      distanceLine += `<p><strong>${t("Wandering.From")}</strong> ${direction.short}</p>`;
    }
  }
  const dice = distanceTrace.length ? `<details class="tcs1e-details"><summary>${t("Wandering.Details")}</summary><ul class="tcs1e-dice">${diceList(distanceTrace)}</ul></details>` : "";
  const body = `<p>${t("Surprise.Party")}: ${partyDie.total}${manual ? ` ${t("Surprise.TheirRoll")}` : ""} (${surpriseRange(partyChance)}) · ${t("Surprise.Monsters")}: ${monstersAlert ? t("Surprise.Alert") : `${monsterDie.total} (${surpriseRange(monsterChance)}), ${segText(monsterSeg)}`}</p>
    <ul>${lines}</ul>${asleep.length ? `<p>${t("Watch.Asleep", { names: asleep.map(member => member.shortName).join(", ") })}</p>` : ""}<p class="tcs1e-result">${edge}</p>
    ${distanceLine}
    ${notes.length ? `<p class="tcs1e-hint">${notes.join(" · ")}</p>` : ""}
    ${dice}`;
  await postCard({ title: t("Surprise.Title"), body, rolls: [...(manual ? [] : [partyDie]), ...(monstersAlert || rolledBefore ? [] : [monsterDie])], icon: "fa-solid fa-bolt" });
  await log(`${t("Surprise.Title")}: ${edge}`);
  return { partyDie, monsterDie, people, monsterSeg, edge };
}

/**
 * Turn undead on the OSRIC table.
 * @param {object} args
 * @param {number} args.level   Cleric level (paladins: level - 2)
 * @param {number} args.type    Undead type 1-13
 * @param {boolean} [args.evil] Evil clerics command on a D result
 */
export async function turnUndead({ level, type, evil = false }) {
  const turning = table("undead.turning");
  const row = turning.rows.find(r => r.type === type);
  const column = turning.levelColumns.find(c => level >= c.min && level <= c.max);
  const need = level < 1 || !row || !column ? "-" : row[column.key];
  const rolls = [];
  let outcome;
  let success = false;
  if (need === "-") {
    outcome = t("Turning.Impossible");
  } else if (need === "T" || need === "D") {
    success = true;
    outcome = need === "D" ? (evil ? t("Turning.Commanded") : t("Turning.Destroyed")) : t("Turning.Turned");
  } else {
    const d20 = await roll("1d20");
    rolls.push(d20);
    success = d20.total >= Number(need);
    outcome = success ? t("Turning.Turned") : t("Turning.Failed");
    outcome = `${d20.total} vs ${need}: ${outcome}`;
  }
  let extra = "";
  if (success) {
    const count = await roll(need === "D" ? "1d6+6" : type === 13 ? "1d2" : "2d6");
    const rounds = await roll("3d4");
    rolls.push(count, rounds);
    extra = `<p>${t("Turning.Affects", { n: count.total })}${need === "D" && !evil ? "" : ` ${t("Turning.Duration", { n: evil && need === "D" ? "24h" : `${rounds.total} rounds` })}`}</p>`;
  }
  const body = `<p>${t("Turning.Detail", { level, type, example: row?.example ?? "?" })}</p>
    <p class="tcs1e-result tone-${success ? "good" : "bad"}">${outcome}</p>${extra}`;
  await postCard({ title: t("Turning.Title"), body, rolls, icon: "fa-solid fa-skull", secret: false });
  await log(`${t("Turning.Title")} (type ${type}): ${outcome}`);
  return { success, need };
}
