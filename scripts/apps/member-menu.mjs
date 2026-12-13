/* Right-click a portrait on the party strip: hire a henchman, release or dismiss one, or leave the party. */
import { t } from "../config.mjs";
import { dismiss, release, removeFromParty } from "../membership.mjs";
import { masterOf } from "../party.mjs";
import { chooseHenchman } from "./hire-dialog.mjs";

const actorOf = target => game.actors.get(target.closest("[data-id]")?.dataset.id);

/** A character serving another character. */
const isHenchman = actor => actor?.type === "character" && masterOf(actor)?.type === "character";

const ENTRIES = [
  { label: "Party.AddHenchman", icon: "fa-user-plus", visible: actor => !isHenchman(actor), run: chooseHenchman },
  { label: "Party.Remove", icon: "fa-xmark", visible: actor => !isHenchman(actor), run: removeFromParty },
  { label: "Party.MenuRelease", icon: "fa-handshake-slash", visible: isHenchman, run: release },
  { label: "Party.MenuDismiss", icon: "fa-door-open", visible: isHenchman, run: dismiss }
];

/** Attach the menu to the strip's portraits. */
export function memberMenu(strip) {
  if (!strip) return;
  new foundry.applications.ux.ContextMenu(strip, ".tcs1e-member", ENTRIES.map(entry => ({
    label: t(entry.label),
    icon: `<i class="fa-solid ${entry.icon}"></i>`,
    visible: target => entry.visible(actorOf(target)),
    onClick: (event, target) => {
      const actor = actorOf(target);
      return actor ? entry.run(actor) : null;
    }
  })), { jQuery: false, fixed: true });
}
