/* Drag actors from the sidebar (or a compendium) onto the party strip or the party editor. */
import { t } from "./config.mjs";
import { baseParty, masterOf, partyActors, partySource, serves, setMaster } from "./party.mjs";
import { getState, updateState } from "./state.mjs";

/** The world actor in a drop, importing it first if it came from a compendium. */
async function droppedActor(event) {
  const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
  if (data?.type !== "Actor" || !data.uuid) return null;
  const actor = await fromUuid(data.uuid);
  if (!actor) return null;
  if (!actor.pack) return actor;
  const imported = await game.actors.importFromCompendium(game.packs.get(actor.pack), actor.id);
  if (imported) ui.notifications.info(t("Party.Imported", { name: imported.name }));
  return imported;
}

/** Put a character in the party; the first change starts from whatever the party is now. */
export async function addToParty(actor) {
  if (actor.type !== "character") return ui.notifications.warn(t("Party.DropOnMaster", { name: actor.name }));
  const start = partySource() === "chosen" ? getState().party : baseParty().map(a => a.id);
  if (start.includes(actor.id)) return;
  await updateState(state => { state.party = [...new Set([...start, actor.id])]; });
  ui.notifications.info(t("Party.Added", { name: actor.name }));
}

/** Take a character out of the party; the first change starts from whatever the party is now. */
export async function removeFromParty(actor) {
  // Henchmen come with their master, so they can't be removed on their own
  const master = masterOf(actor);
  if (master && actor.type === "character" && partyActors().some(member => member.id === master.id)) {
    return ui.notifications.warn(t("Party.FollowsMaster", { name: actor.name, master: master.name }));
  }
  const start = partySource() === "chosen" ? getState().party : baseParty().map(a => a.id);
  if (!start.includes(actor.id)) return ui.notifications.warn(t("Party.NotInList", { name: actor.name }));
  await updateState(state => { state.party = start.filter(id => id !== actor.id); });
  ui.notifications.info(t("Party.Removed", { name: actor.name }));
}

/** Link an actor to a master: characters become henchmen, anything else an animal or familiar. */
export async function attachTo(master, actor) {
  if (actor.id === master.id) return;
  if (serves(master, actor)) return ui.notifications.warn(t("Party.Loop", { name: actor.name, master: master.name }));
  await setMaster(actor, master);
  ui.notifications.info(t(actor.type === "character" ? "Party.NowWorksFor" : "Party.NowWith", { name: actor.name, master: master.name }));
}

/**
 * Make `zone` accept dropped actors. Dropping on an element matching `masterSelector`
 * (with a data-id) links the actor to that character; anywhere else adds it to the party.
 */
export function acceptActorDrops(zone, { masterSelector, after } = {}) {
  if (!zone) return;
  const clear = () => zone.querySelectorAll(".tcs1e-drop-target").forEach(el => el.classList.remove("tcs1e-drop-target"));
  zone.addEventListener("dragover", event => {
    event.preventDefault();
    const master = masterSelector ? event.target.closest(masterSelector) : null;
    const target = master ?? zone;
    if (!target.classList.contains("tcs1e-drop-target")) {
      clear();
      target.classList.add("tcs1e-drop-target");
    }
  });
  zone.addEventListener("dragleave", event => {
    if (!zone.contains(event.relatedTarget)) clear();
  });
  zone.addEventListener("drop", async event => {
    event.preventDefault();
    clear();
    const actor = await droppedActor(event);
    if (!actor) return;
    const masterId = masterSelector ? event.target.closest(masterSelector)?.dataset.id : null;
    const master = masterId ? game.actors.get(masterId) : null;
    if (master) await attachTo(master, actor);
    else await addToParty(actor);
    after?.();
  });
}
