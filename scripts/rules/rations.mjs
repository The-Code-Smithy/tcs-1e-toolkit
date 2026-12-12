/* Rations: OSRIC rations are one per person per day. */
import { addLog, updateState } from "../state.mjs";
import { inventory } from "./lights.mjs";

export function rationView(members) {
  const per = members.map(member => ({ ...member, rations: inventory(game.actors.get(member.id), "ration").count }));
  const total = per.reduce((sum, m) => sum + m.rations, 0);
  return {
    members: per,
    total,
    // Days the whole party can eat if rations are shared out
    days: per.length ? Math.floor(total / per.length) : 0,
    hungry: per.filter(m => m.rations === 0).map(m => m.shortName)
  };
}

/** Each member eats one ration. */
export async function eat(members) {
  const ate = [];
  const missing = [];
  for (const member of members) {
    const { item } = inventory(game.actors.get(member.id), "ration");
    if (!item) {
      missing.push(member.shortName);
      continue;
    }
    await item.update({ "system.quantity": Number(item.system.quantity) - 1 });
    ate.push(member.shortName);
  }
  await updateState(state => {
    if (ate.length) addLog(state, `Party eats: ${ate.join(", ")}.`);
    if (missing.length) addLog(state, `No rations: ${missing.join(", ")}.`, { kind: "warn" });
  });
}
