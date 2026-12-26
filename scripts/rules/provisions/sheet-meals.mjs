/*
 * Eating from the character sheet: under ARS's Daily food & water, a player eats a meal or a whole
 * day's food for their own character, the same way the GM's buttons feed the party. A player can't
 * change the party cart's inventory, and tainted food rolls for sickness in secret, so the eating is
 * done by the GM's game: the player's game asks it over the module's socket. The player and the GMs
 * get a card saying what was eaten and from where.
 */
import { postCard } from "../../chat.mjs";
import { MODULE, t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { describe, party } from "../../party.mjs";
import { eat } from "./meals.mjs";
import { provisions } from "./rations.mjs";

const CHANNEL = `module.${MODULE}`;
const EAT = "eat";
const HEARD = "eatHeard";
// The GM's game says it heard within this time, or the player is told nothing happened
const ANSWER_MS = 5000;
const waiting = new Map();
const BUTTONS = "tcs1e-sheet-meals";

/** The users who see the card: the character's owners and the GMs. */
const ownersOf = actor => game.users.filter(user => user.isGM || actor.testUserPermission(user, "OWNER")).map(user => user.id);

/** The card telling the player what their character ate and drank. */
function mealCard(actor, meals, { eaten, from, drunk }) {
  const lines = [];
  const sources = [...from].map(([name, n]) => t("Rations.CardFrom", { n, name })).join(", ");
  lines.push(eaten ? t("Rations.CardAte", { n: eaten, from: sources }) : t("Rations.CardNoFood"));
  if (eaten && eaten < meals) lines.push(t("Rations.CardShort", { n: eaten, meals }));
  if (drunk < meals) lines.push(t("Rations.CardThirsty", { n: meals - drunk }));
  return postCard({
    title: t(meals === 1 ? "Rations.LogMealOne" : "Rations.LogDayOne", { name: actor.name, n: meals }),
    body: lines.map(line => `<p>${line}</p>`).join(""),
    icon: "fa-solid fa-utensils",
    whisper: ownersOf(actor)
  });
}

/** On the GM's game: the character eats, from the party's stores too if they are with the party. */
async function eatFor(actor, meals) {
  const member = party().find(entry => entry.id === actor.id);
  const [result] = await eat([member ?? describe(actor)], meals, { alone: true, shared: !!member });
  if (result) await mealCard(actor, meals, result);
}

/** A click on the sheet: the GM eats for the character at once; a player asks the GM's game. */
async function eatFromSheet(actor, meals) {
  if (game.user.isGM) return eatFor(actor, meals);
  if (!game.users.activeGM) return ui.notifications.warn(t("Rations.NoGM"));
  const requestId = foundry.utils.randomID();
  waiting.set(requestId, setTimeout(() => {
    waiting.delete(requestId);
    ui.notifications.warn(t("Rations.NoAnswer"), { permanent: true });
  }, ANSWER_MS));
  game.socket.emit(CHANNEL, { action: EAT, actorId: actor.id, meals, userId: game.user.id, requestId });
}

/**
 * The module's socket. On the active GM's game: say it was heard, and eat for a player who owns the
 * character. On the player's game: the GM's game heard.
 */
function onSocket(data) {
  if (data?.action === HEARD && waiting.has(data.requestId)) {
    clearTimeout(waiting.get(data.requestId));
    return waiting.delete(data.requestId);
  }
  if (data?.action !== EAT || !isActiveGM()) return;
  game.socket.emit(CHANNEL, { action: HEARD, requestId: data.requestId });
  const actor = game.actors.get(data.actorId);
  const user = game.users.get(data.userId);
  if (actor?.type !== "character" || !user || !actor.testUserPermission(user, "OWNER")) return;
  return eatFor(actor, data.meals === 1 ? 1 : provisions().mealsPerDay);
}

export const listenForMeals = () => game.socket.on(CHANNEL, onSocket);

/** A sheet button that eats some meals, and stays off until it is done. */
function mealButton(actor, meals, label, tip) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.tooltip = tip;
  button.innerHTML = `<i class="fa-solid fa-utensils"></i> `;
  button.append(label);
  button.addEventListener("click", async event => {
    event.preventDefault();
    button.disabled = true;
    try {
      await eatFromSheet(actor, meals);
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

/** renderActorSheetV2: the two eating buttons under the Daily food & water tiles, for whoever owns the character. */
export function showMealButtons(app, element) {
  const actor = app.document;
  if (!(actor instanceof Actor) || actor.type !== "character" || !actor.isOwner) return;
  const perDay = provisions().mealsPerDay;
  for (const grid of element.querySelectorAll(".provisions-grid")) {
    grid.parentElement.querySelector(`.${BUTTONS}`)?.remove();
    const row = document.createElement("div");
    row.className = BUTTONS;
    row.append(
      mealButton(actor, 1, t("Rations.SheetMeal"), t("Rations.SheetMealTip")),
      mealButton(actor, perDay, t("Rations.SheetDay", { n: perDay }), t("Rations.SheetDayTip", { n: perDay }))
    );
    grid.after(row);
  }
}
