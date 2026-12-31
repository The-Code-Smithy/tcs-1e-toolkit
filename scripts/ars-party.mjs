/*
 * The ARS Party Tracker holds the party. The toolkit reads it and changes it the way the tracker
 * does itself, so the two always agree (ARS only times out effects on its own party's members).
 */

/** The tracker's saved list: [{ id, uuid, name, away? }], in its order. */
function trackerEntries() {
  try {
    return game.settings.get("ars", "partyMembers") ?? [];
  } catch {
    return [];
  }
}

/** The tracker's members, in its order, also those marked as away. */
export const trackerMembers = () => trackerEntries().map(entry => game.actors.get(entry.id)).filter(Boolean);

export const trackerIds = () => trackerMembers().map(actor => actor.id);

/** True if the GM marked this member as away in the tracker (not with the party, no shares). */
export const isAway = id => trackerEntries().some(entry => entry.id === id && entry.away);

/** Who was there for a find, to share it out; those away start struck off. @returns {Array<{id, name, away?}>} */
export const whoIsThere = () => trackerMembers().map(actor => ({
  id: actor.id, name: actor.name, ...(isAway(actor.id) ? { away: true } : {})
}));

/**
 * Put the tracker's members in this order (the party's marching order). Members not named keep
 * their place after those named. Nothing is saved if the order is the same.
 * @param {string[]} ids  Actor ids, front to back
 */
export async function orderTracker(ids) {
  const current = trackerEntries();
  const rank = entry => {
    const at = ids.indexOf(entry.id);
    return at === -1 ? ids.length + current.indexOf(entry) : at;
  };
  const ordered = [...current].sort((a, b) => rank(a) - rank(b));
  if (ordered.every((entry, i) => entry === current[i])) return;
  await game.settings.set("ars", "partyMembers", ordered);
}

/**
 * Make the tracker hold exactly these characters, logging each change in the tracker's own log.
 * @param {string[]} ids  Actor ids, in order
 */
export async function setTrackerMembers(ids) {
  // The ARS setting is the only copy of the list; the tracker redraws itself when it changes
  const current = trackerEntries();
  const byId = new Map(current.map(entry => [entry.id, entry]));
  const wanted = new Set(ids);
  const log = [];
  for (const entry of current) {
    if (!wanted.has(entry.id)) log.push(game.i18n.format("ARS.party.log.memberRemoved", { name: entry.name }));
  }
  const list = [];
  for (const id of new Set(ids)) {
    const actor = game.actors.get(id);
    if (!actor) continue;
    // Keep what ARS stores with a member (such as being away)
    list.push(byId.get(id) ?? { id, uuid: actor.uuid, name: actor.name });
    if (!byId.has(id)) log.push(game.i18n.format("ARS.party.log.memberAdded", { name: actor.name }));
  }
  if (!log.length) return;
  await game.settings.set("ars", "partyMembers", list);
  for (const line of log) await game.party?.addLogEntry?.(line);
}
