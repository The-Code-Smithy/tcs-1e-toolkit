/*
 * Drinking: one full waterskin a meal, from the character's own sheet, good water first. Before a
 * drink of tainted water they get a secret Wisdom check, like bad food: if they notice, that drink
 * waits for the player to decide (the GM gets a notice) and they drink no more tainted water this
 * time. Tainted water drunk unnoticed means a sickness check.
 */
import { countOf } from "../../items.mjs";
import { abilityCheck } from "../ability-check.mjs";
import { askSicknessCheck } from "../sickness/catching.mjs";
import { noticedWater } from "../sickness/noticing-water.mjs";
import { fullSkins, moveSkins } from "./water.mjs";

/**
 * @param {Actor} actor
 * @param {number} drinks
 * @param {boolean} consume  Use up the skins ("Use up inventory")
 * @returns {Promise<{drunk: number, waiting: number}>}  waiting is 1 when a drink they noticed was off waits for the player
 */
export async function drinkWater(actor, drinks, consume) {
  const good = Math.min(drinks, countOf(fullSkins(actor, false)));
  const wanted = drinks - good;
  const held = countOf(fullSkins(actor, true));
  let tainted = 0;
  let waiting = 0;
  if (wanted && held) {
    if ((await abilityCheck(actor, "wis")).passed) waiting = 1;
    else tainted = Math.min(wanted, held);
  }
  if (consume) {
    if (good) await moveSkins(actor, "full", "empty", good);
    if (tainted) await moveSkins(actor, "full", "empty", tainted, { tainted: true });
  }
  if (tainted) await askSicknessCheck(actor, "tainted", { water: true });
  if (waiting) await noticedWater(actor);
  return { drunk: good + tainted, waiting };
}
