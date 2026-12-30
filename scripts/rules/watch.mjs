/*
 * The night's watch. The GM turns the watch on when the party beds down and sets how long a watch
 * is and how many stand each one. Watches go in marching order from the front, wrapping round to
 * the start until the GM turns the watch off; those away stand none. While the watch is on, the
 * surprise roll is for those on watch, and everyone else is asleep.
 */
import { clockLabel } from "../clock.mjs";

const SECONDS_PER_HOUR = 3600;

/** Whole numbers the GM typed, or null when blank or not above zero. */
const positive = value => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** The members who stand watch `index` (0 is the first): `per` at a time, round the order. */
const standing = (members, per, index) => Array.from({ length: per }, (_, k) => members[(index * per + k) % members.length]);

/**
 * The watch now: who is up, and the watches from this one round to the same place in the order.
 * @param {object} watch    state.watch: { on, start, hours, per }
 * @param {object[]} members  The party here, in marching order
 * @returns {{current: object[], rows: {time: string, names: string, current: boolean}[]}|null}  null when it isn't kept
 */
export function watchNow(watch, members) {
  const hours = positive(watch?.hours);
  if (!watch?.on || !hours || !members.length || watch.start === null) return null;
  const per = Math.min(positive(watch.per) ?? 1, members.length);
  const length = hours * SECONDS_PER_HOUR;
  const index = Math.max(0, Math.floor((game.time.worldTime - watch.start) / length));
  const rotation = Math.ceil(members.length / per);
  const rows = Array.from({ length: rotation }, (_, i) => ({
    time: clockLabel(watch.start + (index + i) * length).time,
    names: standing(members, per, index + i).map(member => member.shortName).join(", "),
    current: i === 0
  }));
  return { current: standing(members, per, index), rows };
}

/** Who the surprise roll is for: those on watch, with everyone else asleep; or the whole party. */
export function surpriseFor(watch, members) {
  const now = watchNow(watch, members);
  if (!now) return { members, asleep: [] };
  const up = new Set(now.current.map(member => member.id));
  return { members: now.current, asleep: members.filter(member => !up.has(member.id)) };
}
