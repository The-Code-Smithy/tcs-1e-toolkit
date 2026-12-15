/*
 * Gems and jewellery are worth what the GM knows, not what the players see. Each stone is appraised
 * once, quietly, the first time the toolkit sees it on an actor, and the result is kept on the item
 * as a GM-only note, so it travels with the stone when a PC loots it. The players learn the value
 * only when they sell one.
 *   - A gem: its base value (from its GM note, "Base Avg Value: 50gp") changed by the OSRIC roll.
 *   - Jewellery: the dice in its GM note ("worth 3d6x100 gp").
 *   - Either, with a price the GM typed in and no note: that price is the base.
 * Magic items are left alone: they earn experience their own way.
 */
import { MODULE, t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { rates } from "./coins.mjs";
import { valueText, varyGem } from "./gem-value.mjs";

const FLAG = "appraisal";
const KINDS = ["gem", "jewelry"];

/** Is this a gem or a piece of jewellery worth treasure XP? */
export const isStone = item => KINDS.includes(item.system?.attributes?.type) && !item.system.attributes.magic;

const quantity = item => Math.max(1, Math.floor(Number(item.system.quantity) || 1));

/** The price typed on the item, in gp (0 when none). */
function price(item) {
  const cost = item.system.cost ?? {};
  const rate = rates();
  return ((Number(cost.value) || 0) * (rate[cost.currency] ?? rate.gp)) / rate.gp;
}

/** Appraise one stone: { gp, working }, or null when nothing says what it's worth. */
async function appraiseOne(item) {
  const note = item.system.dmonlytext ?? "";
  const base = note.match(/Base Avg Value:\s*([\d,]+)\s*gp/i);
  if (base) return varyGem(Number(base[1].replaceAll(",", "")));
  const dice = note.match(/\[\[\s*(?:\/r(?:oll)?\s+)?([^\]]+?)\s*\]\]/);
  if (dice && Roll.validate(dice[1])) {
    const roll = await new Roll(dice[1]).evaluate();
    return { gp: roll.total, working: [`${roll.formula} = ${valueText(roll.total)}`] };
  }
  const typed = price(item);
  if (!typed) return null;
  return item.system.attributes.type === "gem" ? varyGem(typed) : { gp: typed, working: [] };
}

/** What the stones in this item are worth: { gp, stones: [{ gp, working }] }, or null if not appraised. */
export const appraisalOf = item => item.getFlag(MODULE, FLAG) ?? null;

/** Appraisals under way, by item. */
const rolling = new Map();

/**
 * Appraise any stones in this item that haven't been yet (one roll per stone in the stack), and
 * keep the result on the item (a GM writes it). Returns the appraisal.
 */
export function appraise(item) {
  // Two callers at once share one roll
  if (!rolling.has(item.uuid)) rolling.set(item.uuid, rollAppraisal(item).finally(() => rolling.delete(item.uuid)));
  return rolling.get(item.uuid);
}

async function rollAppraisal(item) {
  if (!isStone(item)) return null;
  const known = appraisalOf(item);
  const stones = [...(known?.stones ?? [])].slice(0, quantity(item));
  if (known && known.stones.length === quantity(item)) return known;
  while (stones.length < quantity(item)) {
    const stone = await appraiseOne(item);
    if (!stone) return known;
    stones.push(stone);
  }
  const appraisal = { gp: stones.reduce((sum, s) => sum + s.gp, 0), stones };
  if (game.user.isGM) await item.setFlag(MODULE, FLAG, appraisal);
  return appraisal;
}

/** Forget the appraisal and roll again. */
export async function reappraise(item) {
  await item.unsetFlag(MODULE, FLAG);
  return appraise(item);
}

/** The GM's own value for the whole stack, shared evenly between its stones. */
export function setValue(item, gp) {
  const each = { gp: gp / quantity(item), working: [t("Gems.SetByGm")] };
  return item.setFlag(MODULE, FLAG, { gp, stones: Array.from({ length: quantity(item) }, () => ({ ...each })) });
}

/** An appraised stack as the ledger keeps it. */
export const stoneEntry = (item, appraisal) => ({
  name: item.name, quantity: quantity(item), gp: appraisal.gp, working: appraisal.stones.flatMap(s => s.working)
});

/** Appraise every stone an actor carries: [{ name, gp, working }] for those with a value. */
export async function stonesOf(actor) {
  const found = [];
  for (const item of actor?.items ?? []) {
    const appraisal = await appraise(item);
    if (appraisal) found.push(stoneEntry(item, appraisal));
  }
  return found;
}

/** createItem / updateItem: a stone that lands on an actor, or a stack that grows, is appraised. */
export function onStoneChange(item) {
  if (item.parent && isActiveGM() && isStone(item)) appraise(item);
}
