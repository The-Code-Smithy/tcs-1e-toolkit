/*
 * Joining and leaving the party, and taking service. The party is the ARS Party Tracker; a henchman
 * is in it while their master is, so ARS looks after their effects too.
 */
import { setTrackerMembers } from "./ars-party.mjs";
import { t } from "./config.mjs";
import { companionsOf, masterOf, partyIds, serves, setMaster } from "./party.mjs";

const inParty = actor => partyIds().includes(actor.id);

/** These ids and everyone who serves them as a henchman, all the way down. */
function withHenchmen(ids) {
  const out = [];
  const add = id => {
    if (out.includes(id)) return;
    out.push(id);
    for (const henchman of companionsOf(game.actors.get(id)).filter(c => c.type === "character")) add(henchman.id);
  };
  ids.forEach(add);
  return out;
}

/** Take a character and their henchmen out of the tracker. */
const leave = actor => {
  const leaving = new Set(withHenchmen([actor.id]));
  return setTrackerMembers(partyIds().filter(id => !leaving.has(id)));
};

/** Put a character (and their henchmen) in the party. */
export async function addToParty(actor) {
  if (actor.type !== "character") return ui.notifications.warn(t("Party.DropOnMaster", { name: actor.name }));
  if (inParty(actor)) return;
  await setTrackerMembers(withHenchmen([...partyIds(), actor.id]));
  ui.notifications.info(t("Party.Added", { name: actor.name }));
}

/** Take a character (and their henchmen) out of the party. A henchman is dismissed instead. */
export async function removeFromParty(actor) {
  const master = masterOf(actor);
  if (master && actor.type === "character" && inParty(master)) {
    return ui.notifications.warn(t("Party.FollowsMaster", { name: actor.name, master: master.name }));
  }
  if (!inParty(actor)) return ui.notifications.warn(t("Party.NotInList", { name: actor.name }));
  await leave(actor);
  ui.notifications.info(t("Party.Removed", { name: actor.name }));
}

/** A character takes service with a master (joining the party if the master is in it); a creature becomes their animal or familiar. */
export async function hire(master, actor) {
  if (actor.id === master.id) return;
  if (serves(master, actor)) return ui.notifications.warn(t("Party.Loop", { name: actor.name, master: master.name }));
  await setMaster(actor, master);
  if (actor.type === "character" && inParty(master)) await setTrackerMembers(withHenchmen(partyIds()));
  ui.notifications.info(t(actor.type === "character" ? "Party.NowWorksFor" : "Party.NowWith", { name: actor.name, master: master.name }));
}

/** Leave service but stay in the party on their own. */
export async function release(actor) {
  const master = masterOf(actor);
  await setMaster(actor, null);
  ui.notifications.info(t("Party.Released", { name: actor.name, master: master?.name ?? "" }));
}

/** Leave service and the party, with any henchmen of their own. */
export async function dismiss(actor) {
  const master = masterOf(actor);
  await leave(actor);
  await setMaster(actor, null);
  ui.notifications.info(t("Party.Dismissed", { name: actor.name, master: master?.name ?? "" }));
}
