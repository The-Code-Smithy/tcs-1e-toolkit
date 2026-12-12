/* Exploration checks for chosen party members: listening, doors, secret doors, tracking, picking someone. */
import { announce, postCard, roll } from "../chat.mjs";
import { t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { addLog, updateState } from "../state.mjs";
import { draw, plain } from "../tables.mjs";

const pass = ok => `<span class="tcs1e-${ok ? "pass" : "fail"}">${t(ok ? "Checks.Success" : "Checks.Failure")}</span>`;

async function each(members, title, icon, rollOne) {
  const rolls = [];
  const lines = [];
  const logParts = [];
  for (const member of members) {
    const result = await rollOne(member);
    rolls.push(result.roll);
    lines.push(`<li><strong>${member.shortName}</strong>: ${result.roll.total} vs ${result.target} ${pass(result.ok)}${result.note ? ` <em>${result.note}</em>` : ""}</li>`);
    logParts.push(`${member.shortName} ${result.ok ? "✓" : "✗"}`);
  }
  await postCard({ title, body: `<ul>${lines.join("")}</ul>`, rolls, icon });
  await updateState(state => addLog(state, `${title}: ${logParts.join(", ")}`));
}

/** Non-thieves use the race chance; thieves and assassins use their ARS skill. */
export const hearNoise = members => each(members, t("Checks.HearNoise"), "fa-solid fa-ear-listen", async m => {
  const die = await roll("1d100");
  return {
    roll: die, target: `${m.hearNoise}%`, ok: die.total <= m.hearNoise,
    note: m.hearNoiseFromSkill ? t("Checks.FromSkill") : ""
  };
});

/** Force a stuck door: d6 against the Strength table. */
export const openDoor = members => each(members, t("Checks.OpenDoor"), "fa-solid fa-door-open", async m => {
  const chance = m.str?.doorChance ?? 2;
  const die = await roll("1d6");
  let note = "";
  if (m.str?.extraordinary) {
    const extra = await roll("1d6");
    note = extra.total <= m.str.extraordinary ? t("Checks.Extraordinary") : "";
  }
  return { roll: die, target: `1-${chance}`, ok: die.total <= chance, note };
});

/** Search a 10 x 10 ft area for secret (or concealed) doors. */
export const findSecret = (members, { concealed = false } = {}) =>
  each(members, t(concealed ? "Checks.FindConcealed" : "Checks.FindSecret"), "fa-solid fa-magnifying-glass", async m => {
    const race = DATA.characters.races[m.raceKey] ?? {};
    const chance = concealed ? race.concealedDoor ?? m.secretDoor : m.secretDoor;
    const die = await roll("1d6");
    return { roll: die, target: `1-${chance}`, ok: die.total <= chance };
  });

/** Ranger tracking. */
export const track = (members, { outdoors = false } = {}) => each(
  members.filter(m => m.tracking), t("Checks.Track"), "fa-solid fa-paw", async m => {
    const chance = outdoors ? m.tracking.outdoors : m.tracking.dungeon;
    const die = await roll("1d100");
    return { roll: die, target: `${chance}%`, ok: die.total <= chance };
  }
);

/** Pick one of the chosen members at random. */
export async function randomMember(members) {
  if (!members.length) return null;
  const die = await roll(`1d${members.length}`);
  const picked = members[die.total - 1];
  await postCard({
    title: t("Random.Title"),
    body: `<p class="tcs1e-result">${picked.name}</p><p>${t("Random.From", { n: members.length })}</p>`,
    rolls: [die], icon: "fa-solid fa-dice"
  });
  await updateState(state => {
    state.randomPc = { actorId: picked.id, worldTime: game.time.worldTime };
    addLog(state, `${t("Random.Title")}: ${picked.name}`);
  });
  return picked;
}

/**
 * Dungeon dressing from the OSRIC tables.
 * @param {string[]} keys  Categories from config.compendium.dressing
 */
export async function dress(keys) {
  const names = DATA.config.compendium.dressing;
  const found = [];
  for (const key of keys) {
    const drawn = await draw({ name: names[key] });
    if (drawn) found.push({ key, label: t(`Dressing.${key}`), text: plain(drawn.lines.join("; ")) });
  }
  await updateState(state => {
    state.dressing = found;
    if (found.length) addLog(state, `${t("Dressing.Title")}: ${found.map(f => f.text).join("; ")}`);
  });
  if (!found.length) ui.notifications.warn(t("Dressing.NoTables"));
  return found;
}

/** Read the current dressing out to the players. */
export function readDressing(dressing) {
  if (!dressing.length) return;
  const body = `<ul>${dressing.map(d => `<li><strong>${d.label}:</strong> ${d.text}</li>`).join("")}</ul>`;
  return announce(t("Dressing.ReadTitle"), body);
}
