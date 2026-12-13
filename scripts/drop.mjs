/* Drag actors from the sidebar (or a compendium) onto the party strip or the Party window. */
import { t } from "./config.mjs";
import { addToParty, hire } from "./membership.mjs";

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

/**
 * Make `zone` accept dropped actors. A character joins the party wherever it lands; an animal or
 * familiar dropped on an element matching `masterSelector` (with a data-id) goes with that character.
 * Henchmen are hired from the strip's right-click menu, never by a drop.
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
    if (actor.type !== "character" && master) await hire(master, actor);
    else await addToParty(actor);
    after?.();
  });
}
