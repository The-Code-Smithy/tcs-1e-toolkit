/*
 * One encounter from start to finish, as the Encounters panel runs it. A check or an encounter roll
 * finds who the party meets and rolls the monsters' surprise die (wandering.mjs), then waits. The
 * party rolls their own d6; settling surprise gives each character's segments, the distance and the
 * direction on one card. While the watch is on, only those on watch face it; everyone else is
 * asleep. Surprise can also be rolled on its own, with no encounter waiting.
 */
import { party } from "../party.mjs";
import { getState, updateState } from "../state.mjs";
import { surprise, surpriseChances } from "./encounter.mjs";
import { surpriseFor } from "./watch.mjs";

/** The encounter waiting on the party's surprise roll, or null. */
export const waitingEncounter = (state = getState()) => state.encounter ?? null;

/** Tables kept by uuid, back as tables (any that have gone are left out). */
const tablesOf = async uuids => (await Promise.all((uuids ?? []).map(uuid => fromUuid(uuid)))).filter(Boolean);

/**
 * Settle surprise: for the encounter waiting on it, or on its own.
 * @param {object} args
 * @param {number} [args.partyRoll]  The players' d6 (blank: the toolkit rolls it)
 * @param {{outdoors: boolean, terrain: string}} args.place  Where surprise on its own happens (the panel's choice)
 */
export async function settleSurprise({ partyRoll = 0, place }) {
  const state = getState();
  const waiting = waitingEncounter(state);
  const { members, asleep } = surpriseFor(state.watch, party());
  const chances = surpriseChances({ ui: state.ui, lights: state.lights, members });
  const where = waiting
    ? {
      outdoors: waiting.outdoors, terrain: waiting.terrain, noisy: chances.on.noisy,
      linked: await tablesOf(waiting.distance), direction: { linked: await tablesOf(waiting.direction) }
    }
    : { ...place, noisy: chances.on.noisy };
  await surprise({
    members,
    asleep,
    partyChance: chances.party,
    monsterChance: chances.monsters,
    monstersAlert: chances.on.alert,
    partyRoll,
    monsterRoll: waiting?.monsterDie ?? 0,
    notes: chances.notes,
    where
  });
  // The encounter is settled, and a typed roll is used once
  await updateState(next => {
    next.encounter = null;
    next.ui.partyRoll = 0;
  });
}
