/*
 * The camp's tasks, settled at once. The GM gives each character a task (water, foraging, hunting,
 * shelter or firewood) and resolves them all together: one card, grouped by task. A character over
 * the GM's daily limit for a task is skipped and the card says so; water's limit is the party's, and
 * one resolve with any number looking is one of its searches. Afterwards everyone goes back to
 * no task, except those who failed to find shelter or firewood: they keep searching, and the next
 * resolve tries again. The clock moves once, by the longest task that was made.
 */
import { postCard } from "../../chat.mjs";
import { advance, dayOf } from "../../clock.mjs";
import { t } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { membersWithActors, party } from "../../party.mjs";
import { getState, log, updateState } from "../../state.mjs";
import { LIMITED, PARTY_LIMITED, SEARCHES, dailyLimit, searchTurns } from "./chances.mjs";
import { forage } from "./food.mjs";
import { hunt } from "./hunt.mjs";
import { chancesHere, searchFor, searchWater, whereNow } from "./search.mjs";

/** The tasks, in the order the card shows them. */
export const TASKS = Object.keys(SEARCHES);

const RESOLVE = { water: searchWater, food: forage, hunt, shelter: searchFor, firewood: searchFor };

/** Those who fail at these keep at it until they find it. */
const KEEP_SEARCHING = ["shelter", "firewood"];

export const TASK_ICONS = {
  water: "fa-solid fa-droplet", food: "fa-solid fa-seedling", hunt: "fa-solid fa-paw",
  shelter: "fa-solid fa-tent", firewood: "fa-solid fa-tree"
};

/** Each character's task: { memberId: kind }. */
export const tasksOf = (state = getState()) => state.forage?.tasks ?? {};

/** Only the terrain list can be searched (the extra OSRIC tables have no chances). */
export const canSearchHere = (state = getState()) => DATA.config.compendium.terrains.includes(state.wandering.terrain);

/** How many times a character has made a search today. */
const timesToday = (state, id, kind) => (state.forage?.day === dayOf() ? state.forage.done?.[id]?.[kind] ?? 0 : 0);

/** How many times the party has made a party-limited search today. */
const partyTimesToday = (state, kind) => (state.forage?.day === dayOf() ? state.forage.partyDone?.[kind] ?? 0 : 0);

/** Those over the daily limit, and the card's line for each (one line when the limit is the party's). */
function overLimit(kind, entries, state) {
  const limit = dailyLimit(kind);
  if (limit === null) return { over: [], lines: [] };
  const task = t(`Forage.Task.${kind}`);
  if (PARTY_LIMITED.includes(kind)) {
    return partyTimesToday(state, kind) >= limit
      ? { over: entries, lines: [t("Forage.OverLimitParty", { task, n: limit })] }
      : { over: [], lines: [] };
  }
  const over = entries.filter(({ member }) => timesToday(state, member.id, kind) >= limit);
  return { over, lines: over.map(({ member }) => t("Forage.OverLimit", { name: member.shortName, task, n: limit })) };
}

const section = (kind, lines) => `<h4><i class="${TASK_ICONS[kind]}"></i> ${t(`Forage.Task.${kind}`)}</h4>${lines.map(line => `<p>${line}</p>`).join("")}`;

/** One task for everyone given it: who is skipped, the rolls, and what changes afterwards. */
async function resolveTask(kind, entries, where, state) {
  const chances = chancesHere(kind, where);
  if (!chances) return { lines: [t("Forage.NotSetShort")], rolls: [], counted: [], partyCounted: false, clear: [], turns: 0, logPart: null };
  const { over, lines } = overLimit(kind, entries, state);
  const going = entries.filter(entry => !over.includes(entry));
  const clear = over.map(({ member }) => member.id);
  if (!going.length) return { lines, rolls: [], counted: [], partyCounted: false, clear, turns: 0, logPart: null };

  const result = await RESOLVE[kind](going, chances);
  lines.push(...result.lines);
  if (result.unset) return { lines, rolls: result.rolls, counted: [], partyCounted: false, clear, turns: 0, logPart: null };
  const done = going.filter(({ member }) => !KEEP_SEARCHING.includes(kind) || result.found.has(member.id));
  const partyLimited = PARTY_LIMITED.includes(kind);
  return {
    lines,
    rolls: result.rolls,
    counted: LIMITED.includes(kind) && !partyLimited ? going.map(({ member }) => member.id) : [],
    partyCounted: partyLimited,
    clear: [...clear, ...done.map(({ member }) => member.id)],
    turns: searchTurns(kind),
    logPart: `${t(`Forage.Task.${kind}`)} ${result.found.size}/${going.length}`
  };
}

/** Resolve every character's task at once. */
export async function resolveTasks() {
  const state = getState();
  if (!canSearchHere(state)) return ui.notifications.warn(t("Forage.NotHere", { terrain: state.wandering.terrain }));
  const tasks = tasksOf(state);
  const assigned = membersWithActors(party()).filter(({ member }) => TASKS.includes(tasks[member.id]));
  if (!assigned.length) return ui.notifications.warn(t("Forage.NoTasks"));

  const where = whereNow(state);
  const sections = [];
  const rolls = [];
  const counted = {};
  const partyCounted = [];
  const clear = [];
  const logParts = [];
  let turns = 0;
  for (const kind of TASKS) {
    const entries = assigned.filter(({ member }) => tasks[member.id] === kind);
    if (!entries.length) continue;
    const result = await resolveTask(kind, entries, where, state);
    sections.push(section(kind, result.lines));
    rolls.push(...result.rolls);
    for (const id of result.counted) (counted[id] ??= []).push(kind);
    if (result.partyCounted) partyCounted.push(kind);
    clear.push(...result.clear);
    if (result.logPart) logParts.push(result.logPart);
    turns = Math.max(turns, result.turns);
  }

  const time = turns ? `<p><em>${t("Forage.TimePasses", { n: turns })}</em></p>` : "";
  await postCard({ title: t("Forage.ResolveTitle"), body: `<p>${where.label}</p>${sections.join("")}${time}`, rolls, icon: "fa-solid fa-campground" });
  const today = dayOf();
  await updateState(next => {
    if (next.forage.day !== today) Object.assign(next.forage, { day: today, done: {}, partyDone: {} });
    for (const [id, kinds] of Object.entries(counted)) {
      const done = (next.forage.done[id] ??= {});
      for (const kind of kinds) done[kind] = (done[kind] ?? 0) + 1;
    }
    const partyDone = (next.forage.partyDone ??= {});
    for (const kind of partyCounted) partyDone[kind] = (partyDone[kind] ?? 0) + 1;
    for (const id of clear) delete next.forage.tasks[id];
  });
  if (logParts.length) await log(`${t("Forage.ResolveTitle")}: ${logParts.join(", ")}`);
  if (turns) await advance(turns);
}
