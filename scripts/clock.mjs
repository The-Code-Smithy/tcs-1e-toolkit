/* Dungeon time: advancing turns moves the world clock and does the book-keeping OSRIC asks for. */
import { getSetting, t } from "./config.mjs";
import { DATA } from "./data.mjs";
import { burn, syncTokenLights } from "./rules/lights.mjs";
import { check } from "./rules/wandering.mjs";
import { addLog, getState, updateState } from "./state.mjs";

const turnSeconds = () => DATA.config.turnSeconds;

/**
 * Advance the game by whole turns.
 * @param {number} turns
 * @param {object} [options]
 * @param {boolean} [options.rest]  The party spends this time resting
 */
export async function advance(turns, { rest = false } = {}) {
  if (!game.user.isGM || turns < 1) return;
  let checks = 0;
  const longRest = turns >= getSetting("longRestHours") * 6;

  await updateState(state => {
    const { undo, log, ...snapshot } = foundry.utils.deepClone(state);
    state.undo = { state: snapshot, seconds: turns * turnSeconds() };

    const from = state.turn;
    state.turn += turns;
    state.sinceRest = rest || longRest ? 0 : state.sinceRest + turns;

    const { every, auto } = state.wandering;
    if (auto && every > 0) checks = Math.floor(state.turn / every) - Math.floor(from / every);

    for (const name of burn(state, turns)) addLog(state, t("Lights.WentOut", { name }), { kind: "warn" });

    const label = turns === 1 ? t("Clock.TurnLog", { turn: state.turn }) : t("Clock.TurnsLog", { turns, turn: state.turn });
    addLog(state, rest ? `${label} ${t("Clock.Rested")}` : label);
    if (!rest && state.sinceRest > DATA.config.rest.every) {
      addLog(state, t("Rest.Overdue", { n: state.sinceRest }), { kind: "warn" });
    }
  });

  await game.time.advance(turns * turnSeconds());
  await syncTokenLights();
  // Many checks at once (a long rest): roll them all, but only report encounters
  for (let i = 0; i < checks; i++) await check({ announce: checks === 1 });
}

/** Undo the last advance: restore the dashboard and wind the clock back. */
export async function undo() {
  const { undo: last } = getState();
  if (!game.user.isGM || !last) return;
  await updateState(state => {
    Object.assign(state, last.state, { undo: null });
    addLog(state, t("Clock.Undone"));
  });
  await game.time.advance(-last.seconds);
  await syncTokenLights();
}

/** World time as a short clock label and day count. */
export function clockLabel(worldTime = game.time.worldTime) {
  const calendar = game.time.calendar;
  // Calendaria knows its own calendar and year offset; use it for the current date
  const calendaria = globalThis.CALENDARIA?.api;
  if (calendaria?.formatDate && worldTime === game.time.worldTime) {
    try {
      const c = calendar.timeToComponents(worldTime);
      const time = `${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")}`;
      const day = calendaria.formatDate();
      if (day) return { time, day };
    } catch (err) {
      console.warn("TCS 1e Toolkit | Calendaria date failed, using core calendar", err);
    }
  }
  const c = calendar?.timeToComponents?.(worldTime);
  if (c) {
    const month = calendar.months?.values?.[c.month];
    const monthName = month ? game.i18n.localize(month.name) : "";
    const year = c.year + (calendar.years?.yearZero ?? 0);
    const time = `${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")}`;
    return { time, day: monthName ? `${c.dayOfMonth + 1} ${monthName}, ${year}` : t("Clock.Day", { n: c.day + 1 }) };
  }
  const minutes = Math.floor(worldTime / 60);
  const hh = String(Math.floor(minutes / 60) % 24).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return { time: `${hh}:${mm}`, day: t("Clock.Day", { n: Math.floor(minutes / 1440) + 1 }) };
}
