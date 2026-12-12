/* Light sources: who carries what, how long it has left, and the token light that goes with it. */
import { MODULE, getSetting, t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { addLog, getState, updateState } from "../state.mjs";

const kinds = () => DATA.config.lights;

/** Matching inventory item and how many the actor has. */
export function inventory(actor, word) {
  if (!actor || !word) return { item: null, count: 0 };
  const pattern = new RegExp(`\\b${word}`, "i");
  const items = actor.items.filter(item => pattern.test(item.name) && item.type !== "spell");
  const count = items.reduce((sum, item) => sum + (Number(item.system?.quantity) || 0), 0);
  return { item: items.find(item => Number(item.system?.quantity) > 0) ?? null, count };
}

async function useOne(actor, word) {
  if (!getSetting("consumeItems")) return true;
  const { item } = inventory(actor, word);
  if (!item) return false;
  await item.update({ "system.quantity": Number(item.system.quantity) - 1 });
  return true;
}

/** The brightest lit source per actor id. */
function brightest(lights) {
  const best = new Map();
  for (const light of lights.filter(l => l.lit && l.turnsLeft > 0)) {
    const def = kinds()[light.kind];
    const current = best.get(light.actorId);
    if (!current || def.radius > kinds()[current.kind].radius) best.set(light.actorId, light);
  }
  return best;
}

/** Make each party token's light match what its actor is holding. */
export async function syncTokenLights(lights = getState().lights) {
  if (!getSetting("tokenLight") || !canvas.scene || !game.user.isGM) return;
  const best = brightest(lights);
  const actorIds = new Set([...lights.map(l => l.actorId), ...best.keys()]);
  const updates = [];
  for (const token of canvas.scene.tokens) {
    if (!actorIds.has(token.actorId)) continue;
    const light = best.get(token.actorId);
    const saved = token.getFlag(MODULE, "savedLight");
    if (light) {
      const def = kinds()[light.kind];
      const update = {
        _id: token.id,
        light: {
          dim: def.radius, bright: def.radius / 2, angle: def.angle ?? 360,
          color: "#ff9b4a", alpha: 0.3,
          animation: light.kind === "torch" || light.kind === "candle" ? { type: "torch", speed: 2, intensity: 2 } : { type: null }
        }
      };
      if (!saved) update[`flags.${MODULE}.savedLight`] = token.light.toObject();
      updates.push(update);
    } else if (saved) {
      updates.push({ _id: token.id, light: saved, [`flags.${MODULE}.-=savedLight`]: null });
    }
  }
  if (updates.length) await canvas.scene.updateEmbeddedDocuments("Token", updates);
}

/** Light a new source for an actor. */
export async function lightSource(actorId, kind, turns) {
  const actor = game.actors.get(actorId);
  const def = kinds()[kind];
  if (!actor || !def) return;
  let note = "";
  if (def.item && kind !== "spell") {
    if (kind === "torch" || kind === "candle") {
      if (!(await useOne(actor, def.item))) note = ` ${t("Lights.NoneCarried")}`;
    } else if (def.fuel && !(await useOne(actor, def.fuel))) note = ` ${t("Lights.NoFuel")}`;
  }
  await updateState(state => {
    state.lights.push({ id: foundry.utils.randomID(), actorId, kind, turnsLeft: turns ?? def.turns, lit: true });
    addLog(state, `${actor.name} lights a ${def.label.toLowerCase()}.${note}`);
  });
  await syncTokenLights();
}

export async function toggleSource(lightId) {
  await updateState(state => {
    const light = state.lights.find(l => l.id === lightId);
    if (light) light.lit = !light.lit;
  });
  await syncTokenLights();
}

export async function removeSource(lightId) {
  await updateState(state => {
    state.lights = state.lights.filter(l => l.id !== lightId);
  });
  await syncTokenLights();
}

/** Refill a lantern from a flask of oil. */
export async function refuel(lightId) {
  const light = getState().lights.find(l => l.id === lightId);
  const def = light && kinds()[light.kind];
  if (!def?.fuel) return;
  const actor = game.actors.get(light.actorId);
  const used = await useOne(actor, def.fuel);
  await updateState(state => {
    const target = state.lights.find(l => l.id === lightId);
    if (!target) return;
    target.turnsLeft = def.turns;
    target.lit = true;
    addLog(state, `${actor?.name ?? "?"} refills a ${def.label.toLowerCase()}.${used ? "" : ` ${t("Lights.NoFuel")}`}`);
  });
  await syncTokenLights();
}

/**
 * Burn lit sources down by some turns (inside an updateState change).
 * @returns {string[]} names of sources that went out
 */
export function burn(state, turns) {
  const out = [];
  for (const light of state.lights) {
    if (!light.lit || light.turnsLeft <= 0) continue;
    light.turnsLeft = Math.max(0, light.turnsLeft - turns);
    if (light.turnsLeft === 0) {
      light.lit = false;
      const name = game.actors.get(light.actorId)?.name ?? "?";
      out.push(`${name}'s ${kinds()[light.kind].label.toLowerCase()}`);
    }
  }
  // Spent torches, candles and spells go away; lanterns stay to be refilled
  state.lights = state.lights.filter(l => l.turnsLeft > 0 || kinds()[l.kind]?.fuel);
  return out;
}

/** Light summary for the dashboard. */
export function lightView(members) {
  const { lights } = getState();
  const lit = lights.filter(l => l.lit && l.turnsLeft > 0);
  const first = [...lit].sort((a, b) => a.turnsLeft - b.turnsLeft)[0];
  return {
    litCount: lit.length,
    firstOut: first ? {
      name: game.actors.get(first.actorId)?.name ?? "?",
      label: kinds()[first.kind].label,
      turns: first.turnsLeft
    } : null,
    members: members.map(member => {
      const actor = game.actors.get(member.id);
      const own = lights.filter(l => l.actorId === member.id).map(l => {
        const def = kinds()[l.kind];
        return {
          ...l, label: def.label, icon: def.icon, fuel: !!def.fuel,
          pct: Math.clamp(Math.round((l.turnsLeft / def.turns) * 100), 0, 100),
          low: l.turnsLeft <= 1
        };
      });
      return {
        ...member,
        lights: own,
        dark: !own.some(l => l.lit && l.turnsLeft > 0),
        torches: inventory(actor, "torch").count,
        oil: inventory(actor, "oil").count,
        lanterns: inventory(actor, "lantern").count
      };
    })
  };
}
