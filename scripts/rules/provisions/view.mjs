/* The party's food and water, summed up for the dashboard. */
import { carrierActorsWith } from "../carriers/carrier.mjs";
import { mealsOf } from "./packs.mjs";
import { batchesOf, mealsIn, provisions, rationsOf } from "./rations.mjs";
import { skinCount } from "./water.mjs";

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const names = rows => rows.map(r => r.shortName);

/** One member's food and water. */
function memberProvisions(member) {
  const actor = game.actors.get(member.id);
  const batches = rationsOf(actor).flatMap(item => batchesOf(item));
  const skins = skinCount(actor);
  return {
    ...member,
    meals: mealsIn(batches, "fresh") + mealsIn(batches, "tainted"),
    tainted: mealsIn(batches, "tainted"),
    spoiled: mealsIn(batches, "spoiled"),
    full: skins.full,
    skins: skins.full + skins.empty
  };
}

/** Food going bad on the carts and animals travelling with the party; their meals aren't the party's to eat yet. */
function carrierFood(members) {
  return carrierActorsWith(members).map(actor => {
    const batches = mealsOf(actor).flatMap(item => batchesOf(item));
    return { shortName: actor.name, tainted: mealsIn(batches, "tainted"), spoiled: mealsIn(batches, "spoiled") };
  });
}

/** Dashboard view of the party's food and water. */
export function rationView(members) {
  const perDay = provisions().mealsPerDay;
  const rows = members.map(memberProvisions);
  const meals = sum(rows, "meals");
  const full = sum(rows, "full");
  const going = [...rows, ...carrierFood(members)];
  const counted = key => going.filter(r => r[key]).map(r => `${r.shortName} ${r[key]}`).join(", ");
  return {
    members: rows,
    meals,
    perDay,
    // Days the whole party can eat and drink if everything is shared out
    days: rows.length ? Math.floor(meals / (rows.length * perDay)) : 0,
    full,
    skins: sum(rows, "skins"),
    // One full skin per meal
    waterDays: rows.length ? Math.floor(full / (rows.length * perDay)) : 0,
    hungry: names(rows.filter(r => !r.meals)),
    dry: names(rows.filter(r => r.skins && !r.full)),
    noSkins: names(rows.filter(r => !r.skins)),
    tainted: counted("tainted"),
    spoiled: counted("spoiled"),
    anySpoiled: going.some(r => r.spoiled)
  };
}
