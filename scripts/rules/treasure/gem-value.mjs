/*
 * How much a gem is really worth (OSRIC): start from its base value and roll a d10 for the change.
 *   1     up a step; roll again, ignoring anything over 8 (at most 7 steps up)
 *   2, 3  the value doubles or triples
 *   4-8   no change
 *   9     worth 10-40% less (1d4 x 10%)
 *   10    down a step; roll again, ignoring a 1 (at most 5 steps down)
 * The steps run 1 sp, 5 sp, 10 sp, 1, 5, 10, 50, 100, 500, 1,000, 5,000, 10,000, 25,000, 50,000,
 * 100,000, 250,000, 500,000 and 1,000,000 gp. Every roll is written down, so the GM can see why.
 */
import { t } from "../../config.mjs";
import { rates } from "./coins.mjs";

const MOST_UP = 7;
const MOST_DOWN = 5;

/** The value steps, in gold pieces. */
function ladder() {
  const rate = rates();
  const sp = n => (n * rate.sp) / rate.gp;
  return [sp(1), sp(5), sp(10), 1, 5, 10, 50, 100, 500, 1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
}

/** One step up or down from a value (a value between steps goes to the next one along). */
function step(gp, direction) {
  const steps = ladder();
  if (direction > 0) return steps.find(v => v > gp) ?? steps.at(-1);
  return steps.findLast(v => v < gp) ?? steps[0];
}

/** "1,000 gp", or "5 sp" below a gold piece. */
export function valueText(gp) {
  const rate = rates();
  if (gp >= 1) return `${Math.round(gp).toLocaleString()} gp`;
  return `${Math.round((gp * rate.gp) / rate.sp)} sp`;
}

/** A die from Foundry's random numbers. */
const rollDie = faces => Math.ceil(CONFIG.Dice.randomUniform() * faces);

/**
 * Roll a gem's change in value.
 * @param {number} base               its base value in gp
 * @param {(faces: number) => number} die  the dice (tests pass their own)
 * @returns {{ gp: number, working: string[] }}
 */
export function varyGem(base, die = rollDie) {
  const working = [t("Gems.Base", { value: valueText(base) })];
  let gp = base;
  let direction = 0;
  let steps = 0;
  for (;;) {
    let roll = die(10);
    // While stepping up, ignore anything over 8; while stepping down, ignore a 1
    while ((direction > 0 && roll > 8) || (direction < 0 && roll === 1)) roll = die(10);
    if (roll === 1 || roll === 10) {
      direction = roll === 1 ? 1 : -1;
      if (steps >= (direction > 0 ? MOST_UP : MOST_DOWN)) {
        working.push(t("Gems.NoMoreSteps", { roll }));
        break;
      }
      gp = step(gp, direction);
      steps += 1;
      working.push(t(direction > 0 ? "Gems.StepUp" : "Gems.StepDown", { roll, value: valueText(gp) }));
      continue;
    }
    if (roll === 2 || roll === 3) {
      gp *= roll;
      working.push(t(roll === 2 ? "Gems.Doubles" : "Gems.Triples", { roll, value: valueText(gp) }));
    } else if (roll === 9) {
      const percent = die(4) * 10;
      gp *= 1 - percent / 100;
      working.push(t("Gems.Less", { roll, percent, value: valueText(gp) }));
    } else {
      working.push(t("Gems.NoChange", { roll }));
    }
    break;
  }
  return { gp, working };
}
