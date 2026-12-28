/*
 * Hunting. Each hunter rolls d100 against the GM's chance for the climate, terrain and season; each
 * success is a kill. The size of each kill is rolled from the GM's chances for small, medium and
 * large game, and its meals from that size's dice. All the meat is shared out between the hunters,
 * so no one carries it all; it keeps like standard rations (it's cooked when they get back).
 * Encounters while hunting are the GM's to decide.
 */
import { roll } from "../../chat.mjs";
import { t } from "../../config.mjs";
import { DATA } from "../../data.mjs";
import { addFoundFood } from "../provisions/found-food.mjs";
import { huntRules } from "./chances.mjs";
import { percentRoll } from "./search.mjs";

/** Meat on the sheet: its own stack, keeping like standard rations. */
const MEAT = weight => ({ found: "hunted", name: DATA.config.foraging.meatName, img: DATA.config.foraging.meatImg, keeps: "standard", weight });

/** The size of a kill: the GM's chances are weighed against each other, so they needn't add up to 100. */
async function rollSize(sizes) {
  const total = sizes.reduce((sum, entry) => sum + entry.chance, 0);
  const die = await roll(`1d${total}`);
  let upTo = 0;
  return { die, size: sizes.find(entry => (upTo += entry.chance) >= die.total) };
}

/** A kill: its size and meals, as dice and a card line. */
async function rollKill(sizes) {
  const { die, size } = await rollSize(sizes);
  const label = t(`Forage.Size.${size.size}`);
  try {
    const meals = await roll(size.meals);
    const n = Math.max(0, meals.total);
    return { rolls: [die, meals], meals: n, line: t("Forage.Kill", { size: label, dice: size.meals, n }) };
  } catch (error) {
    return { rolls: [die], meals: 0, line: t("Forage.BadDice", { size: label, dice: size.meals }) };
  }
}

/** Share meals out as evenly as they go: the first hunters take any left over. */
const shares = (meals, count) => Array.from({ length: count }, (_, i) => Math.floor(meals / count) + (i < meals % count ? 1 : 0));

/** Everyone sent to hunt tries once. */
export async function hunt(entries, chances) {
  const { sizes, meatWeight } = huntRules();
  if (!sizes.length) return { lines: [t("Forage.SizesNotSet")], rolls: [], found: new Set(), unset: true };
  const lines = [];
  const rolls = [];
  const found = new Set();
  let meals = 0;
  for (const { member } of entries) {
    const find = await percentRoll(chances.find, "Forage.Rolled");
    rolls.push(find.die);
    if (!find.passed) {
      lines.push(`<strong>${member.shortName}</strong>: ${find.line} ${t("Forage.NoKill")}`);
      continue;
    }
    const kill = await rollKill(sizes);
    rolls.push(...kill.rolls);
    found.add(member.id);
    meals += kill.meals;
    lines.push(`<strong>${member.shortName}</strong>: ${find.line} ${kill.line}`);
  }
  if (!meals) return { lines, rolls, found };
  const split = shares(meals, entries.length);
  const given = [];
  for (const [i, { member, actor }] of entries.entries()) {
    if (!split[i]) continue;
    await addFoundFood(actor, MEAT(meatWeight), split[i]);
    given.push(t("Forage.MeatShare", { name: member.shortName, n: split[i] }));
  }
  lines.push(`<strong>${t("Forage.MeatTotal", { n: meals })}</strong> ${given.join(", ")}`);
  return { lines, rolls, found };
}
