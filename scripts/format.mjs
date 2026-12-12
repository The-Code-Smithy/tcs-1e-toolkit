/* Small text formatters shared by the rules and the windows. */

/** 7 → "07". */
export const pad2 = n => String(n).padStart(2, "0");

/** A modifier with its sign: 2 → "+2", -1 → "-1", 0 → "0". Anything not a number is shown as it is. */
export const signed = n => (typeof n !== "number" ? n : n > 0 ? `+${n}` : `${n}`);

/** Hours and minutes as "07:05". */
export const hhmm = (hour, minute) => `${pad2(hour)}:${pad2(minute)}`;
