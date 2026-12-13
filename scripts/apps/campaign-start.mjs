/* Pick the campaign's first day from the world calendar. */
import { calendarDate, dateTime, shortDate } from "../clock.mjs";
import { campaignStart, setCampaignStart } from "../campaign-day.mjs";
import { t } from "../config.mjs";

const { DialogV2 } = foundry.applications.api;

export async function chooseCampaignStart() {
  const months = game.time.calendar?.months?.values ?? [];
  const start = campaignStart();
  const date = calendarDate(start ?? game.time.worldTime);
  const monthOptions = months.map((m, i) => `<option value="${i}" ${i === date.month ? "selected" : ""}>${foundry.utils.escapeHTML(game.i18n.localize(m.name))}</option>`).join("");
  const field = (label, input) => `<div class="form-group"><label>${t(label)}</label>${input}</div>`;
  const read = button => new foundry.applications.ux.FormDataExtended(button.form).object;

  const choice = await DialogV2.wait({
    window: { title: t("Campaign.StartTitle"), icon: "fa-solid fa-calendar-day" },
    content: `${field("Campaign.StartDay", `<input type="number" name="dayOfMonth" min="1" value="${date.dayOfMonth}">`)}
      ${months.length ? field("Campaign.StartMonth", `<select name="month">${monthOptions}</select>`) : ""}
      ${field("Campaign.StartYear", `<input type="number" name="year" value="${date.year}">`)}
      <p class="hint">${t("Campaign.StartHint", { today: shortDate(game.time.worldTime) })}</p>`,
    buttons: [
      { action: "set", label: t("Campaign.SetStart"), icon: "fa-solid fa-check", default: true, callback: (event, button) => ({ set: read(button) }) },
      { action: "today", label: t("Campaign.Today"), icon: "fa-solid fa-sun", callback: () => ({ today: true }) },
      ...(start === null ? [] : [{ action: "clear", label: t("Campaign.Clear"), icon: "fa-solid fa-eraser", callback: () => ({ clear: true }) }])
    ],
    rejectClose: false
  });
  if (!choice) return;
  if (choice.clear) return setCampaignStart(null);
  if (choice.today) return setCampaignStart(game.time.worldTime);
  return setCampaignStart(dateTime({ ...choice.set, month: Number(choice.set.month ?? 0) }));
}
