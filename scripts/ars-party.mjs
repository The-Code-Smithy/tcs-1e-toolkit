/*
 * The ARS Party Tracker holds the party. The toolkit reads it and changes it the way the tracker
 * does itself, so the two always agree (ARS only times out effects on its own party's members).
 */

/** The tracker's members, in its order. */
export function trackerMembers() {
  try {
    return (game.settings.get("ars", "partyMembers") ?? []).map(entry => game.actors.get(entry.id)).filter(Boolean);
  } catch {
    return [];
  }
}

export const trackerIds = () => trackerMembers().map(actor => actor.id);

/**
 * Make the tracker hold exactly these characters, logging each change in the tracker's own log.
 * @param {string[]} ids  Actor ids, in order
 */
export async function setTrackerMembers(ids) {
  const tracker = game.party;
  if (!tracker?.members) return;
  const wanted = new Set(ids);
  const log = [];
  for (const [id, actor] of [...tracker.members]) {
    if (wanted.has(id)) continue;
    tracker.members.delete(id);
    log.push(`Removed ${actor?.name ?? id} from Party-Tracker`);
  }
  for (const id of ids) {
    const actor = game.actors.get(id);
    if (!actor || tracker.members.has(id)) continue;
    tracker.members.set(id, actor);
    log.push(`Added ${actor.name} to Party-Tracker`);
  }
  if (!log.length) return;
  await tracker.setMembers();
  for (const line of log) await tracker.addLogEntry?.(line);
  if (tracker.rendered) tracker.render();
}
