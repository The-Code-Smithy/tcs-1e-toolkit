/* Dashboard state, stored in one hidden world setting. Only a GM writes it. */
import { getSetting, setSetting } from "./config.mjs";
import { DATA } from "./data.mjs";
import { serialQueue } from "./queue.mjs";

const LOG_LIMIT = 60;

function defaults() {
  const wandering = DATA.config.wandering.dungeon;
  return {
    turn: 0,
    sinceRest: 0,
    dungeonLevel: 1,
    wandering: {
      mode: "dungeon", terrain: "Forest", urbanTime: "auto", tableUuid: "",
      chance: wandering.chance, die: wandering.die, every: wandering.every, auto: true
    },
    // Climate and season: picked, or read from Calendaria (rules/terrain.mjs)
    weather: { calendaria: false, climate: "temperate", season: "spring" },
    lights: [],
    picks: { reaction: null, checks: [], random: [], notes: [] },
    // Each character's foraging task, and the searches each has made today (rules/foraging/resolve.mjs)
    forage: { tasks: {}, day: null, done: {}, partyDone: {} },
    // The night's watch: kept from when it was turned on, in marching order (rules/watch.mjs)
    watch: { on: false, start: null, hours: 0, per: 1 },
    // The encounter waiting on the party's surprise roll (rules/encounters.mjs)
    encounter: null,
    concealed: false,
    searchTakesTurn: true,
    ui: { abreast: 1, reactionMod: 0, partySurprised: 2, monstersSurprised: 2, monstersAlert: false, trackOutdoors: false, partyRoll: 0, where: "auto",
      light: "auto", scout: "auto", scoutDoor: false, noisy: false, rangerLead: false, stealthy: 0 },
    notes: "",
    randomPc: null,
    log: [],
    // Things the GM has to act on (notices.mjs)
    notices: [],
    undo: null
  };
}

export function getState() {
  return foundry.utils.mergeObject(defaults(), getSetting("state") ?? {}, { inplace: false });
}

const enqueue = serialQueue("state update");

/**
 * Change the state. Calls run one after another, so quick clicks don't overwrite each other.
 * @param {(state: object) => void|Promise<void>} change  Edits the state in place.
 */
export function updateState(change) {
  return enqueue(async () => {
    if (!game.user.isGM) return;
    const state = getState();
    await change(state);
    await setSetting("state", state);
  });
}

/** Add a line to the dashboard log (inside an updateState change). */
export function addLog(state, text, { kind = "info", worldTime = game.time.worldTime } = {}) {
  state.log.unshift({ id: foundry.utils.randomID(), text, kind, worldTime });
  state.log.length = Math.min(state.log.length, LOG_LIMIT);
}

/** Add a log line on its own. */
export const log = (text, options) => updateState(state => addLog(state, text, options));
