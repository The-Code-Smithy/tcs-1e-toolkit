/*
 * ARS hides an unidentified item's name from the players but not its picture. While an item is
 * unidentified it shows a plain picture, with its own kept in a flag; identifying it puts that back.
 * The swap is part of the same save (the "pre" hooks), so the real picture is never shown first.
 */
import { MODULE } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { plainIcon } from "./plain-icon.mjs";

/** { real, plain }: the item's own picture, and the plain one it was given. */
const FLAG = "hiddenIcon";
const FLAG_PATH = `flags.${MODULE}.${FLAG}`;

/** The item types whose names ARS hides. */
const HIDDEN_TYPES = ["item", "armor", "container", "potion", "spell", "weapon"];

const IDENTIFIED = "system.attributes.identified";

/** Changes to these can change which picture an item should show. */
const DECIDING = ["name", "system.alias", IDENTIFIED];

const { getProperty, setProperty } = foundry.utils;

const isHidden = data => !!game.ars.config.settings.identificationItem
  && HIDDEN_TYPES.includes(data.type) && getProperty(data, IDENTIFIED) === false;

/** The { img, flag } an item should change to, or null. A picture the GM picked while it was hidden is left alone. */
function iconChange(data) {
  const kept = getProperty(data, FLAG_PATH);
  const untouched = data.img === kept?.plain;
  if (!isHidden(data)) return kept ? { img: untouched ? kept.real : data.img, flag: null } : null;
  if (kept && !untouched) return null;
  const real = kept?.real ?? data.img;
  const plain = plainIcon(data) ?? real;
  return plain === data.img ? null : { img: plain, flag: { real, plain } };
}

const asUpdate = ({ img, flag }) => ({ img, [FLAG_PATH]: flag });

function maskNew(item) {
  const change = iconChange(item.toObject());
  if (change) item.updateSource(asUpdate(change));
}

/** preCreateItem */
function onPreCreate(item) {
  if (!item.pack) maskNew(item);
}

/** preCreateActor: a monster arrives with its items, which get no hook of their own. */
function onPreCreateActor(actor) {
  if (!actor.pack) actor.items.forEach(maskNew);
}

/** preUpdateItem */
function onPreUpdate(item, changes) {
  const changed = path => getProperty(changes, path) !== undefined && getProperty(changes, path) !== getProperty(item, path);
  if (item.pack || !DECIDING.some(changed)) return;
  const next = item.toObject();
  for (const path of [...DECIDING, "img"]) {
    const value = getProperty(changes, path);
    if (value !== undefined) setProperty(next, path, value);
  }
  const change = iconChange(next);
  if (!change) return;
  for (const [path, value] of Object.entries(asUpdate(change))) setProperty(changes, path, value);
}

/** createItem: ARS gives an item dropped on the map a token with the item's own picture. */
function onDropped(item) {
  const token = item.parent?.token;
  const kept = item.getFlag(MODULE, FLAG);
  if (!kept || !isActiveGM() || !item.parent.getFlag("ars", "droppedItem")) return;
  if (token?.texture.src === kept.real) token.update({ "texture.src": kept.plain });
}

const updatesFor = items => items
  .map(item => ({ item, change: iconChange(item.toObject()) }))
  .filter(({ change }) => change)
  .map(({ item, change }) => ({ _id: item.id, ...asUpdate(change) }));

/** Items from before this rule, or from when ARS's item identification was switched the other way. */
async function settleAll() {
  if (!isActiveGM()) return;
  const loose = updatesFor(game.items);
  if (loose.length) await Item.updateDocuments(loose);
  const changedTokens = game.scenes.contents.flatMap(scene => scene.tokens.filter(token => !token.actorLink && token.delta?._source.items?.length));
  // World actors first: their unlinked tokens take after them
  for (const owners of [game.actors.contents, changedTokens.map(token => token.actor).filter(Boolean)]) {
    for (const actor of owners) {
      const updates = updatesFor(actor.items);
      if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
    }
  }
}

export function watchUnidentified() {
  Hooks.on("preCreateItem", onPreCreate);
  Hooks.on("preCreateActor", onPreCreateActor);
  Hooks.on("preUpdateItem", onPreUpdate);
  Hooks.on("createItem", onDropped);
  return settleAll();
}
