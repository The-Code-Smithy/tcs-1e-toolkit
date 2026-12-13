/*
 * The campaign day count: day 1 is the first day of the campaign, picked by the GM from the world
 * calendar. Past the first year it reads as years and days ("1 year, 1 day").
 */
import { dayOf } from "./clock.mjs";
import { getSetting, setSetting, t } from "./config.mjs";

/** World time of the campaign's first day, or null if the GM hasn't picked one. */
export const campaignStart = () => getSetting("campaignStart") ?? null;

export const setCampaignStart = worldTime => setSetting("campaignStart", worldTime ?? null);

const daysPerYear = () => game.time.calendar?.days?.daysPerYear || 365;

/** Which day of the campaign a world time falls on (1 = the first day), or null with no start. */
export function campaignDay(worldTime = game.time.worldTime) {
  const start = campaignStart();
  return start === null ? null : dayOf(worldTime) - dayOf(start) + 1;
}

const count = (n, one, many) => t(n === 1 ? one : many, { n });

/** "Day 200", or "1 year, 1 day" from the day after the first year ends. */
export function campaignLabel(day) {
  if (day < 1) return t("Campaign.NotYet", { n: 1 - day });
  const perYear = daysPerYear();
  if (day <= perYear) return t("Campaign.Day", { n: day });
  const years = Math.floor((day - 1) / perYear);
  return `${count(years, "Campaign.OneYear", "Campaign.Years")}, ${count(day - years * perYear, "Campaign.OneDay", "Campaign.Days")}`;
}

/** What the dashboard shows. */
export function campaignView() {
  const day = campaignDay();
  return day === null ? { set: false } : { set: true, day, label: campaignLabel(day) };
}
