/*
 * Provisions: rations by the meal, water in pints, and rations that go off.
 *
 * Each ration item remembers its batches (when they were packed, how many, fresh/tainted/spoiled) in a
 * module flag, oldest first. A batch keeps for a set number of days, then rolls each day: a fresh batch
 * can turn tainted, a tainted one spoiled. Tainted food looks fine; only the GM sees it.
 * Waterskins remember how many pints they hold; they start full and empty as the party drinks.
 */
import { MODULE, getSetting, t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { addLog, updateState } from "../state.mjs";

const cfg = () => DATA.config.provisions;
/** Opened meals carry a flag; older rations are known by name. */
const isRation = item => item.type !== "spell"
  && (!!item.getFlag(MODULE, "food") || new RegExp(cfg().rationPattern, "i").test(item.name));
const isWaterskin = item => item.type !== "spell" && new RegExp(cfg().waterPattern, "i").test(item.name);
const qty = item => Number(item.system?.quantity) || 0;

/** Only one GM writes, so two GMs don't roll spoilage twice. */
const writer = () => game.user.isGM && (!game.users.activeGM || game.users.activeGM.id === game.user.id);

function secondsPerDay() {
  const days = game.time.calendar?.days ?? {};
  return (days.hoursPerDay ?? 24) * (days.minutesPerHour ?? 60) * (days.secondsPerMinute ?? 60);
}
const dayOf = time => Math.floor(time / secondsPerDay());

/** Which spoilage rule applies: iron rations keep far longer than standard ones. */
const keepRule = item => (new RegExp(cfg().spoilage.iron.match, "i").test(item.name) ? cfg().spoilage.iron : cfg().spoilage.standard);

/**
 * The item's batches, matched to its quantity: more than we know of is a new batch packed now;
 * fewer means some were used or given away (oldest first).
 */
function batchesOf(item, now = game.time.worldTime) {
  const batches = foundry.utils.deepClone(item.getFlag(MODULE, "batches") ?? []).filter(b => b.n > 0);
  let known = batches.reduce((sum, b) => sum + b.n, 0);
  const have = qty(item);
  if (have > known) batches.push({ t: now, n: have - known, state: "fresh", checked: dayOf(now) });
  while (known > have && batches.length) {
    const take = Math.min(batches[0].n, known - have);
    batches[0].n -= take;
    known -= take;
    if (!batches[0].n) batches.shift();
  }
  return batches;
}

/** Pints a waterskin item holds when full (from "(3 pint)" in its name, else the default). */
const pintsEach = item => Number(item.name.match(/(\d+(?:\.\d+)?)\s*pints?/i)?.[1]) || cfg().skinPints;

/** Waterskin capacity and contents. New skins arrive full. */
function waterOf(item) {
  const cap = qty(item) * pintsEach(item);
  const saved = item.getFlag(MODULE, "water");
  if (!saved) return { cap, pints: cap };
  // More skins than before: the new ones are full
  const pints = Math.min(cap, saved.pints + Math.max(0, cap - saved.cap));
  return { cap, pints };
}

/** Pints one person drinks per meal (elves and the small races drink less, if that's switched on). */
function pintsPerMeal(member) {
  const base = cfg().pintsPerMeal;
  if (!getSetting("waterByRace")) return base;
  const factor = cfg().raceWater[member.raceKey] ?? 1;
  return Math.ceil(base * factor * 2) / 2;
}

const formatDate = time => {
  const c = game.time.calendar?.timeToComponents?.(time);
  const month = c && game.time.calendar.months?.values?.[c.month];
  return month ? `${c.dayOfMonth + 1} ${game.i18n.localize(month.name)}` : t("Clock.Day", { n: dayOf(time) + 1 });
};

/** Dashboard view of the party's food and water. */
export function rationView(members) {
  const perDay = cfg().mealsPerDay;
  const per = members.map(member => {
    const actor = game.actors.get(member.id);
    const items = actor?.items ?? [];
    const batches = items.filter(isRation).flatMap(item => batchesOf(item));
    const count = state => batches.filter(b => b.state === state).reduce((sum, b) => sum + b.n, 0);
    const water = items.filter(isWaterskin).map(waterOf).reduce((sum, w) => ({ cap: sum.cap + w.cap, pints: sum.pints + w.pints }), { cap: 0, pints: 0 });
    return {
      ...member,
      meals: count("fresh") + count("tainted"),
      tainted: count("tainted"),
      spoiled: count("spoiled"),
      pints: water.pints,
      cap: water.cap,
      needPerDay: pintsPerMeal(member) * perDay,
      nextToGo: batches.filter(b => b.state === "fresh").map(b => b.t).sort((a, b) => a - b)[0]
    };
  });
  const meals = per.reduce((sum, m) => sum + m.meals, 0);
  const pints = per.reduce((sum, m) => sum + m.pints, 0);
  const need = per.reduce((sum, m) => sum + m.needPerDay, 0);
  const list = rows => rows.map(r => r.text).join(", ");
  return {
    members: per,
    meals,
    perDay,
    // Days the whole party can eat and drink if everything is shared out
    days: per.length ? Math.floor(meals / (per.length * perDay)) : 0,
    pints,
    cap: per.reduce((sum, m) => sum + m.cap, 0),
    waterDays: need ? Math.floor(pints / need) : 0,
    hungry: per.filter(m => !m.meals).map(m => m.shortName),
    dry: per.filter(m => m.cap && !m.pints).map(m => m.shortName),
    noSkins: per.filter(m => !m.cap).map(m => m.shortName),
    tainted: list(per.filter(m => m.tainted).map(m => ({ text: `${m.shortName} ${m.tainted}` }))),
    spoiled: list(per.filter(m => m.spoiled).map(m => ({ text: `${m.shortName} ${m.spoiled}` }))),
    anySpoiled: per.some(m => m.spoiled)
  };
}

/** Take one meal from an actor's rations, oldest batch first, skipping food that is plainly spoiled. */
function takeMeal(actor, changes) {
  const candidates = actor.items.filter(isRation).flatMap(item => {
    const batches = changes.get(item.id)?.batches ?? batchesOf(item);
    return batches.map((batch, index) => ({ item, batches, batch, index }));
  }).filter(c => c.batch.state !== "spoiled" && c.batch.n > 0).sort((a, b) => a.batch.t - b.batch.t);
  const pick = candidates[0];
  if (!pick) return null;
  pick.batch.n -= 1;
  const change = changes.get(pick.item.id) ?? { item: pick.item, batches: pick.batches, quantity: qty(pick.item) };
  change.quantity -= 1;
  changes.set(pick.item.id, change);
  return pick.batch.state;
}

/** Drink from an actor's waterskins. Returns the pints still missing. */
function drink(actor, pints, changes) {
  let missing = pints;
  for (const item of actor.items.filter(isWaterskin)) {
    if (!missing) break;
    const water = changes.get(item.id)?.water ?? waterOf(item);
    const sip = Math.min(water.pints, missing);
    water.pints -= sip;
    missing -= sip;
    changes.set(item.id, { item, water });
  }
  return missing;
}

/**
 * Each member eats some meals (1, or a whole day's worth) and drinks with each meal.
 * @param {object[]} members  Party members (describe())
 * @param {number} [meals]
 */
export async function eat(members, meals = 1) {
  const take = getSetting("consumeItems");
  const ate = [];
  const short = [];
  const tainted = [];
  const thirsty = [];
  for (const member of members) {
    const actor = game.actors.get(member.id);
    if (!actor) continue;
    const changes = new Map();
    let eaten = 0;
    let bad = 0;
    let missingWater = 0;
    for (let i = 0; i < meals; i++) {
      const state = takeMeal(actor, changes);
      if (state) eaten += 1;
      if (state === "tainted") bad += 1;
      missingWater += drink(actor, pintsPerMeal(member), changes);
    }
    if (eaten) ate.push(member.shortName);
    if (eaten < meals) short.push(eaten ? `${member.shortName} (${eaten}/${meals})` : member.shortName);
    if (bad) tainted.push(`${member.shortName} (${bad})`);
    if (missingWater) thirsty.push(`${member.shortName} (${t("Rations.PintsShort", { n: missingWater })})`);
    if (!take) continue;
    const updates = [...changes.values()].map(({ item, batches, quantity, water }) => (water
      ? { _id: item.id, [`flags.${MODULE}.water`]: water }
      : { _id: item.id, "system.quantity": quantity, [`flags.${MODULE}.batches`]: batches.filter(b => b.n > 0) }));
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  }
  await updateState(state => {
    const what = meals === 1 ? t("Rations.LogMeal") : t("Rations.LogDay", { n: meals });
    if (ate.length) addLog(state, `${what}: ${ate.join(", ")}.`);
    if (short.length) addLog(state, t("Rations.LogShort", { names: short.join(", ") }), { kind: "warn" });
    if (thirsty.length) addLog(state, t("Rations.LogThirsty", { names: thirsty.join(", ") }), { kind: "warn" });
    if (tainted.length) addLog(state, t("Rations.LogTainted", { names: tainted.join(", ") }), { kind: "warn" });
  });
}

/** Fill every party waterskin (at a stream, well or town). */
export async function refill(members) {
  const filled = [];
  for (const member of members) {
    const actor = game.actors.get(member.id);
    const updates = (actor?.items.filter(isWaterskin) ?? []).map(item => {
      const { cap } = waterOf(item);
      return { _id: item.id, [`flags.${MODULE}.water`]: { cap, pints: cap } };
    });
    if (!updates.length) continue;
    await actor.updateEmbeddedDocuments("Item", updates);
    filled.push(member.shortName);
  }
  if (filled.length) await updateState(state => addLog(state, t("Rations.LogRefill", { names: filled.join(", ") })));
}

/** Throw away rations that are plainly spoiled. */
export async function discardSpoiled(members) {
  const tossed = [];
  for (const member of members) {
    const actor = game.actors.get(member.id);
    let n = 0;
    const updates = (actor?.items.filter(isRation) ?? []).flatMap(item => {
      const batches = batchesOf(item);
      const bad = batches.filter(b => b.state === "spoiled").reduce((sum, b) => sum + b.n, 0);
      if (!bad) return [];
      n += bad;
      return [{ _id: item.id, "system.quantity": qty(item) - bad, [`flags.${MODULE}.batches`]: batches.filter(b => b.state !== "spoiled") }];
    });
    if (!updates.length) continue;
    await actor.updateEmbeddedDocuments("Item", updates);
    tossed.push(`${member.shortName} ${n}`);
  }
  if (tossed.length) await updateState(state => addLog(state, t("Rations.LogDiscard", { names: tossed.join(", ") })));
}

/**
 * Rations used to be counted in days; now each one is a meal. Multiply every character's rations once.
 */
export async function convertToMeals() {
  const perDay = cfg().mealsPerDay;
  for (const actor of game.actors.filter(a => a.type === "character")) {
    const updates = actor.items.filter(isRation).filter(item => qty(item) > 0).map(item => ({
      _id: item.id,
      "system.quantity": qty(item) * perDay,
      [`flags.${MODULE}.batches`]: batchesOf(item).map(b => ({ ...b, n: b.n * perDay }))
    }));
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  }
  await updateState(state => {
    state.rationsInMeals = true;
    addLog(state, t("Rations.LogConverted", { n: perDay }));
  });
}

/* ---------------------------------------------------------------------------------------------- */
/*  Ration packs: a day's or a week's rations, bought as one item, open into meals.               */
/* ---------------------------------------------------------------------------------------------- */

/** The pack setting on an item: {meals, as} when it opens into meals, else null. */
function packOf(item) {
  const pack = item.getFlag(MODULE, "pack");
  return pack?.meals > 0 ? pack : null;
}

/**
 * Compendium items we can't mark (locked), known by their compendium ID in config: they open too,
 * but only when they first arrive. Food we already track (opened meals, older stacks) is left alone,
 * so meals handed from one character to another are not opened again.
 */
function sourcePackOf(item) {
  if (item.getFlag(MODULE, "food") || item.getFlag(MODULE, "batches")) return null;
  const sources = cfg().packSources ?? {};
  for (const uuid of [item.system?.sourceUuid, item._stats?.compendiumSource]) {
    const pack = uuid && sources[uuid];
    if (pack?.meals > 0) return pack;
  }
  return null;
}

/** "Rations (Standard, 1 Day)" → "Rations (Standard)"; only a suggestion the GM can change. */
const suggestedName = name => name
  .replace(/,\s*\d+\s*(day|week|month)s?\s*\)/i, ")")
  .replace(/\s*\(\s*\d+\s*(day|week|month)s?\s*\)/i, "")
  .trim();

