/* Wandering monster checks: OSRIC 1 in 6 every 3rd turn, monster level from the dungeon matrix. */
import { postCard, roll } from "../chat.mjs";
import { t } from "../config.mjs";
import { DATA, rowFor, table } from "../data.mjs";
import { addLog, getState, updateState } from "../state.mjs";
import { draw, plain } from "../tables.mjs";

const pad = n => String(n).padStart(2, "0");

const inRange = (range, value) => {
  if (!range || range === "-") return false;
  const [lo, hi = lo] = String(range).split("-").map(Number);
  return value >= lo && value <= hi;
};

/** d12 on the dungeon level's row of the matrix -> monster level. */
export async function monsterLevel(dungeonLevel) {
  const row = rowFor("encounters.dungeonMatrix", dungeonLevel);
  const d12 = await roll("1d12");
  const columns = table("encounters.dungeonMatrix").columns.slice(1);
  const column = columns.find(col => inRange(row?.[col.key], d12.total));
  return { roll: d12, level: column ? Number(column.label) : 1 };
}

function wanderingTableName(monster, dungeon) {
  const { wandering, wanderingDeepest } = DATA.config.compendium;
  const level = dungeon >= wanderingDeepest ? `${wanderingDeepest}+` : pad(dungeon);
  return wandering.replace("{monster}", pad(monster)).replace("{dungeon}", level);
}

/** Who meets what: monster, direction, surprise. Posts a card and logs it. */
export async function rollEncounter({ quietRolls = [] } = {}) {
  const state = getState();
  const rolls = [...quietRolls];
  const parts = [];
  let summary;

  if (state.wandering.source === "table" && state.wandering.tableUuid) {
    const drawn = await draw({ uuid: state.wandering.tableUuid });
    if (drawn) {
      rolls.push(...drawn.rolls);
      parts.push(`<p><strong>${drawn.table.name}:</strong> ${drawn.lines.join("<br>")}</p>`);
      summary = plain(drawn.lines.join(" "));
    }
  } else {
    const ml = await monsterLevel(state.dungeonLevel);
    rolls.push(ml.roll);
    const name = wanderingTableName(ml.level, state.dungeonLevel);
    const drawn = await draw({ name });
    parts.push(`<p>${t("Wandering.MonsterLevel", { level: ml.level, roll: ml.roll.total })}</p>`);
    if (drawn) {
      rolls.push(...drawn.rolls);
      parts.push(`<p>${drawn.lines.join("<br>")}</p>`);
      summary = plain(drawn.lines.join(" "));
    } else {
      parts.push(`<p class="tcs1e-warn">${t("Wandering.NoTable", { name })}</p>`);
      summary = t("Wandering.MonsterLevelShort", { level: ml.level });
    }
  }

  const direction = await draw({ name: DATA.config.compendium.direction });
  if (direction) {
    rolls.push(...direction.rolls);
    parts.push(`<p><em>${direction.lines.join(" ")}</em></p>`);
  }

  const [partyDie, monsterDie] = await Promise.all([roll("1d6"), roll("1d6")]);
  rolls.push(partyDie, monsterDie);
  const seg = die => (die.total <= 2 ? t("Surprise.Segments", { n: die.total }) : t("Surprise.NotSurprised"));
  parts.push(`<p>${t("Surprise.Party")}: ${partyDie.total} (${seg(partyDie)}) · ${t("Surprise.Monsters")}: ${monsterDie.total} (${seg(monsterDie)})</p>`);

  await postCard({ title: t("Wandering.Encounter"), body: parts.join(""), rolls, icon: "fa-solid fa-dragon" });
  await updateState(s => addLog(s, `${t("Wandering.Encounter")}: ${summary ?? "?"}`, { kind: "danger" }));
}

/**
 * One check: roll the die, encounter on chance or less.
 * @param {object} [options]
 * @param {boolean} [options.announce]  Post a card even when nothing turns up
 */
export async function check({ announce = true } = {}) {
  const { wandering } = getState();
  const die = await roll(`1d${wandering.die}`);
  const hit = die.total <= wandering.chance;
  if (hit) return rollEncounter({ quietRolls: [die] });
  if (announce) {
    await postCard({
      title: t("Wandering.Check"),
      body: `<p>${t("Wandering.Quiet", { roll: die.total, chance: wandering.chance, die: wandering.die })}</p>`,
      rolls: [die], icon: "fa-solid fa-dragon"
    });
  }
  await updateState(s => addLog(s, t("Wandering.QuietLog", { turn: s.turn })));
}
