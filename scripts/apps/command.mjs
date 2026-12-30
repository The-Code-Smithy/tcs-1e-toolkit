/* The GM's command dashboard. */
import { campaignView } from "../campaign-day.mjs";
import { advance, clockLabel, undo } from "../clock.mjs";
import { getSetting, MODULE, PATH, setSetting, t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { acceptActorDrops } from "../drop.mjs";
import { removeFromParty } from "../membership.mjs";
import { party, wholeParty } from "../party.mjs";
import { chooseCampaignStart } from "./campaign-start.mjs";
import { choices, inputValue, openSheet } from "./forms.mjs";
import { memberMenu } from "./member-menu.mjs";
import { PartyEditorApp } from "./party-editor.mjs";
import { applyOrder, resetOrder, sortableSections } from "./section-order.mjs";
import { ABREAST, sortableMembers, withRanks } from "./marching-order.mjs";
import { surpriseFor, watchNow } from "../rules/watch.mjs";
import { TreasureLedgerApp } from "./treasure-ledger.mjs";
import { ForageChancesApp } from "./forage-chances.mjs";
import { treasureView } from "../rules/treasure/view.mjs";
import { carriersWith, leaveParty } from "../rules/carriers/carrier.mjs";
import { encumbranceRows, mounted, stripView, withLoad } from "../rules/carriers/view.mjs";
import { backToSafety } from "../rules/treasure/safety.mjs";
import { findSecret, hearNoise, openDoor, randomMember, track } from "../rules/checks.mjs";
import { loadBar } from "../rules/encumbrance.mjs";
import { reaction, surprise, surpriseChances, surpriseRange } from "../rules/encounter.mjs";
import { lightSource, lightView, refuel, removeSource, toggleSource } from "../rules/lights.mjs";
import { convertToMeals, eat } from "../rules/provisions/meals.mjs";
import { discardSpoiled } from "../rules/provisions/spoilage.mjs";
import { rationView } from "../rules/provisions/view.mjs";
import { refill } from "../rules/provisions/water.mjs";
import { check, isNight, rollEncounter, wanderingMode } from "../rules/wandering.mjs";
import { encounterTerrain } from "../rules/terrain.mjs";
import { TASKS, TASK_ICONS, canSearchHere, resolveTasks, tasksOf } from "../rules/foraging/resolve.mjs";
import { terrainChoices, weatherView } from "./weather-view.mjs";
import { getState, updateState } from "../state.mjs";
import { noticesView, settleNotice } from "../notices.mjs";
import { osricAvailable } from "../tables.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const ENCUMBRANCE_TONE = { unencumbered: "good", light: "good", moderate: "warn", heavy: "bad", severe: "bad", max: "bad" };

/** The Foraging panel: the terrain list only (the extra OSRIC tables have no foraging), and each character's task. */
function forageView(state, members) {
  const terrainOk = canSearchHere(state);
  const tasks = tasksOf(state);
  const taskChoices = choices(["", ...TASKS], kind => (kind ? t(`Forage.Task.${kind}`) : t("Forage.Task.none")));
  return {
    terrains: terrainChoices(), terrainOk, blank: terrainOk ? undefined : "—",
    members: members.map(member => ({ ...member, task: tasks[member.id] ?? "", icon: TASK_ICONS[tasks[member.id]] ?? null })),
    taskChoices,
    anyTask: members.some(member => TASKS.includes(tasks[member.id]))
  };
}

/** Indoors or outdoors for the Surprise panel: chosen, or following the Wandering Monsters "Where". */
function surpriseWhere(state) {
  const choice = state.ui.where ?? "auto";
  const followed = state.wandering.mode === "wilderness" ? "outdoors" : "indoors";
  const where = choice === "auto" ? followed : choice;
  const placeLabel = place => (place === "outdoors" ? t("Surprise.Where.outdoorsIn", { terrain: state.wandering.terrain }) : t("Surprise.Where.indoors"));
  return {
    outdoors: where === "outdoors",
    whereOptions: choices(["auto", "indoors", "outdoors"],
      value => (value === "auto" ? t("Surprise.Where.auto", { now: placeLabel(followed) }) : t(`Surprise.Where.${value}`)))
  };
}

/**
 * Party members picked for a group of buttons (checks, random pick, notes). An empty pick means
 * everyone, except for checks, where nobody is picked until the GM chooses.
 */
function pickedIds(state, group, members) {
  const ids = state.picks[group];
  if (Array.isArray(ids) && ids.length) return ids.filter(id => members.some(m => m.id === id));
  return group === "checks" ? [] : members.map(m => m.id);
}

export class CommandApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-command`,
    classes: ["tcs1e", "tcs1e-command"],
    window: {
      title: "TCS1E.Command.Title", icon: "fa-solid fa-chess-rook", resizable: true,
      controls: [{ action: "resetSections", icon: "fa-solid fa-arrow-rotate-left", label: "TCS1E.Command.ResetSections" }]
    },
    position: { width: 1120, height: 860 },
    actions: {
      advance: CommandApp.#onAdvance,
      undo: () => undo(),
      rest: () => advance(1, { rest: true }),
      eat: () => eat(party(), 1),
      eatDay: () => eat(party(), DATA.config.provisions.mealsPerDay),
      refill: () => refill(party()),
      discardSpoiled: () => discardSpoiled(party()),
      convertRations: CommandApp.#onConvertRations,
      rationsConverted: () => updateState(state => { state.rationsInMeals = true; }),
      wanderingCheck: () => check(),
      wanderingEncounter: () => rollEncounter(),
      light: CommandApp.#onLight,
      toggleLight: (event, target) => toggleSource(target.dataset.light),
      removeLight: (event, target) => removeSource(target.dataset.light),
      refuel: (event, target) => refuel(target.dataset.light),
      pick: CommandApp.#onPick,
      reaction: CommandApp.#onReaction,
      surprise: CommandApp.#onSurprise,
      hearNoise: CommandApp.#onCheck,
      openDoor: CommandApp.#onCheck,
      findSecret: CommandApp.#onCheck,
      track: CommandApp.#onCheck,
      randomPc: CommandApp.#onRandom,
      editParty: CommandApp.#onEditParty,
      openSheet,
      campaignStart: () => chooseCampaignStart(),
      openTreasure: () => {
        CommandApp.treasure ??= new TreasureLedgerApp();
        return CommandApp.treasure.render({ force: true });
      },
      backToSafety: () => backToSafety(),
      resolveTasks: () => resolveTasks(),
      forageChances: () => {
        CommandApp.forageChances ??= new ForageChancesApp();
        return CommandApp.forageChances.render({ force: true });
      },
      clearLog: () => updateState(state => { state.log = []; }),
      toggleLog: () => setSetting("logOpen", !getSetting("logOpen")),
      openScreen: () => game.modules.get(MODULE).api.openScreen(),
      removeCart: (event, target) => {
        const actor = game.actors.get(target.closest("[data-id]")?.dataset.id);
        return actor ? leaveParty(actor) : null;
      },
      removeMember: (event, target) => {
        const actor = game.actors.get(target.closest("[data-id]")?.dataset.id);
        return actor ? removeFromParty(actor) : null;
      },
      noticeChoice: (event, target) => settleNotice(target.closest("[data-notice]").dataset.notice, target.dataset.choice),
      dismissNotice: (event, target) => settleNotice(target.closest("[data-notice]").dataset.notice, null),
      resetSections: async function () { await resetOrder(); return this.render(); },
      toggleWatch: () => updateState(state => {
        state.watch.on = !state.watch.on;
        state.watch.start = state.watch.on ? game.time.worldTime : null;
      }),
      abreast: (event, target) => updateState(state => { state.ui.abreast = Number(target.dataset.n); }),
      surpriseAuto: (event, target) => updateState(state => { state.ui[target.dataset.key] = "auto"; })
    }
  };

  static PARTS = {
    main: { template: `${PATH}/templates/command/command.hbs`, scrollable: [".tcs1e-scroll", ".tcs1e-log-list"] }
  };

  async _prepareContext() {
    const state = getState();
    const members = party();
    const chips = (group, ids) => members.map(m => ({ ...m, group, on: ids.includes(m.id) }));

    const checkIds = pickedIds(state, "checks", members);
    const randomIds = pickedIds(state, "random", members);
    const noteIds = pickedIds(state, "notes", members);
    const speaker = members.find(m => m.id === state.picks.reaction) ?? members[0] ?? null;

    // Pack animals and carts with the party slow it down too; an overloaded one, or a cart with nothing
    // hitched to it, stops it. Someone riding goes at their mount's pace.
    const carriers = carriersWith(members);
    const walkers = mounted(members, carriers);
    const movers = [...walkers.filter(m => m.moveFeet > 0 || m.riding), ...carriers.filter(c => c.baseFeet > 0 || c.pulled)];
    const slowest = movers.reduce((min, m) => (!min || m.moveFeet < min.moveFeet ? m : min), null);
    const strip = stripView(wholeParty());
    const watch = watchNow(state.watch, members);
    const onWatch = new Set(watch?.current.map(member => member.id) ?? []);
    const spotting = surpriseFor(state.watch, members);
    const restEvery = DATA.config.rest.every;
    const wandering = state.wandering;
    const nextCheck = wandering.every > 0 ? wandering.every - (state.turn % wandering.every) : null;
    const mode = wanderingMode(wandering);

    return {
      clock: clockLabel(),
      campaign: campaignView(),
      treasure: treasureView(),
      state,
      terrains: terrainChoices({ extras: true }),
      weather: weatherView(state),
      forage: forageView(state, members),
      encounterTable: encounterTerrain(state),
      canUndo: !!state.undo,
      // The strip shows those marked away too, greyed out; the panels leave them out. It is in
      // marching order, grouped into ranks by how many walk abreast.
      strip: withRanks(strip.members, state.ui.abreast).map(member => ({ ...member, onWatch: onWatch.has(member.id) })),
      watch: { ...state.watch, now: watch, unset: state.watch.on && !watch },
      abreast: ABREAST.map(n => ({ n, active: n === state.ui.abreast })),
      carts: strip.carts,
      rest: {
        since: state.sinceRest,
        every: restEvery,
        pips: Array.from({ length: restEvery }, (_, i) => ({ on: i < state.sinceRest, over: state.sinceRest > restEvery })),
        overdue: state.sinceRest > restEvery
      },
      rations: { ...rationView(members), inMeals: !!state.rationsInMeals },
      notices: noticesView(),
      surprise: {
        ...surpriseChances({ ui: state.ui, lights: state.lights, members: spotting.members }),
        watchers: spotting.asleep.length ? spotting.members.map(member => member.shortName).join(", ") : null,
        get now() { return t("Surprise.Now", { party: surpriseRange(this.party), monsters: surpriseRange(this.monsters) }); },
        lightManual: typeof state.ui.light === "boolean",
        scoutManual: typeof state.ui.scout === "boolean",
        rangers: members.filter(m => m.classes.some(cls => cls.key === "ranger")).map(m => m.shortName).join(", "),
        ...surpriseWhere(state)
      },
      wandering: {
        ...wandering,
        nextCheck,
        dungeonLevel: state.dungeonLevel,
        osric: osricAvailable(),
        mode,
        [mode]: true,
        modes: choices(["dungeon", "wilderness", "urban", "table"], value => t(`Wandering.Mode.${value}`)),
        rule: t(`Wandering.Rule.${mode}`),
        everyHours: wandering.every >= 6 && wandering.every % 6 === 0 ? wandering.every / 6 : null,
        urbanTime: wandering.urbanTime ?? "auto",
        urbanTimes: choices(["auto", "day", "night"], value => (value === "auto"
          ? t("Wandering.Time.auto", { now: t(isNight({ urbanTime: "auto" }) ? "Wandering.Time.night" : "Wandering.Time.day").toLowerCase() })
          : t(`Wandering.Time.${value}`))),
        // Only world tables are listed here; the OSRIC tables are rolled straight from the compendium
        tables: game.tables.contents
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(tbl => ({ value: tbl.uuid, label: tbl.name }))
      },
      movement: {
        party: slowest?.moveFeet ?? 0,
        slowest,
        rows: [
          ...walkers.map(m => ({ ...m, familiar: m.moveFeet * 5, slowest: m.id === slowest?.id })),
          ...carriers.map(c => ({ ...withLoad(c), carrier: true, slowest: c.id === slowest?.id }))
        ]
      },
      encumbrance: [...members.map(m => ({
        ...m,
        band: m.encumbrance ? t(`Encumbrance.${m.encumbrance}`) : "-",
        tone: ENCUMBRANCE_TONE[m.encumbrance] ?? "none",
        carried: Math.round(m.carried),
        ...loadBar(m.carried, m.loadLimits)
      })), ...encumbranceRows(carriers)],
      lights: lightView(members),
      lightKinds: Object.entries(DATA.config.lights).map(([key, def]) => ({ key, ...def })),
      reaction: { speaker, chips: chips("reaction", speaker ? [speaker.id] : []) },
      checks: {
        chips: chips("checks", checkIds),
        any: checkIds.length > 0,
        hasTracker: members.some(m => checkIds.includes(m.id) && m.tracking)
      },
      random: {
        chips: chips("random", randomIds),
        picked: state.randomPc ? members.find(m => m.id === state.randomPc.actorId) : null,
        pickedAt: state.randomPc ? clockLabel(state.randomPc.worldTime).time : null
      },
      notes: {
        chips: chips("notes", noteIds),
        members: members.filter(m => noteIds.includes(m.id) && m.notes.length)
      },
      logOpen: getSetting("logOpen"),
      log: state.log.map(entry => ({ ...entry, time: clockLabel(entry.worldTime).time }))
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    // Inputs save straight into the state
    for (const input of this.element.querySelectorAll("[data-field]")) {
      input.addEventListener("change", event => this.#onField(event));
    }
    // A character dropped on the strip joins the party; an animal dropped on a portrait goes with that character
    const strip = this.element.querySelector(".tcs1e-party");
    acceptActorDrops(strip, {
      masterSelector: ".tcs1e-member:not(.tcs1e-cart)",
      strip: true,
      after: () => CommandApp.partyEditor?.rendered && CommandApp.partyEditor.render()
    });
    memberMenu(strip);
    sortableMembers(strip);
    // The sections in the GM's own order, dragged by their title bars
    const grid = this.element.querySelector(".tcs1e-grid");
    applyOrder(grid);
    sortableSections(grid);
  }

  #onField(event) {
    const input = event.currentTarget;
    const field = input.dataset.field;
    const value = inputValue(input);
    updateState(state => {
      foundry.utils.setProperty(state, field, value);
      // Each place has its own OSRIC check rate; switching resets chance, die and interval to it
      if (field === "wandering.mode") Object.assign(state.wandering, foundry.utils.deepClone(DATA.config.wandering[value] ?? {}));
      delete state.wandering._source;
    });
  }

  /** Read a dashboard input (they are also saved in state.ui). */
  #ui(name) {
    return inputValue(this.element.querySelector(`[data-field="ui.${name}"]`));
  }

  #members(group) {
    const ids = getState().picks[group] ?? [];
    return party().filter(m => ids.includes(m.id));
  }

  static #onAdvance(event, target) {
    return advance(Number(target.dataset.turns) || 1);
  }

  static async #onLight(event, target) {
    const { actor: actorId, kind } = target.dataset;
    const def = DATA.config.lights[kind];
    let turns = def.turns;
    if (def.askTurns) {
      turns = await foundry.applications.api.DialogV2.prompt({
        window: { title: t("Lights.SpellTitle") },
        content: `<label>${t("Lights.SpellTurns")} <input type="number" name="turns" value="${def.turns}" min="1" autofocus></label>`,
        ok: { callback: (ev, button) => Number(button.form.elements.turns.value) || def.turns }
      }).catch(() => null);
      if (!turns) return;
    }
    return lightSource(actorId, kind, turns);
  }

  static #onPick(event, target) {
    const { group, id } = target.dataset;
    return updateState(state => {
      if (group === "reaction") {
        state.picks.reaction = id;
        return;
      }
      const current = pickedIds(state, group, party());
      state.picks[group] = current.includes(id) ? current.filter(x => x !== id) : [...current, id];
    });
  }

  static #onReaction() {
    const members = party();
    const speaker = getState().picks.reaction ?? members[0]?.id;
    return reaction({ actorId: speaker, modifier: this.#ui("reactionMod") ?? 0 });
  }

  static async #onConvertRations() {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: t("Rations.ConvertTitle") },
      content: `<p>${t("Rations.ConvertAsk", { n: DATA.config.provisions.mealsPerDay })}</p>`
    });
    if (ok) await convertToMeals();
  }

  static async #onSurprise() {
    const partyRoll = Number(this.#ui("partyRoll")) || 0;
    const state = getState();
    // While the watch is on, those on watch face it and everyone else is asleep
    const { members, asleep } = surpriseFor(state.watch, party());
    const chances = surpriseChances({ ui: state.ui, lights: state.lights, members });
    await surprise({
      members,
      asleep,
      partyChance: chances.party,
      monsterChance: chances.monsters,
      monstersAlert: chances.on.alert,
      partyRoll,
      notes: chances.notes,
      where: { outdoors: surpriseWhere(state).outdoors, terrain: encounterTerrain(state), noisy: chances.on.noisy }
    });
    // A typed roll is used once
    if (partyRoll) await updateState(state => { state.ui.partyRoll = 0; });
  }

  static async #onCheck(event, target) {
    const members = this.#members("checks");
    if (!members.length) return ui.notifications.warn(t("Checks.PickSomeone"));
    const state = getState();
    switch (target.dataset.action) {
      case "hearNoise": return hearNoise(members);
      case "openDoor": return openDoor(members);
      case "track": return track(members, { outdoors: !!this.#ui("trackOutdoors") });
      case "findSecret":
        await findSecret(members, { concealed: state.concealed });
        if (state.searchTakesTurn) await advance(1);
    }
  }

  /** Choose who is in the party and who works for whom. */
  static #onEditParty() {
    CommandApp.partyEditor ??= new PartyEditorApp();
    return CommandApp.partyEditor.render({ force: true });
  }

  static #onRandom() {
    const members = party();
    const ids = pickedIds(getState(), "random", members);
    return randomMember(members.filter(m => ids.includes(m.id)));
  }
}
