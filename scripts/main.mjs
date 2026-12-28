import { CommandApp } from "./apps/command.mjs";
import { DmScreenApp } from "./apps/dm-screen.mjs";
import { advance } from "./clock.mjs";
import { MODULE, PATH, registerSettings, t } from "./config.mjs";
import { DATA, loadData } from "./data.mjs";
import * as encounter from "./rules/encounter.mjs";
import { syncTokenLights } from "./rules/lights.mjs";
import { onItemChange } from "./rules/provisions/item-changes.mjs";
import { packHeaderControl } from "./rules/provisions/packs.mjs";
import { rationHeaderControls } from "./rules/provisions/ration-menu.mjs";
import { listenForMeals, showMealButtons } from "./rules/provisions/sheet-meals.mjs";
import { checkSpoilage } from "./rules/provisions/spoilage.mjs";
import { setUpOldWaterskins } from "./rules/provisions/water.mjs";
import { registerHandEaten } from "./rules/sickness/hand-eaten.mjs";
import { registerSicknessCheck } from "./rules/sickness/catching.mjs";
import { registerNoticedTaint } from "./rules/sickness/noticing.mjs";
import { registerNoticedWater } from "./rules/sickness/noticing-water.mjs";
import { bindNoticeCard } from "./notices.mjs";
import { expireSickness, keepSickness, onSicknessSwitchedOn } from "./rules/sickness/recovery.mjs";
import { isActiveGM } from "./gm.mjs";
import { party } from "./party.mjs";
import { belongingsHeaderControl } from "./rules/belongings/menu.mjs";
import { carrierHeaderControl } from "./rules/carriers/menu.mjs";
import { offerCarriers } from "./rules/carriers/loot-picker.mjs";
import { gatherDropped } from "./rules/dropped/menu.mjs";
import { showCapacity, stowOnCarrier } from "./rules/carriers/sheet.mjs";
import { clearArsEncumbrance, keepOffCarrier } from "./rules/carriers/ars-encumbrance.mjs";
import { carrierOf } from "./rules/carriers/carrier.mjs";
import { linkCarrierTokens } from "./rules/carriers/link.mjs";
import { onCarrierItem } from "./rules/carriers/alerts.mjs";
import { watchFamiliars } from "./rules/familiar/watch.mjs";
import { onStoneChange } from "./rules/treasure/appraisal.mjs";
import { appraisalHeaderControl } from "./rules/treasure/appraisal-menu.mjs";
import { watchArsLootXp } from "./rules/treasure/ars-loot-xp.mjs";
import { stampClaimed } from "./rules/treasure/claimed.mjs";
import { noteLootedGear, watchGearStacks } from "./rules/treasure/gear.mjs";
import { onAwardsChanged, watchDefeated } from "./rules/treasure/defeated.mjs";
import { ARS_AWARDS } from "./rules/treasure/ars-awards.mjs";
import { onLootTaken, onSplitCard, onSplitDone } from "./rules/treasure/loot.mjs";
import { onIdentified, onMagicArrives } from "./rules/treasure/magic-xp.mjs";
import { countHeaderControl } from "./rules/treasure/magic-xp-menu.mjs";
import { watchUnidentified } from "./rules/unidentified/mask.mjs";
import { check, rerollEncounter } from "./rules/wandering.mjs";

let command;
let screen;
let dataReady;

const refresh = foundry.utils.debounce(() => {
  if (command?.rendered) command.render();
}, 150);

const refreshSpells = foundry.utils.debounce(() => screen?.refreshSpells(), 250);

function openCommand() {
  if (!game.user.isGM) return ui.notifications.warn(t("GmOnly"));
  command ??= new CommandApp();
  return command.render({ force: true });
}

function openScreen() {
  if (!game.user.isGM) return ui.notifications.warn(t("GmOnly"));
  screen ??= new DmScreenApp();
  return screen.render({ force: true });
}

