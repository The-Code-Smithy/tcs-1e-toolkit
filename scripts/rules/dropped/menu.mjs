/* The GM's "Gather dropped items" button in the token controls: where should this scene's dropped piles go? */
import { t } from "../../config.mjs";
import { log } from "../../state.mjs";
import { party } from "../../party.mjs";
import { carrierActorsWith } from "../carriers/carrier.mjs";
import { droppedPiles, gatherIntoOne, gatherOnto, itemCount } from "./gather.mjs";

const PILE = "pile";

const option = (actor, selected) => `<option value="${actor.id}"${actor.id === selected ? " selected" : ""}>${foundry.utils.escapeHTML(actor.name)}</option>`;
const group = (label, actors, selected) => actors.length
  ? `<optgroup label="${t(label)}">${actors.map(actor => option(actor, selected)).join("")}</optgroup>` : "";

/** Ask where the piles go: into one pile, or onto a party member, their animal or a party carrier. */
async function chooseWhere(tokens) {
  const members = party().map(member => game.actors.get(member.id)).filter(Boolean);
  const carriers = carrierActorsWith(party());
  const choices = [...members, ...carriers];
  // The GM's selected token, if it is one of them, is the likely receiver
  const controlled = canvas.tokens?.controlled?.[0]?.actor?.id;
  const selected = choices.some(actor => actor.id === controlled) ? controlled : PILE;
  const onePile = tokens.length > 1
    ? `<option value="${PILE}"${selected === PILE ? " selected" : ""}>${t("Gather.OnePile")}</option>` : "";
  if (!onePile && !choices.length) {
    ui.notifications.warn(t("Gather.NoOne"));
    return null;
  }
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { title: t("Gather.Title"), icon: "fa-solid fa-hand-holding" },
    content: `<p>${t("Gather.Found", { piles: tokens.length, items: itemCount(tokens) })}</p>
      <div class="form-group"><label>${t("Gather.Where")}</label><select name="where">${onePile}
        ${group("Gather.Party", members, selected)}${group("Carrier.LootGroup", carriers, selected)}</select></div>
      <p class="hint">${t("Gather.Hint")}</p>`,
    ok: { label: t("Gather.Gather"), callback: (event, button) => button.form.elements.where.value },
    rejectClose: false
  });
  if (!value) return null;
  return value === PILE ? PILE : game.actors.get(value) ?? null;
}

/** Gather the dropped piles on the scene being viewed; anything that goes wrong is said, not just logged. */
export async function gatherDropped() {
  try {
    await gatherHere();
  } catch (error) {
    console.error(error);
    ui.notifications.error(t("Gather.Failed", { error: error.message }));
  }
}

async function gatherHere() {
  const scene = canvas.scene;
  const tokens = droppedPiles(scene);
  if (!tokens.length) return ui.notifications.info(t("Gather.None"));
  const where = await chooseWhere(tokens);
  if (!where) return;
  const piles = tokens.length;
  if (where === PILE) {
    const { count } = await gatherIntoOne(tokens, t("Gather.PileName"));
    return ui.notifications.info(t("Gather.DonePile", { items: count, piles: piles - 1 }));
  }
  const count = await gatherOnto(tokens, where);
  if (!count) return ui.notifications.warn(t("Gather.Nothing", { to: where.name }));
  const text = t("Gather.Done", { items: count, piles, to: where.name, scene: scene.name });
  ui.notifications.info(text);
  await log(text);
}
