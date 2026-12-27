/*
 * Drag onto the party strip or the Party window. Actors from the sidebar (or a compendium) join the
 * party or a master; on the strip, an NPC dropped clear of the portraits travels with the party as a
 * cart, and an item dropped on someone (a portrait, an animal, a cart) moves to them.
 */
import { t } from "./config.mjs";
import { addToParty, hire } from "./membership.mjs";
import { carrierOf, setCarrier } from "./rules/carriers/carrier.mjs";
import { editCarrier } from "./rules/carriers/menu.mjs";
import { moveItem } from "./transfer.mjs";

const dragData = event => foundry.applications.ux.TextEditor.implementation.getDragEventData(event);

/** The world actor in a drop, importing it first if it came from a compendium. */
async function droppedActor(data) {
  if (data?.type !== "Actor" || !data.uuid) return null;
  const actor = await fromUuid(data.uuid);
  if (!actor) return null;
  if (!actor.pack) return actor;
  const imported = await game.actors.importFromCompendium(game.packs.get(actor.pack), actor.id);
  if (imported) ui.notifications.info(t("Party.Imported", { name: imported.name }));
  return imported;
}

/** An NPC put on the strip itself: it travels with the party as a cart, once it has a capacity. */
async function addCart(actor) {
  const carrier = carrierOf(actor);
  if (!carrier) return editCarrier(actor, { party: true });
  if (!carrier.party) await setCarrier(actor, { ...carrier, party: true });
  ui.notifications.info(t("Carrier.Joined", { name: actor.name }));
}

/** An item dropped on someone on the strip moves to them. Items from the sidebar or a compendium are left to the sheets. */
async function dropItem(data, target) {
  const item = data?.uuid ? await fromUuid(data.uuid) : null;
  if (!(item?.parent instanceof Actor)) return ui.notifications.warn(t("Transfer.NotOwned"));
  return moveItem(item, target);
}

/**
 * Make `zone` accept drops.
 * @param {HTMLElement} zone
 * @param {object} [options]
 * @param {string} [options.masterSelector]  Elements (with a data-id) an animal or familiar can be dropped on
 * @param {boolean} [options.strip]  The party strip: carts and items can be dropped too
 * @param {Function} [options.after]  Called after an actor drop
 */
export function acceptActorDrops(zone, { masterSelector, strip = false, after } = {}) {
  if (!zone) return;
  const targetOf = event => {
    if (strip) return event.target.closest("[data-id]");
    return masterSelector ? event.target.closest(masterSelector) : null;
  };
  const clear = () => zone.querySelectorAll(".tcs1e-drop-target").forEach(el => el.classList.remove("tcs1e-drop-target"));
  zone.addEventListener("dragover", event => {
    event.preventDefault();
    const target = targetOf(event) ?? zone;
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
    const data = dragData(event);
    const onto = game.actors.get(targetOf(event)?.dataset.id);
    if (data?.type === "Item") {
      if (strip && onto) await dropItem(data, onto);
      return;
    }
    const actor = await droppedActor(data);
    if (!actor) return;
    const master = game.actors.get(masterSelector ? event.target.closest(masterSelector)?.dataset.id : null);
    if (actor.type !== "character" && master) await hire(master, actor);
    else if (actor.type !== "character" && strip && !onto) await addCart(actor);
    else await addToParty(actor);
    after?.();
  });
}
