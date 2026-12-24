/*
 * Carriers: pack animals and carts. ARS adds up what an NPC carries but works out encumbrance only
 * for characters (from Strength), so a mule or a cart never slows the party. A carrier has two
 * limits the GM sets: its normal load, carried at full speed, and its maximum load, carried at half
 * speed. More than that and it can't move.
 *
 * An animal carries for its master (it is their companion, on their portrait). A cart, a wagon or a
 * shared animal (the party's donkey) belongs to the whole party and has a tile of its own on the
 * strip; a cart moves at its own ARS Movement, which the GM sets to that of the animal pulling it.
 */
import { MODULE } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { isAway } from "../../ars-party.mjs";
import { masterOf, moveToFeet } from "../../party.mjs";

const FLAG = "carrier";

/** OSRIC's draft horse: 400 lb at normal speed, up to twice that at half speed. */
export const defaultCapacity = () => ({ ...DATA.config.carriers.default });

/** @returns {{normal: number, max: number, party: boolean}|null} the GM's limits for this actor, if it carries */
export function carrierOf(actor) {
  const carrier = actor?.getFlag?.(MODULE, FLAG);
  return carrier?.normal > 0 ? { normal: carrier.normal, max: Math.max(carrier.max, carrier.normal), party: !!carrier.party } : null;
}

export const setCarrier = (actor, { normal, max, party }) => actor.setFlag(MODULE, FLAG, { normal, max: Math.max(max, normal), party: !!party });

export const clearCarrier = actor => actor.unsetFlag(MODULE, FLAG);

/** A party carrier stops travelling with the party; its limits are kept for next time. */
export async function leaveParty(actor) {
  const carrier = carrierOf(actor);
  if (carrier?.party) await setCarrier(actor, { ...carrier, party: false });
}

/** Carriers that belong to the whole party: carts, wagons, a shared pack animal. */
export const partyCarriers = () => game.actors.filter(actor => carrierOf(actor)?.party);

/** carriesFor's answer for a carrier that belongs to the whole party. */
export const PARTY = "party";

/**
 * Whom a carrier carries for: PARTY for one of the party's own, its master for an animal on someone's
 * portrait, null for an actor that isn't a carrier or has no master.
 */
export function carriesFor(actor) {
  const carrier = carrierOf(actor);
  if (!carrier) return null;
  return carrier.party ? PARTY : masterOf(actor);
}

/** What it carries (lb): ARS's own total of carried and equipped items. */
const loadOf = actor => Number.parseFloat(actor.carriedweight) || 0;

/** "full" within its normal load, "half" up to its maximum, "over" beyond that. */
export function bandOf(load, { normal, max }) {
  if (load <= normal) return "full";
  return load <= max ? "half" : "over";
}

const SPEED = { full: 1, half: 0.5, over: 0 };

/**
 * A carrier, flattened for the strip and the panels.
 * @returns {object|null}
 */
export function describeCarrier(actor) {
  const carrier = carrierOf(actor);
  if (!carrier) return null;
  const load = loadOf(actor);
  const band = bandOf(load, carrier);
  const baseFeet = moveToFeet(actor.movement ?? actor.system?.attributes?.movement?.value);
  return {
    id: actor.id,
    name: actor.name,
    shortName: actor.name.split(/\s+/)[0],
    img: actor.img,
    party: carrier.party,
    normal: carrier.normal,
    max: carrier.max,
    load: Math.round(load),
    band,
    baseFeet,
    moveFeet: Math.floor(baseFeet * SPEED[band]),
    moveInches: Math.round((baseFeet * SPEED[band]) / 10)
  };
}

/** The animals carrying for these members, and the party's own carriers: everything that travels with the party. */
export function carriersWith(members) {
  const animals = members.flatMap(member => member.pets.map(pet => game.actors.get(pet.id)));
  const actors = [...animals, ...partyCarriers()].filter(actor => actor && !isAway(actor.id));
  const seen = new Set();
  return actors.filter(actor => !seen.has(actor.id) && seen.add(actor.id)).map(describeCarrier).filter(Boolean);
}