Hooks.once("init", () => {
  registerSettings({ refresh });
  dataReady = loadData();

  // Calendaria sets up its calendar after Foundry is ready; redraw the clock when it does
  for (const hook of ["calendaria.ready", "calendaria.calendarSwitched"]) Hooks.on(hook, refresh);

  foundry.applications.handlebars.loadTemplates({
    chips: `${PATH}/templates/command/chips.hbs`,
    carrierAlerts: `${PATH}/templates/command/carrier-alerts.hbs`,
    tcs1eSpells: `${PATH}/templates/screen/spells.hbs`
  });

  game.keybindings.register(MODULE, "command", {
    name: "TCS1E.Keys.Command",
    editable: [{ key: "KeyC", modifiers: ["Shift"] }],
    restricted: true,
    onDown: () => { openCommand(); return true; }
  });
  game.keybindings.register(MODULE, "screen", {
    name: "TCS1E.Keys.Screen",
    editable: [{ key: "KeyS", modifiers: ["Shift"] }],
    restricted: true,
    onDown: () => { openScreen(); return true; }
  });
  game.keybindings.register(MODULE, "turn", {
    name: "TCS1E.Keys.Turn",
    editable: [{ key: "KeyT", modifiers: ["Shift"] }],
    restricted: true,
    onDown: () => { advance(1); return true; }
  });
});

// Item sheets: a GM menu entry to make an item a ration pack that opens into meals
Hooks.on("getHeaderControlsItemSheetV2", packHeaderControl);
// A character's rations: set the food's condition, or Purify Food & Drink
Hooks.on("getHeaderControlsItemSheetV2", rationHeaderControls);
Hooks.on("getHeaderControlsItemSheetV2", appraisalHeaderControl);
Hooks.on("getHeaderControlsItemSheetV2", countHeaderControl);
// A fallen PC's gear and coins, left where they fell as an ARS loot pile
Hooks.on("getHeaderControlsActorSheetV2", belongingsHeaderControl);
Hooks.on("getHeaderControlsActorSheetV2", carrierHeaderControl);
Hooks.on("renderDialogV2", offerCarriers);
Hooks.on("renderActorSheetV2", showCapacity);
// Players eat from their own sheet; the GM's game does the eating
Hooks.on("renderActorSheetV2", showMealButtons);
Hooks.on("preCreateItem", stowOnCarrier);
// ARS's encumbrance for people doesn't go on a carrier; an NPC that becomes one has its tokens linked
Hooks.on("preCreateActiveEffect", keepOffCarrier);
// Whoever loads a carrier past a limit is told at once
for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, onCarrierItem);
Hooks.on("updateActor", (actor, change) => {
  if (!isActiveGM() || !foundry.utils.hasProperty(change, `flags.${MODULE}.carrier`) || !carrierOf(actor)) return;
  linkCarrierTokens(actor);
  clearArsEncumbrance(actor);
});

// Food sickness: stages run their course as game time passes and stay on the sheet, switched off;
// the GM can switch one on again. The GM's roll button on bad-meal cards.
Hooks.on("updateWorldTime", expireSickness);
Hooks.on("preDeleteActiveEffect", keepSickness);
Hooks.on("updateActiveEffect", onSicknessSwitchedOn);
Hooks.on("renderChatMessageHTML", bindNoticeCard);
// What the GM's choices on food notices do
registerSicknessCheck();
registerHandEaten();
registerNoticedTaint();
registerNoticedWater();

// Encounter cards: the Reroll button works for the GM; rerolled cards are dimmed
Hooks.on("renderChatMessageHTML", (message, html) => {
  const button = html.querySelector("[data-tcs1e-reroll]");
  if (!button) return;
  if (message.getFlag(MODULE, "rerolled")) {
    html.querySelector(".tcs1e-card")?.classList.add("tcs1e-rerolled");
    button.replaceWith(Object.assign(document.createElement("p"), { className: "tcs1e-hint", textContent: t("Wandering.Rerolled") }));
    return;
  }
  if (!game.user.isGM) return button.remove();
  button.addEventListener("click", async event => {
    event.preventDefault();
    button.disabled = true;
    await rerollEncounter(message);
  });
});

