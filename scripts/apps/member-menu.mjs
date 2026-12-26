/*
 * Right-click a portrait on the party strip: hire a henchman, release or dismiss one, mark someone
 * away or back (as in the ARS Party Tracker), leave the party, or ride a pack animal or cart. Right-click
 * an animal's icon on a portrait, or a party carrier's tile, to hitch it to a cart.
 */
import { isAway, trackerIds } from "../ars-party.mjs";
import { t } from "../config.mjs";
import { dismiss, release, removeFromParty } from "../membership.mjs";
import { masterOf } from "../party.mjs";
import { chooseHenchman } from "./hire-dialog.mjs";
import { CARRIER_ENTRIES } from "../rules/carriers/strip-menu.mjs";

const actorOf = target => game.actors.get(target.closest("[data-id]")?.dataset.id);

/** "carrier" for an animal's icon or a party carrier's tile, "member" for a portrait. */
const kindOf = target => (target.matches(".tcs1e-pets img, .tcs1e-cart") ? "carrier" : "member");

/** What is right-clicked: a portrait, an animal's icon on one, or a party carrier's tile. */
const TARGETS = ".tcs1e-member, .tcs1e-pets img";

/** A character serving another character. */
const isHenchman = actor => actor?.type === "character" && masterOf(actor)?.type === "character";

/** In the ARS tracker itself (henchmen are too), so ARS can mark them away. */
const inTracker = actor => !!actor && trackerIds().includes(actor.id);

/** ARS marks them and logs it; its tracker and our strip redraw when the setting changes. */
const toggleAway = actor => game.party?.toggleAway?.(actor);

const MEMBER_ENTRIES = [
  { label: "Party.MarkAway", icon: "fa-person-walking-arrow-right", visible: actor => inTracker(actor) && !isAway(actor.id), run: toggleAway },
  { label: "Party.MarkBack", icon: "fa-person-walking-arrow-loop-left", visible: actor => inTracker(actor) && isAway(actor.id), run: toggleAway },
  { label: "Party.AddHenchman", icon: "fa-user-plus", visible: actor => !isHenchman(actor), run: chooseHenchman },
  { label: "Party.Remove", icon: "fa-xmark", visible: actor => !isHenchman(actor), run: removeFromParty },
  { label: "Party.MenuRelease", icon: "fa-handshake-slash", visible: isHenchman, run: release },
  { label: "Party.MenuDismiss", icon: "fa-door-open", visible: isHenchman, run: dismiss }
].map(entry => ({ ...entry, kind: "member" }));

const ENTRIES = [...MEMBER_ENTRIES, ...CARRIER_ENTRIES];

/** Attach the menu to the strip's portraits. */
export function memberMenu(strip) {
  if (!strip) return;
  new foundry.applications.ux.ContextMenu(strip, TARGETS, ENTRIES.map(entry => ({
    label: t(entry.label),
    icon: `<i class="fa-solid ${entry.icon}"></i>`,
    visible: target => kindOf(target) === entry.kind && !!actorOf(target) && entry.visible(actorOf(target)),
    onClick: (event, target) => {
      const actor = actorOf(target);
      return actor ? entry.run(actor) : null;
    }
  })), { jQuery: false, fixed: true });
}
