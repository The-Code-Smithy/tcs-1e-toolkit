/*
 * The party strip's right-click entries for riding and pulling: a member rides (or rides in) a carrier
 * with the party, or gets down; an animal is hitched to one of the party's carts, or unhitched.
 * Each entry says which kind of tile it is for: "member" (a portrait), or "carrier" (an animal's icon
 * on a portrait, or a party carrier's own tile).
 */
import { t } from "../../config.mjs";
import { party } from "../../party.mjs";
import { canPull, carrierOf, carriersWith } from "./carrier.mjs";
import { cartOf, dismount, hitch, mountOf, ride, unhitch } from "./harness.mjs";

const withParty = () => carriersWith(party()).map(carrier => game.actors.get(carrier.id)).filter(Boolean);

/** What a member can ride: any carrier with the party except an animal in harness, and not themselves. */
const mountsFor = rider => withParty().filter(actor => actor.id !== rider.id && !cartOf(actor));

/** The carts an animal can be hitched to. */
const cartsFor = animal => withParty().filter(actor => actor.id !== animal.id && carrierOf(actor).pulled);

/** Ask which one. */
async function pickOne(title, actors) {
  if (actors.length === 1) return actors[0];
  const options = actors.map(actor => `<option value="${actor.id}">${foundry.utils.escapeHTML(actor.name)}</option>`).join("");
  const id = await foundry.applications.api.DialogV2.prompt({
    window: { title, icon: "fa-solid fa-horse" },
    content: `<div class="form-group"><select name="choice">${options}</select></div>`,
    ok: { label: t("Carrier.Choose"), callback: (event, button) => button.form.elements.choice.value },
    rejectClose: false
  });
  return game.actors.get(id) ?? null;
}

async function chooseMount(rider) {
  const mount = await pickOne(t("Carrier.RideTitle", { name: rider.name }), mountsFor(rider));
  if (mount) await ride(rider, mount);
}

async function chooseCart(animal) {
  const cart = await pickOne(t("Carrier.HitchTitle", { name: animal.name }), cartsFor(animal));
  if (!cart) return;
  // An animal in harness carries no rider
  for (const rider of game.actors.filter(actor => mountOf(actor)?.id === animal.id)) await dismount(rider);
  await hitch(animal, cart);
}

export const CARRIER_ENTRIES = [
  { kind: "member", label: "Carrier.Ride", icon: "fa-horse", visible: actor => !mountOf(actor) && mountsFor(actor).length > 0, run: chooseMount },
  { kind: "member", label: "Carrier.Dismount", icon: "fa-person-walking", visible: actor => !!mountOf(actor), run: dismount },
  { kind: "carrier", label: "Carrier.Hitch", icon: "fa-link", visible: actor => canPull(actor) && !cartOf(actor) && cartsFor(actor).length > 0, run: chooseCart },
  { kind: "carrier", label: "Carrier.Unhitch", icon: "fa-link-slash", visible: actor => !!cartOf(actor), run: unhitch }
];
