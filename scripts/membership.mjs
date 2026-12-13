/*
 * Joining and leaving the party, and taking service. The party is the ARS Party Tracker; a henchman
 * is in it while their master is, so ARS looks after their effects too. A hired henchman moves into
 * their master's Actor folder (so dropping the party's folder on a map brings them), and goes back
 * to the folder they came from when dismissed.
 */
import { setTrackerMembers } from "./ars-party.mjs";
import { MODULE, t } from "./config.mjs";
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

/** Where a hired henchman lived before they moved in with their master. */
const HOME = `flags.${MODULE}.homeFolder`;

/** Move a henchman into their master's folder, remembering where they came from (the first time). */
async function moveInWith(actor, master) {
  const folder = master.folder?.id;
  if (!folder || actor.folder?.id === folder) return;
  const home = foundry.utils.getProperty(actor, HOME) ?? actor.folder?.id ?? null;
  await actor.update({ folder, [HOME]: home });
}

/** Send a dismissed henchman back to the folder they came from, if it still exists. */
async function goHome(actor) {
  const home = foundry.utils.getProperty(actor, HOME);
  if (home === undefined) return;
  const update = { [HOME]: new foundry.data.operators.ForcedDeletion() };
  if (home === null || game.folders.has(home)) update.folder = home;
  await actor.update(update);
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
  if (actor.type === "character") {
    await moveInWith(actor, master);
    if (inParty(master)) await setTrackerMembers(withHenchmen(partyIds()));
  }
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
  await goHome(actor);
  ui.notifications.info(t("Party.Dismissed", { name: actor.name, master: master?.name ?? "" }));
}
