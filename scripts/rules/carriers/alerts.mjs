/*
 * Loud warnings about a carrier's load, so nobody misses them: a badge on its icon or tile on the party
 * strip, a line in its sheet's footer that players see too, and a notice the moment something put on it
 * (or someone getting on) takes it over a limit. Going over a limit is never stopped here; the GM rules.
 */
import { t } from "../../config.mjs";
import { describeCarrier } from "./carrier.mjs";

/**
 * What is wrong with a carrier, worst first.
 * @returns {{key: string, icon: string, tone: "warn"|"bad", text: string}[]}
 */
export function alertsFor(carrier) {
  const alerts = [];
  if (carrier.unhitched) alerts.push({ key: "unhitched", icon: "fa-link-slash", tone: "bad", text: t("Carrier.Unhitched") });
  if (carrier.band === "over") alerts.push({ key: "over", icon: "fa-weight-hanging", tone: "bad", text: t("Carrier.Band.over") });
  if (carrier.band === "half") alerts.push({ key: "half", icon: "fa-weight-hanging", tone: "warn", text: t("Carrier.Band.half") });
  if (carrier.tooBulky) {
    alerts.push({ key: "bulky", icon: "fa-triangle-exclamation", tone: "warn", text: t("Carrier.TooBulky", { n: carrier.bulky, max: carrier.bulkyMax }) });
  }
  return alerts;
}

/** The load alerts last seen for each carrier on this client, to tell when a new one starts. */
const seen = new Map();

/** Tell this user when a carrier's load has just gone over a limit it wasn't over before. */
export function noticeLoad(actor) {
  const carrier = describeCarrier(actor);
  if (!carrier) return;
  // Unhitching is something the GM just did on purpose; the load is what needs a notice
  const alerts = alertsFor(carrier).filter(alert => alert.key !== "unhitched");
  const before = seen.get(actor.id) ?? new Set();
  seen.set(actor.id, new Set(alerts.map(alert => alert.key)));
  for (const alert of alerts.filter(alert => !before.has(alert.key))) {
    const text = t("Carrier.Alert", { name: carrier.name, text: alert.text, load: carrier.load, max: carrier.max });
    if (alert.tone === "bad") ui.notifications.error(text);
    else ui.notifications.warn(text);
  }
}

/** createItem, updateItem, deleteItem: the user who changed what a carrier holds hears about its load. */
export function onCarrierItem(item, ...rest) {
  const userId = rest.at(-1);
  if (userId === game.user.id && item.parent instanceof Actor) noticeLoad(item.parent);
}