Hooks.on("getSceneControlButtons", controls => {
  const tokens = controls.tokens;
  if (!tokens) return;
  if (!game.user.isGM) return;
  tokens.tools.tcs1eCommand = {
    name: "tcs1eCommand", title: "TCS1E.Command.Title", icon: "fa-solid fa-chess-rook",
    button: true, order: 90, onChange: () => openCommand()
  };
  tokens.tools.tcs1eScreen = {
    name: "tcs1eScreen", title: "TCS1E.Screen.Title", icon: "fa-solid fa-book-open",
    button: true, order: 91, onChange: () => openScreen()
  };
  tokens.tools.tcs1eGather = {
    name: "tcs1eGather", title: "TCS1E.Gather.Button", icon: "fa-solid fa-hand-holding",
    button: true, order: 92, onChange: () => gatherDropped()
  };
});

/** Waterskins from before full and empty stacks are set up once, the first time the GM loads the world. */
async function setUpWaterskins() {
  if (!isActiveGM()) return;
  let count = 0;
  for (const actor of game.actors.filter(a => a.type === "character")) count += await setUpOldWaterskins(actor);
  if (count) ui.notifications.info(t("Rations.WaterUpdated", { n: count }));
}

Hooks.once("ready", async () => {
  await dataReady;
  game.modules.get(MODULE).api = { openCommand, openScreen, advance, check, encounter, data: DATA };
  listenForMeals();
  // Carriers made before ARS's encumbrance was kept off them
  if (isActiveGM()) for (const actor of game.actors.filter(carrierOf)) clearArsEncumbrance(actor);

  // Keep the dashboard current when the things it shows change
  for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "updateWorldTime", "createToken", "updateToken", "deleteToken"]) {
    Hooks.on(hook, refresh);
  }
  Hooks.on("canvasReady", () => { syncTokenLights(); refresh(); });
  // The DM screen's Spells tab follows the scene: who is in it, their spells and what they have memorized
  for (const hook of ["canvasReady", "createToken", "deleteToken", "updateActor", "createItem", "updateItem", "deleteItem"]) {
    Hooks.on(hook, refreshSpells);
  }
  // The party is the ARS Party Tracker: redraw when it changes there (someone joins, leaves, is away)
  Hooks.on("updateSetting", setting => {
    if (setting.key !== "ars.partyMembers") return;
    refresh();
    if (screen?.rendered) screen.render();
  });
  // ARS's waiting awards show on the XP Ledger panel
  Hooks.on("updateSetting", setting => { if (setting.key === ARS_AWARDS) refresh(); });
  // Treasure: note what each monster ARS marks as defeated carries; appraise gems as they turn up
  watchDefeated();
  Hooks.on("createItem", onStoneChange);
  Hooks.on("updateItem", onStoneChange);
  Hooks.on("createItem", onMagicArrives);
  // Coins, gems and jewellery taken from a loot actor, or split with the party, counted only the
  // first time: whatever lands on a party member is claimed. Gear new to the party is marked looted
  // first, while the item still says whether the party had it before.
  Hooks.on("preCreateItem", item => {
    noteLootedGear(item);
    stampClaimed(item);
  });
  watchGearStacks();
  Hooks.on("createItem", onLootTaken);
  Hooks.on("createChatMessage", onSplitCard);
  Hooks.on("deleteItem", onSplitDone);
  Hooks.on("updateItem", onIdentified);
  Hooks.on("updateSetting", onAwardsChanged);
  Hooks.on("createSetting", onAwardsChanged);
  // ARS's own Loot XP Awards would count the same treasure a second time
  watchArsLootXp();

  // A familiar's HP are added to its master's while they are together
  watchFamiliars();

  // Unidentified items show a plain picture until they are identified
  watchUnidentified();

  // Rations: keep each item's batches in step, and roll spoilage as the days go by
  Hooks.on("createItem", item => onItemChange(item, true));
  Hooks.on("updateItem", onItemChange);
  const spoilage = foundry.utils.debounce(() => checkSpoilage(party()), 500);
  Hooks.on("updateWorldTime", spoilage);
  spoilage();
  setUpWaterskins();
  // The first canvasReady fires before ready, so sync once now as well
  if (canvas.ready) syncTokenLights();
});