const round2 = n => Math.round(n * 100) / 100;

/**
 * A character has just been given a ration pack: turn it into meals. Joins a stack of the same
 * meals they already carry, else becomes that stack itself. Weight and cost are shared out per meal.
 */
const opening = new Set();

async function openPack(item, pack) {
  // ARS updates a new item straight after creating it; open each pack once
  if (opening.has(item.uuid)) return;
  opening.add(item.uuid);
  try {
    await openPackNow(item, pack);
  } finally {
    opening.delete(item.uuid);
  }
}

async function openPackNow(item, pack) {
  const actor = item.parent;
  const meals = qty(item) * pack.meals;
  if (!meals) return;
  const name = pack.as?.trim() || suggestedName(item.name);
  const now = game.time.worldTime;
  const fresh = { t: now, n: meals, state: "fresh", checked: dayOf(now) };
  const weight = round2((Number(item.system.weight) || 0) / pack.meals);
  // Only join a stack whose meals weigh the same, so old day-sized rations don't absorb new meals
  const stack = actor.items.find(i => i.id !== item.id && i.name === name && !packOf(i)
    && round2(Number(i.system.weight) || 0) === weight);
  if (stack) {
    await stack.update({
      "system.quantity": qty(stack) + meals,
      [`flags.${MODULE}.batches`]: [...batchesOf(stack), fresh],
      [`flags.${MODULE}.food`]: true
    });
    await item.delete();
  } else {
    await item.update({
      name,
      "system.quantity": meals,
      "system.weight": weight,
      "system.cost.value": round2((Number(item.system.cost?.value) || 0) / pack.meals),
      [`flags.${MODULE}.pack`]: new foundry.data.operators.ForcedDeletion(),
      [`flags.${MODULE}.food`]: true,
      [`flags.${MODULE}.batches`]: [fresh]
    });
  }
  ui.notifications.info(t("Rations.Opened", { actor: actor.name, n: meals, name }));
}

