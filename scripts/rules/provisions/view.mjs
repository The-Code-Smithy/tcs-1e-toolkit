/* The party's food and water, summed up for the dashboard. */
import { batchesOf, mealsIn, provisions, rationsOf } from "./rations.mjs";
import { pintsPerMeal, waterOf, waterskinsOf } from "./water.mjs";

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const names = rows => rows.map(r => r.shortName);

/** One member's food and water. */
function memberProvisions(member) {
  const actor = game.actors.get(member.id);
  const batches = rationsOf(actor).flatMap(item => batchesOf(item));
  const skins = waterskinsOf(actor).map(waterOf);
  return {
    ...member,
    meals: mealsIn(batches, "fresh") + mealsIn(batches, "tainted"),
    tainted: mealsIn(batches, "tainted"),
    spoiled: mealsIn(batches, "spoiled"),
    pints: sum(skins, "pints"),
    cap: sum(skins, "cap"),
    needPerDay: pintsPerMeal(member) * provisions().mealsPerDay
  };
}

/** Dashboard view of the party's food and water. */
export function rationView(members) {
  const perDay = provisions().mealsPerDay;
  const rows = members.map(memberProvisions);
  const meals = sum(rows, "meals");
  const pints = sum(rows, "pints");
  const need = sum(rows, "needPerDay");
  const counted = key => rows.filter(r => r[key]).map(r => `${r.shortName} ${r[key]}`).join(", ");
  return {
    members: rows,
    meals,
    perDay,
    // Days the whole party can eat and drink if everything is shared out
    days: rows.length ? Math.floor(meals / (rows.length * perDay)) : 0,
    pints,
    cap: sum(rows, "cap"),
    waterDays: need ? Math.floor(pints / need) : 0,
    hungry: names(rows.filter(r => !r.meals)),
    dry: names(rows.filter(r => r.cap && !r.pints)),
    noSkins: names(rows.filter(r => !r.cap)),
    tainted: counted("tainted"),
    spoiled: counted("spoiled"),
    anySpoiled: rows.some(r => r.spoiled)
  };
}
