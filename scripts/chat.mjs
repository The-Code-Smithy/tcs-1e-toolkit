/* Rolling dice and posting result cards. */
import { getSetting } from "./config.mjs";

export async function roll(formula, data) {
  return new Roll(formula, data).evaluate();
}

const gmIds = () => game.users.filter(user => user.isGM).map(user => user.id);

/**
 * Post a result card.
 * @param {object} card
 * @param {string} card.title
 * @param {string} card.body          HTML
 * @param {Roll[]} [card.rolls]       Shown as dice (Dice So Nice etc.)
 * @param {boolean} [card.secret]     GM only; defaults to the secretRolls setting
 * @param {string} [card.icon]        Font Awesome class
 * @param {object} [card.flags]       Message flags
 */
export async function postCard({ title, body, rolls = [], secret = getSetting("secretRolls"), icon = "fa-solid fa-dice-d20", flags }) {
  const content = `<div class="tcs1e-card">
    <header><i class="${icon}"></i> ${title}</header>
    <div class="tcs1e-card-body">${body}</div>
  </div>`;
  return ChatMessage.create({
    content,
    rolls,
    speaker: { alias: "1e Toolkit" },
    whisper: secret ? gmIds() : [],
    blind: secret && rolls.length > 0,
    flags
  });
}

/** The tables and dice behind a card, as list items: "Name: 2d6 → 7". */
export const diceList = trace => trace.map(r => `<li>${r.name}: ${r.formula} → ${r.total}</li>`).join("");

/** Post text to everyone, e.g. a room description for the players. */
export const announce = (title, body, icon = "fa-solid fa-scroll") => postCard({ title, body, icon, secret: false });