/** GM: mark an item as a ration pack (or not). From the item sheet's header menu. */
export async function editPack(item) {
  const pack = item.getFlag(MODULE, "pack") ?? {};
  const esc = foundry.utils.escapeHTML;
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: t("Rations.PackTitle", { name: item.name }) },
    content: `<p class="hint">${t("Rations.PackHint")}</p>
      <div class="form-group"><label>${t("Rations.PackMeals")}</label>
        <input type="number" name="meals" min="0" step="1" value="${pack.meals ?? cfg().mealsPerDay}"></div>
      <div class="form-group"><label>${t("Rations.PackAs")}</label>
        <input type="text" name="as" value="${esc(pack.as ?? suggestedName(item.name))}"></div>
      <p class="hint">${t("Rations.PackWeight")}</p>`,
    ok: { label: t("Rations.PackSave") }
  });
  if (!data) return;
  const meals = Math.max(0, Math.floor(Number(data.meals) || 0));
  if (!meals) return item.unsetFlag(MODULE, "pack");
  await item.setFlag(MODULE, "pack", { meals, as: String(data.as ?? "").trim() });
}

/** Header menu entry on item sheets, for the GM. */
export function packHeaderControl(app, controls) {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item) || item.type === "spell") return;
  controls.push({
    icon: "fa-solid fa-box-open",
    label: "TCS1E.Rations.PackMenu",
    action: "tcs1eRationPack",
    onClick: () => editPack(item)
  });
}

