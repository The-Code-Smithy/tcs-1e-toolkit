/*
 * Where a character's meals come from. The party's shared stores are eaten first: the carts and pack
 * animals carrying for the whole party, then the character's own animals, and last the food in their
 * own pack. So the cart empties before anyone's backpack does.
 */
import { isAway } from "../../ars-party.mjs";
import { carrierOf, partyCarriers } from "../carriers/carrier.mjs";

const here = actor => actor && !isAway(actor.id) && carrierOf(actor);

/**
 * The actors a member eats from, in order.
 * @param {{id: string, pets: {id: string}[]}} member  A party member (describe())
 * @returns {Actor[]}
 */
export function foodSources(member) {
  const animals = member.pets.map(pet => game.actors.get(pet.id));
  const actors = [...partyCarriers().filter(here), ...animals.filter(here), game.actors.get(member.id)].filter(Boolean);
  return [...new Set(actors)];
}
