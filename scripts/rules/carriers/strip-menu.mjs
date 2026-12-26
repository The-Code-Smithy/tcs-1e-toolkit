/*
 * The party strip's right-click entries for riding and pulling: a member rides (or rides in) a carrier
 * with the party, or gets down; an animal is hitched to one of the party's carts, or unhitched, and
 * any animal's carrying capacity can be set from here. Entries show even when there is nothing to
 * choose yet, and say why, so the menu is never empty.
 * Each entry says which kind of tile it is for: "member" (a portrait), or "carrier" (an animal's icon
 * on a portrait, or a party carrier's own tile).
 */
import { t } from "../../config.mjs";
import { party } from "../../party.mjs";
import { canPull, carrierActorsWith, carrierOf } from "./carrier.mjs";
import { cartOf, dismount, hitch, mountOf, ride, unhitch } from "./harness.mjs";
import { editCarrier } from "./menu.mjs";
import { noticeLoad } from "./alerts.mjs";

const withParty = () => carrierActorsWith(party());

/** What a member can ride: any carrier with the party except an animal in harness, and not themselves. */
const mountsFor = rider => withParty().filter(actor => actor.id !== rider.id && !cartOf(actor));

/** The carts an animal can be hitched to. */
const cartsFor = animal => withParty().filter(actor => actor.id !== animal.id && carrierOf(actor).pulled);

/** Ask which one; with none to choose from, say why. */
async function pickOne(title, actors, none) {
  if (!actors.length) {
    ui.notifications.warn(t(none));
    return null;
  }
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
  const mount = await pickOne(t("Carrier.RideTitle", { name: rider.name }), mountsFor(rider), "Carrier.NoMount");
  if (!mount) return;
  await ride(rider, mount);
  noticeLoad(mount);
}

async function chooseCart(animal) {
  const cart = await pickOne(t("Carrier.HitchTitle", { name: animal.name }), cartsFor(animal), "Carrier.NoCart");
  if (!cart) return;
  // An animal in harness carries no rider
  for (const rider of game.actors.filter(actor => mountOf(actor)?.id === animal.id)) await dismount(rider);
  await hitch(animal, cart);
}

export const CARRIER_ENTRIES = [
  { kind: "member", label: "Carrier.Ride", icon: "fa-horse", visible: actor => !mountOf(actor), run: chooseMount },
  { kind: "member", label: "Carrier.Dismount", icon: "fa-person-walking", visible: actor => !!mountOf(actor), run: dismount },
  { kind: "carrier", label: "Carrier.Hitch", icon: "fa-link", visible: actor => canPull(actor) && !cartOf(actor), run: chooseCart },
  { kind: "carrier", label: "Carrier.Unhitch", icon: "fa-link-slash", visible: actor => !!cartOf(actor), run: unhitch },
  { kind: "carrier", label: "Carrier.Menu", icon: "fa-weight-hanging", visible: actor => actor.type === "npc", run: actor => editCarrier(actor) }
];