/** Keep the batch record in step when a player buys, trades or eats rations on their own. */
export function onItemChange(item, created = false) {
  if (!writer() || !item.parent || item.parent.type !== "character" || opening.has(item.uuid)) return;
  const source = sourcePackOf(item);
  // ARS may update a new item before our createItem hook runs: leave it for the opening
  if (source && !created) return;
  const pack = packOf(item) ?? source;
  if (pack) return openPack(item, pack);
  if (!isRation(item)) return;
  const batches = batchesOf(item);
  if (JSON.stringify(batches) !== JSON.stringify(item.getFlag(MODULE, "batches") ?? [])) {
    item.setFlag(MODULE, "batches", batches);
  }
}

/** As the days pass, rations past their keeping time may turn. Rolled once per day per batch. */
export async function checkSpoilage(members) {
  if (!writer()) return;
  const today = dayOf(game.time.worldTime);
  const turned = [];
  for (const member of members) {
    const actor = game.actors.get(member.id);
    const updates = [];
    for (const item of actor?.items.filter(isRation) ?? []) {
      const rule = keepRule(item);
      const batches = batchesOf(item);
      let changed = JSON.stringify(batches) !== JSON.stringify(item.getFlag(MODULE, "batches") ?? []);
      for (const batch of batches) {
        const from = Math.max(batch.checked ?? 0, dayOf(batch.t) + rule.keepsDays);
        for (let day = from + 1; day <= today && batch.state !== "spoiled"; day++) {
          if (Math.ceil(CONFIG.Dice.randomUniform() * 100) > rule.dailyChance) continue;
          batch.state = batch.state === "fresh" ? "tainted" : "spoiled";
          turned.push(t(batch.state === "tainted" ? "Rations.LogTurnedTainted" : "Rations.LogTurnedSpoiled",
            { name: member.shortName, n: batch.n, item: item.name, date: formatDate(batch.t) }));
        }
        if (today > (batch.checked ?? 0)) {
          batch.checked = today;
          changed = true;
        }
      }
      if (changed) updates.push({ _id: item.id, [`flags.${MODULE}.batches`]: batches });
    }
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  }
  if (turned.length) await updateState(state => turned.forEach(text => addLog(state, text, { kind: "warn" })));
}
