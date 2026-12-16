/* Everything in the game that can change a familiar's bonus HP. */
import { healFamiliars, isOurs, onTempHp, settleAll, startFamiliars } from "./bonus.mjs";
import { onCombatEnd, onDamageCard } from "./hits.mjs";

const TEMP_HP = "system.attributes.hp.temp.hp.value";
const HP = "system.attributes.hp.value";

export function watchFamiliars() {
  const settleSoon = foundry.utils.debounce(settleAll, 250);

  Hooks.on("updateActor", (actor, changes, options) => {
    if (isOurs(options)) return;
    if (!actor.isToken && actor.type === "character" && foundry.utils.hasProperty(changes, TEMP_HP)) {
      onTempHp(actor, foundry.utils.getProperty(changes, TEMP_HP), foundry.utils.hasProperty(changes, HP));
    }
    settleSoon();
  });
  Hooks.on("updateToken", (token, changes) => { if ("x" in changes || "y" in changes) settleAll(); });
  Hooks.on("updateScene", (scene, changes) => { if ("active" in changes) settleSoon(); });
  // Tokens put down or taken away, the dead marker, and the circle's distance
  for (const hook of ["createToken", "deleteToken", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, settleSoon);

  Hooks.on("createChatMessage", onDamageCard);
  Hooks.on("deleteCombat", onCombatEnd);
  Hooks.on("updateWorldTime", healFamiliars);
  startFamiliars();
}
