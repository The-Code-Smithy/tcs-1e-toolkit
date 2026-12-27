/*
 * A familiar's HP are added to its master's while the two are together. They sit in ARS's temporary
 * HP, which damage comes off first. What is lost to damage stays lost, whatever the range, and heals
 * 1 a day. If the familiar is killed the GM is told; the master's permanent loss is the GM's call.
 */
import { postCard } from "../../chat.mjs";
import { secondsPerDay } from "../../clock.mjs";
import { MODULE, t } from "../../config.mjs";
import { isActiveGM } from "../../gm.mjs";
import { serialQueue } from "../../queue.mjs";
import { log } from "../../state.mjs";
import { keepAura } from "./aura.mjs";
import { wasWiped } from "./hits.mjs";
import { familiarHp, familiarOf } from "./link.mjs";
import { areTogether, hasFallen } from "./range.mjs";

/*
 * Kept on the master:
 *   familiarId  whose HP these are
 *   given       how much of the temporary HP is the familiar's now
 *   lost        bonus HP lost to damage and not healed yet
 *   since       world time the current day of healing started
 *   fallen      the GM has been told it fell
 */
const FLAG = "familiarBonus";
const FRESH = { familiarId: null, given: 0, lost: 0, since: 0, fallen: false };

const stateOf = master => ({ ...FRESH, ...master.getFlag(MODULE, FLAG) });

const tempHp = actor => actor.system.attributes.hp.temp.hp.value;

const enqueue = serialQueue("familiar HP");

/** Each master's temporary HP as last seen, to tell a rise from a fall. */
const seen = new Map();

/** Marks our own updates, so they aren't taken for damage. */
const OURS = { [MODULE]: { familiarBonus: true } };
export const isOurs = options => !!options?.[MODULE]?.familiarBonus;

/** Write the state; a change in what is given goes on or off the temporary HP too, unless it already has. */
async function write(master, state, { tempHpDone = false } = {}) {
  const update = { [`flags.${MODULE}.${FLAG}`]: state };
  if (!tempHpDone) {
    const total = Math.max(0, tempHp(master) + state.given - stateOf(master).given);
    if (total !== tempHp(master)) update["system.attributes.hp.temp.hp.value"] = total;
  }
  await master.update(update, OURS);
  seen.set(master.id, tempHp(master));
}

/** A state with this much lost; the first wound starts the clock on healing. */
const withLost = (state, lost) => ({ ...state, lost, since: state.lost > 0 ? state.since : game.time.worldTime });

async function tellFallen(master, familiar) {
  const names = { familiar: familiar.name, master: master.name, loss: familiarHp(familiar) * 2 };
  await postCard({ title: t("Familiar.FallenTitle", names), body: `<p>${t("Familiar.Fallen", names)}</p>`, secret: true, icon: "fa-solid fa-skull" });
}

const logChange = (master, familiar, before, after) => log(t(after > before ? "Familiar.Gained" : "Familiar.Gone",
  { master: master.name, familiar: familiar.name, n: Math.abs(after - before) }));

/**
 * Give or take the bonus to match where the two are and what has been lost.
 * @param {Actor} master
 * @param {object} [options]
 * @param {boolean} [options.quiet]  Leave it out of the log (putting back what ARS wiped)
 */
async function settle(master, { quiet = false } = {}) {
  const familiar = familiarOf(master);
  const before = stateOf(master);
  if (!familiar) {
    if (!before.familiarId) return;
    await keepAura(master, null, {});
    await write(master, FRESH);
    return;
  }
  const state = before.familiarId === familiar.id ? { ...before } : { ...FRESH, familiarId: familiar.id, given: before.given };
  const full = familiarHp(familiar);
  state.lost = Math.min(state.lost, full);
  state.fallen = hasFallen(familiar);
  state.given = !state.fallen && areTogether(master, familiar) ? full - state.lost : 0;
  await keepAura(master, familiar, { fallen: state.fallen, wasFallen: before.fallen });
  if (foundry.utils.equals(state, before)) return;
  await write(master, state);
  if (!quiet && state.given !== before.given) await logChange(master, familiar, before.given, state.given);
  if (state.fallen && !before.fallen) await tellFallen(master, familiar);
}

/** Characters with a familiar, or with a bonus to take back because they no longer have one. */
const masters = () => game.actors.filter(actor => actor.type === "character" && (familiarOf(actor) || stateOf(actor).familiarId));

/** Bring every master's bonus up to date. */
export function settleAll() {
  if (!isActiveGM()) return;
  return enqueue(async () => {
    for (const master of masters()) await settle(master);
  });
}

/** When the world loads: temporary HP that went missing while no GM was watching is put back, not counted as lost. */
export function startFamiliars() {
  if (!isActiveGM()) return;
  return enqueue(async () => {
    for (const master of masters()) {
      const state = stateOf(master);
      seen.set(master.id, tempHp(master));
      if (tempHp(master) < state.given) await write(master, { ...state, given: tempHp(master) }, { tempHpDone: true });
      await settle(master, { quiet: true });
    }
  });
}

/**
 * A master's temporary HP changed, and not by us. Other temporary HP goes before the familiar's.
 * Down is damage, unless ARS wiped it; up (ARS's Undo on a damage card, or the GM) gives lost HP back.
 */
export function onTempHp(master, now, hpChanged) {
  if (!isActiveGM() || !familiarOf(master)) return;
  return enqueue(async () => {
    const state = stateOf(master);
    const rise = now - (seen.get(master.id) ?? now);
    seen.set(master.id, now);
    const cut = state.given - now;
    let wiped = false;
    if (cut > 0) {
      wiped = now === 0 && !hpChanged && await wasWiped(master);
      await write(master, { ...(wiped ? state : withLost(state, state.lost + cut)), given: now }, { tempHpDone: true });
    } else if (rise > 0 && state.lost > 0 && areTogether(master, familiarOf(master))) {
      const back = Math.min(rise, state.lost);
      await write(master, { ...state, lost: state.lost - back, given: state.given + back }, { tempHpDone: true });
    }
    await settle(master, { quiet: wiped });
  });
}

/** updateWorldTime hook: lost bonus HP heals 1 for each full day. */
export function healFamiliars(worldTime) {
  if (!isActiveGM()) return;
  return enqueue(async () => {
    for (const master of masters()) {
      const state = stateOf(master);
      const days = Math.floor((worldTime - state.since) / secondsPerDay());
      if (!state.lost || days < 1) continue;
      await write(master, { ...state, lost: Math.max(0, state.lost - days), since: state.since + days * secondsPerDay() });
      await settle(master);
    }
  });
}

/** What the familiar window shows: the familiar's full HP and how much of it is left to the master. */
export function bonusView(master, familiar) {
  const full = familiarHp(familiar);
  const { familiarId, lost } = stateOf(master);
  return { full, left: familiarId === familiar.id ? full - Math.min(lost, full) : full };
}

/** The GM sets how much of the bonus is left. */
export function setBonusLeft(master, left) {
  return enqueue(async () => {
    await settle(master);
    const familiar = familiarOf(master);
    if (!familiar) return;
    await write(master, withLost(stateOf(master), Math.clamp(familiarHp(familiar) - left, 0, familiarHp(familiar))));
    await settle(master);
  });
}
