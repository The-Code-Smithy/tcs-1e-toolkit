/*
 * Who is riding what, and which animal pulls which cart. Both are noted on the one doing it: a rider
 * carries a flag naming their mount (a horse, or a cart they ride in, a downed PC thrown in the back
 * included), and a hitched animal one naming its cart. Only those with the party count: someone marked
 * away in the ARS Party Tracker rides or pulls nothing.
 */
import { isAway } from "../../ars-party.mjs";
import { DATA } from "../../data.mjs";
import { MODULE } from "../../config.mjs";

const RIDING = "riding";
const HITCHED = "hitchedTo";

const flagOf = (actor, key) => actor?.getFlag?.(MODULE, key) ?? null;
const withFlag = (key, id) => game.actors.filter(actor => flagOf(actor, key) === id && !isAway(actor.id));

/** The actor this one is riding (or riding in), or null. */
export const mountOf = actor => game.actors.get(flagOf(actor, RIDING)) ?? null;

/** Those riding on (or in) this carrier. */
export const ridersOf = carrier => withFlag(RIDING, carrier.id);

/** Redraw a mount's open sheet: its load changes when someone gets on or off. */
const redraw = actor => actor?.sheet?.rendered && actor.sheet.render();

export async function ride(rider, mount) {
  const before = mountOf(rider);
  await rider.setFlag(MODULE, RIDING, mount.id);
  redraw(before);
  redraw(mount);
}

export async function dismount(rider) {
  const mount = mountOf(rider);
  await rider.unsetFlag(MODULE, RIDING);
  redraw(mount);
}

/** The cart this animal is hitched to, or null. */
export const cartOf = animal => game.actors.get(flagOf(animal, HITCHED)) ?? null;

/** The animals hitched to this cart. */
export const pullersOf = cart => withFlag(HITCHED, cart.id);

export const hitch = (animal, cart) => animal.setFlag(MODULE, HITCHED, cart.id);
export const unhitch = animal => animal.unsetFlag(MODULE, HITCHED);

/**
 * A rider's own weight (lb), from the Weight on their ARS sheet. It is free text there and often
 * blank, so a blank one counts as the toolkit's stand-in and says so.
 * @returns {{weight: number, assumed: boolean}}
 */
export function bodyWeightOf(actor) {
  const typed = Number.parseFloat(String(actor.system?.details?.weight ?? "").replace(/,/g, ""));
  return typed > 0 ? { weight: typed, assumed: false } : { weight: DATA.config.carriers.rider, assumed: true };
}
