/* The party's food and water, summed up for the dashboard. Food on the party's carts and animals counts. */
import { carrierActorsWith } from "../carriers/carrier.mjs";
import { mealsOf } from "./packs.mjs";
import { batchesOf, mealsIn, provisions } from "./rations.mjs";
import { foodSources } from "./sources.mjs";
import { countOf } from "../../items.mjs";
import { fullSkins, skinCount } from "./water.mjs";

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const names = rows => rows.map(r => r.shortName);

/** The food an actor holds, by state: meals that can be eaten (fresh or tainted), tainted, spoiled. */
function foodOf(actor) {
  const batches = mealsOf(actor).flatMap(item => batchesOf(item));
  const tainted = mealsIn(batches, "tainted");
  return { meals: mealsIn(batches, "fresh") + tainted, tainted, spoiled: mealsIn(batches, "spoiled") };
}

/** One member's food and water; reachable is what they could eat, the party's stores included. */
function memberProvisions(member) {
  const actor = game.actors.get(member.id);
  const skins = skinCount(actor);
  return {
    ...member,
    ...foodOf(actor),
    reachable: foodSources(member).reduce((total, source) => total + foodOf(source).meals, 0),
    full: skins.full,
    taintedWater: countOf(fullSkins(actor, true)),
    skins: skins.full + skins.empty
  };
}

/** The carts and animals travelling with the party, and the food on them. */
const carrierRows = members => carrierActorsWith(members).map(actor => ({ shortName: actor.name, ...foodOf(actor) }));

/** Dashboard view of the party's food and water. */
export function rationView(members) {
  const perDay = provisions().mealsPerDay;
  const rows = members.map(memberProvisions);
  const holders = [...rows, ...carrierRows(members)];
  const meals = sum(holders, "meals");
  const full = sum(rows, "full");
  const counted = key => holders.filter(r => r[key]).map(r => `${r.shortName} ${r[key]}`).join(", ");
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
    hungry: names(rows.filter(r => !r.reachable)),
    dry: names(rows.filter(r => r.skins && !r.full)),
    noSkins: names(rows.filter(r => !r.skins)),
    tainted: counted("tainted"),
    taintedWater: rows.filter(r => r.taintedWater).map(r => `${r.shortName} ${r.taintedWater}`).join(", "),
    spoiled: counted("spoiled"),
    anySpoiled: holders.some(r => r.spoiled)
  };
}
