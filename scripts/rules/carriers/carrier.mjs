/*
 * Carriers: pack animals and carts. ARS adds up what an NPC carries but works out encumbrance only
 * for characters (from Strength), so a mule or a cart never slows the party. A carrier has two
 * limits the GM sets: its normal load, carried at full speed, and its maximum load, carried at half
 * speed (WSG, encumbrance for animals). More than that and it can't move.
 *
 * An animal carries for its master (it is their companion, on their portrait). A cart, a wagon or a
 * shared animal (the party's donkey) belongs to the whole party and has a tile of its own on the strip.
 *
 * What counts towards a carrier's load: what is on its sheet, and anyone riding it (or riding in a
 * cart) with all they carry. A cart is pulled: it moves only with an animal hitched to it, at the
 * slowest one's pace, halved when the cart is heavily loaded (WSG, movement of vehicles). With nothing
 * hitched it doesn't move at all, and neither does a party travelling with it.
 *
 * Bulk: 1e encumbrance is weight and bulk together (DMG, Appendix O), but armour's figures are for
 * armour that is worn, spread over a body. Suits of armour and bulky shields carried as cargo count
 * against an optional limit the GM sets; going over it is a warning, for the GM to rule on.
 */
import { MODULE } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { isAway } from "../../ars-party.mjs";
import { baseFeetOf, masterOf } from "../../party.mjs";
import { bodyWeightOf, pullersOf, ridersOf } from "./harness.mjs";

const FLAG = "carrier";

/** OSRIC's draft horse: 400 lb at normal speed, up to twice that at half speed. */
export const defaultCapacity = () => ({ ...DATA.config.carriers.default, party: false, pulled: false, bulky: 0 });

const whole = value => Math.max(0, Math.floor(Number(value) || 0));

/**
 * @returns {{normal: number, max: number, party: boolean, pulled: boolean, bulky: number}|null} the GM's
 *   limits for this actor, if it carries; bulky 0 is no limit
 */
export function carrierOf(actor) {
  const carrier = actor?.getFlag?.(MODULE, FLAG);
  if (!(carrier?.normal > 0)) return null;
  return {
    normal: carrier.normal,
    max: Math.max(carrier.max, carrier.normal),
    party: !!carrier.party,
    pulled: !!carrier.pulled,
    bulky: whole(carrier.bulky)
  };
}

export const setCarrier = (actor, { normal, max, party, pulled, bulky }) => actor.setFlag(MODULE, FLAG, {
  normal, max: Math.max(max, normal), party: !!party, pulled: !!pulled, bulky: whole(bulky)
});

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

/** Can it pull a cart? An animal that carries, not a cart itself. */
export const canPull = actor => !!carrierOf(actor) && !carrierOf(actor).pulled;

/** What is on its sheet (lb): ARS's own total of carried and equipped items. */
const ownLoadOf = actor => Number.parseFloat(actor.carriedweight) || 0;

/** A suit of armour, or a bulky shield, carried rather than worn (barding a horse wears is equipped). */
const isBulky = item => item.type === "armor" && item.system.location?.state === "carried"
  && (item.system.protection?.type === "armor" || ["bulky", "fairly"].includes(item.system.protection?.bulk));

const bulkyCount = actor => actor.items.filter(isBulky).reduce((sum, item) => sum + Math.max(1, Number(item.system.quantity) || 1), 0);

/** "full" within its normal load, "half" up to its maximum, "over" beyond that. */
export function bandOf(load, { normal, max }) {
  if (load <= normal) return "full";
  return load <= max ? "half" : "over";
}

const SPEED = { full: 1, half: 0.5, over: 0 };

/** A rider and what they bring to the load: themselves and everything they carry. */
function riderEntry(rider) {
  const { weight, assumed } = bodyWeightOf(rider);
  return { id: rider.id, name: rider.name, weight: Math.round(weight + ownLoadOf(rider)), assumed };
}

/**
 * A carrier, flattened for the strip and the panels.
 * @returns {object|null}
 */
export function describeCarrier(actor) {
  const carrier = carrierOf(actor);
  if (!carrier) return null;
  const riders = ridersOf(actor).filter(rider => rider.id !== actor.id).map(riderEntry);
  const load = ownLoadOf(actor) + riders.reduce((sum, rider) => sum + rider.weight, 0);
  const band = bandOf(load, carrier);
  // A cart goes at its slowest animal's pace; nothing hitched, it doesn't go. An animal goes at its own
  // base pace: ARS's Strength-based encumbrance is for people, and its load is judged here instead
  const pullers = carrier.pulled ? pullersOf(actor).filter(canPull).map(describeCarrier) : [];
  const baseFeet = carrier.pulled
    ? (pullers.length ? Math.min(...pullers.map(puller => puller.moveFeet)) : 0)
    : baseFeetOf(actor);
  const bulky = bulkyCount(actor);
  const moveFeet = Math.floor(baseFeet * SPEED[band]);
  return {
    id: actor.id,
    name: actor.name,
    shortName: actor.name.split(/\s+/)[0],
    img: actor.img,
    party: carrier.party,
    pulled: carrier.pulled,
    normal: carrier.normal,
    max: carrier.max,
    load: Math.round(load),
    band,
    riders,
    pullers: pullers.map(({ id, name }) => ({ id, name })),
    unhitched: carrier.pulled && !pullers.length,
    bulky,
    bulkyMax: carrier.bulky,
    tooBulky: carrier.bulky > 0 && bulky > carrier.bulky,
    baseFeet,
    moveFeet,
    moveInches: Math.round(moveFeet / 10)
  };
}

/** The animals carrying for these members, and the party's own carriers: every carrier actor that travels with the party. */
export function carrierActorsWith(members) {
  const animals = members.flatMap(member => member.pets.map(pet => game.actors.get(pet.id)));
  const actors = [...animals, ...partyCarriers()].filter(actor => actor && !isAway(actor.id) && carrierOf(actor));
  const seen = new Set();
  return actors.filter(actor => !seen.has(actor.id) && seen.add(actor.id));
}

/** The same carriers, described for display. */
export const carriersWith = members => carrierActorsWith(members).map(describeCarrier);
