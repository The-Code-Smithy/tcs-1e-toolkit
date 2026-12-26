/* Dungeon time: advancing turns moves the world clock and does the book-keeping OSRIC asks for. */
import { getSetting, t } from "./config.mjs";
import { DATA } from "./data.mjs";
import { hhmm } from "./format.mjs";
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
    // The log and the GM's notes are never wound back
    const { undo, log, notes, notices, ...snapshot } = foundry.utils.deepClone(state);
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

/** Seconds in a calendar day (Calendaria and other calendars may not use 24 hours). */
export function secondsPerDay() {
  const days = game.time.calendar?.days ?? {};
  return (days.hoursPerDay ?? 24) * (days.minutesPerHour ?? 60) * (days.secondsPerMinute ?? 60);
}

/** Which day a world time falls on, counted from the start of the calendar. */
export const dayOf = (worldTime = game.time.worldTime) => Math.floor(worldTime / secondsPerDay());

/** A world time as a calendar date: { year (as shown), month (index), dayOfMonth (from 1) }. */
export function calendarDate(worldTime) {
  const calendar = game.time.calendar;
  const c = calendar?.timeToComponents?.(worldTime);
  if (!c) return { year: 1, month: 0, dayOfMonth: dayOf(worldTime) + 1 };
  return { year: c.year + (calendar.years?.yearZero ?? 0), month: c.month, dayOfMonth: c.dayOfMonth + 1 };
}

/** The world time a calendar date starts at (the reverse of calendarDate). */
export function dateTime({ year, month = 0, dayOfMonth = 1 }) {
  const calendar = game.time.calendar;
  const months = calendar?.months?.values ?? [];
  if (!calendar?.componentsToTime || !months.length) return (Math.max(1, dayOfMonth) - 1) * secondsPerDay();
  const m = Math.min(Math.max(0, month), months.length - 1);
  const day = months.slice(0, m).reduce((sum, mo) => sum + mo.days, 0) + Math.min(Math.max(1, dayOfMonth), months[m].days) - 1;
  return calendar.componentsToTime({ year: year - (calendar.years?.yearZero ?? 0), day });
}

/** "3 Hammer" style date (day and month), or "Day 12" without a calendar. */
export function shortDate(worldTime) {
  const calendar = game.time.calendar;
  const c = calendar?.timeToComponents?.(worldTime);
  const month = c && calendar.months?.values?.[c.month];
  return month ? `${c.dayOfMonth + 1} ${game.i18n.localize(month.name)}` : t("Clock.Day", { n: dayOf(worldTime) + 1 });
}

/** World time as a short clock label and day count. */
export function clockLabel(worldTime = game.time.worldTime) {
  const calendar = game.time.calendar;
  // Calendaria knows its own calendar and year offset; use it for the current date
  const calendaria = globalThis.CALENDARIA?.api;
  if (calendaria?.formatDate && worldTime === game.time.worldTime) {
    try {
      const c = calendar.timeToComponents(worldTime);
      const day = calendaria.formatDate();
      if (day) return { time: hhmm(c.hour, c.minute), day };
    } catch (err) {
      console.warn("TCS 1e Toolkit | Calendaria date failed, using core calendar", err);
    }
  }
  const c = calendar?.timeToComponents?.(worldTime);
  if (c) {
    const month = calendar.months?.values?.[c.month];
    const year = c.year + (calendar.years?.yearZero ?? 0);
    return { time: hhmm(c.hour, c.minute), day: month ? `${shortDate(worldTime)}, ${year}` : t("Clock.Day", { n: c.day + 1 }) };
  }
  const minutes = Math.floor(worldTime / 60);
  return { time: hhmm(Math.floor(minutes / 60) % 24, minutes % 60), day: t("Clock.Day", { n: Math.floor(minutes / 1440) + 1 }) };
}
