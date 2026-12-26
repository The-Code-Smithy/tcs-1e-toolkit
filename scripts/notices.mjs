/*
 * Notices: things the GM has to act on. Each one is a GM-only chat card and an entry in the "Needs
 * your attention" box on the Command Palette, with the same choice buttons in both places. A click in
 * either place settles it: the rule that raised it does what was chosen, the entry leaves the box,
 * and the card shows what was chosen. The log keeps a record.
 *
 * Rules register what each kind of notice does with a choice: registerNotice(kind, act).
 */
import { postCard } from "./chat.mjs";
import { MODULE, t } from "./config.mjs";
import { addLog, getState, updateState } from "./state.mjs";

const handlers = new Map();
const CHOICE = "data-tcs1e-notice";

/**
 * What a kind of notice does when the GM chooses.
 * @param {string} kind
 * @param {(data: object, choice: string) => Promise<void>|void} act
 */
export const registerNotice = (kind, act) => handlers.set(kind, act);

const choiceButtons = (id, choices) => choices.map(choice =>
  `<button type="button" ${CHOICE}="${id}" data-choice="${choice.value}"><i class="fa-solid ${choice.icon}"></i> ${choice.label}</button>`).join("");

/**
 * Raise a notice for the GM.
 * @param {object} notice
 * @param {string} notice.kind      Registered with registerNotice
 * @param {string} notice.title     Card title
 * @param {string} notice.text      What happened and what to do, one line
 * @param {string[]} [notice.lines] More lines on the card only
 * @param {{value: string, label: string, icon: string}[]} notice.choices
 * @param {object} [notice.data]    Handed back to the kind's handler
 */
export async function raiseNotice({ kind, title, text, lines = [], choices, data = {} }) {
  const id = foundry.utils.randomID();
  const body = [text, ...lines].map(line => `<p>${line}</p>`).join("")
    + `<div class="tcs1e-notice-choices">${choiceButtons(id, choices)}</div>`;
  const message = await postCard({ title, body, secret: true, icon: "fa-solid fa-bell", flags: { [MODULE]: { notice: id } } });
  await updateState(state => {
    state.notices.push({ id, kind, text, choices, data, messageId: message?.id ?? null, worldTime: game.time.worldTime });
    addLog(state, text, { kind: "warn" });
  });
}

/** The GM chose: run the rule's handler once, then take the notice away and mark its card. */
export async function settleNotice(id, value) {
  const notice = getState().notices.find(entry => entry.id === id);
  if (!notice) return ui.notifications.info(t("Notices.Settled"));
  const choice = notice.choices.find(entry => entry.value === value);
  await updateState(state => {
    state.notices = state.notices.filter(entry => entry.id !== id);
    if (choice) addLog(state, t("Notices.Chosen", { text: notice.text, choice: choice.label }));
  });
  await game.messages.get(notice.messageId)?.setFlag(MODULE, "noticeChoice", choice?.label ?? t("Notices.Dismissed"));
  if (choice) await handlers.get(notice.kind)?.(notice.data, value);
}

/** The box's entries, newest last. */
export const noticesView = () => getState().notices;

/** renderChatMessageHTML: a notice card's buttons settle it; once settled, the card says what was chosen. */
export function bindNoticeCard(message, html) {
  const buttons = html.querySelectorAll(`[${CHOICE}]`);
  if (!buttons.length) return;
  const chosen = message.getFlag(MODULE, "noticeChoice");
  if (chosen || !game.user.isGM) {
    buttons[0].parentElement.replaceWith(Object.assign(document.createElement("p"), {
      className: "tcs1e-hint", textContent: chosen ? t("Notices.ChosenCard", { choice: chosen }) : ""
    }));
    return;
  }
  for (const button of buttons) {
    button.addEventListener("click", event => {
      event.preventDefault();
      buttons.forEach(other => { other.disabled = true; });
      settleNotice(button.getAttribute(CHOICE), button.dataset.choice);
    });
  }
}
