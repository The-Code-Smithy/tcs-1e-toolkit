/* The GM's command dashboard. */
import { advance, clockLabel, undo } from "../clock.mjs";
import { MODULE, PATH, t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { acceptActorDrops, removeFromParty } from "../drop.mjs";
import { party } from "../party.mjs";
import { PartyEditorApp } from "./party-editor.mjs";
import { dress, findSecret, hearNoise, openDoor, randomMember, readDressing, track } from "../rules/checks.mjs";
import { reaction, surprise, surpriseChances, surpriseRange } from "../rules/encounter.mjs";
import { lightSource, lightView, refuel, removeSource, toggleSource } from "../rules/lights.mjs";
import { convertToMeals, discardSpoiled, eat, rationView, refill } from "../rules/rations.mjs";
import { check, isNight, rollEncounter, wanderingMode } from "../rules/wandering.mjs";
import { getState, updateState } from "../state.mjs";
import { osricAvailable } from "../tables.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const ENCUMBRANCE_TONE = { unencumbered: "good", light: "good", moderate: "warn", heavy: "bad", severe: "bad", max: "bad" };

/** Indoors or outdoors for the Surprise panel: chosen, or following the Wandering Monsters "Where". */
function surpriseWhere(state) {
  const choice = state.ui.where ?? "auto";
  const followed = state.wandering.mode === "wilderness" ? "outdoors" : "indoors";
  const where = choice === "auto" ? followed : choice;
  const label = place => (place === "outdoors" ? t("Surprise.Where.outdoorsIn", { terrain: state.wandering.terrain }) : t("Surprise.Where.indoors"));
  return {
    outdoors: where === "outdoors",
    whereOptions: [
      { value: "auto", label: t("Surprise.Where.auto", { now: label(followed) }), selected: choice === "auto" },
      { value: "indoors", label: t("Surprise.Where.indoors"), selected: choice === "indoors" },
      { value: "outdoors", label: t("Surprise.Where.outdoors"), selected: choice === "outdoors" }
    ],
    terrains: DATA.config.compendium.terrains.map(name => ({ name, selected: name === state.wandering.terrain }))
  };
}

export class CommandApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-command`,
    classes: ["tcs1e", "tcs1e-command"],
    window: { title: "TCS1E.Command.Title", icon: "fa-solid fa-chess-rook", resizable: true },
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
      dress: (event, target) => dress([target.dataset.key]),
      fullRoom: () => dress(DATA.config.compendium.fullRoom),
      readDressing: () => readDressing(getState().dressing),
      editParty: CommandApp.#onEditParty,
      openSheet: (event, target) => game.actors.get(target.dataset.id)?.sheet.render(true),
      clearLog: () => updateState(state => { state.log = []; }),
      openScreen: () => game.modules.get(MODULE).api.openScreen(),
      removeMember: (event, target) => {
        const actor = game.actors.get(target.closest("[data-id]")?.dataset.id);
        return actor ? removeFromParty(actor) : null;
      },
      surpriseAuto: (event, target) => updateState(state => { state.ui[target.dataset.key] = "auto"; })
    }
  };

  static PARTS = {
    main: { template: `${PATH}/templates/command/command.hbs`, scrollable: [".tcs1e-scroll", ".tcs1e-log-list"] }
  };

  async _prepareContext() {
    const state = getState();
    const members = party();
    const picked = (group, fallback = members.map(m => m.id)) => {
      const ids = state.picks[group];
      return Array.isArray(ids) && ids.length ? ids.filter(id => members.some(m => m.id === id)) : fallback;
    };
    const chips = (group, ids) => members.map(m => ({ ...m, group, on: ids.includes(m.id) }));

    const checkIds = picked("checks", []);
    const randomIds = picked("random");
    const noteIds = picked("notes");
    const speaker = members.find(m => m.id === state.picks.reaction) ?? members[0] ?? null;

    const slowest = members.filter(m => m.moveFeet > 0).reduce((min, m) => (!min || m.moveFeet < min.moveFeet ? m : min), null);
    const restEvery = DATA.config.rest.every;
    const wandering = state.wandering;
    const nextCheck = wandering.every > 0 ? wandering.every - (state.turn % wandering.every) : null;
    const mode = wanderingMode(wandering);
    const option = (value, label) => ({ value, label, selected: value === mode });

    return {
      clock: clockLabel(),
      state,
      canUndo: !!state.undo,
      members,
      rest: {
        since: state.sinceRest,
        every: restEvery,
        pips: Array.from({ length: restEvery }, (_, i) => ({ on: i < state.sinceRest, over: state.sinceRest > restEvery })),
        overdue: state.sinceRest > restEvery
      },
      rations: { ...rationView(members), inMeals: !!state.rationsInMeals },
      surprise: {
        ...surpriseChances({ ui: state.ui, lights: state.lights, members }),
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
        modes: [
          option("dungeon", t("Wandering.Mode.dungeon")),
          option("wilderness", t("Wandering.Mode.wilderness")),
          option("urban", t("Wandering.Mode.urban")),
          option("table", t("Wandering.Mode.table"))
        ],
        rule: t(`Wandering.Rule.${mode}`),
        everyHours: wandering.every >= 6 && wandering.every % 6 === 0 ? wandering.every / 6 : null,
        terrains: DATA.config.compendium.terrains.map(name => ({ name, selected: name === wandering.terrain })),
        urbanTimes: ["auto", "day", "night"].map(value => ({
          value,
          selected: value === (wandering.urbanTime ?? "auto"),
          label: value === "auto"
            ? t("Wandering.Time.auto", { now: t(isNight({ urbanTime: "auto" }) ? "Wandering.Time.night" : "Wandering.Time.day").toLowerCase() })
            : t(`Wandering.Time.${value}`)
        })),
        // Only world tables are listed here; the OSRIC tables are rolled straight from the compendium
        tables: game.tables.contents
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(tbl => ({ uuid: tbl.uuid, name: tbl.name, selected: tbl.uuid === wandering.tableUuid }))
      },
      movement: {
        party: slowest?.moveFeet ?? 0,
        slowest,
        rows: members.map(m => ({ ...m, familiar: m.moveFeet * 5, slowest: m.id === slowest?.id }))
      },
      encumbrance: members.map(m => ({
        ...m,
        band: m.encumbrance ? t(`Encumbrance.${m.encumbrance}`) : "-",
        tone: ENCUMBRANCE_TONE[m.encumbrance] ?? "none",
        carried: Math.round(m.carried),
        pct: Math.clamp(Math.round((m.carried / 150) * 100), 0, 100)
      })),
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
      dressing: {
        current: state.dressing,
        osric: osricAvailable(),
        keys: Object.keys(DATA.config.compendium.dressing).map(key => ({ key, label: t(`Dressing.${key}`) }))
      },
      notes: {
        chips: chips("notes", noteIds),
        members: members.filter(m => noteIds.includes(m.id) && m.notes.length)
      },
      log: state.log.map(entry => ({ ...entry, time: clockLabel(entry.worldTime).time }))
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    // Inputs save straight into the state
    for (const input of this.element.querySelectorAll("[data-field]")) {
      input.addEventListener("change", event => this.#onField(event));
    }
    // Drop an actor on a portrait to link it to that character, or anywhere else on the strip to add it
    acceptActorDrops(this.element.querySelector(".tcs1e-party"), {
      masterSelector: ".tcs1e-member",
      after: () => CommandApp.partyEditor?.rendered && CommandApp.partyEditor.render()
    });
  }

  #onField(event) {
    const input = event.currentTarget;
    const field = input.dataset.field;
    const value = input.type === "checkbox" ? input.checked
      : input.type === "number" ? Number(input.value) || 0
        : input.value;
    updateState(state => {
      foundry.utils.setProperty(state, field, value);
      // Each place has its own OSRIC check rate; switching resets chance, die and interval to it
      if (field === "wandering.mode") Object.assign(state.wandering, foundry.utils.deepClone(DATA.config.wandering[value] ?? {}));
      delete state.wandering._source;
    });
  }

  /** Read a dashboard input (they are also saved in state.ui). */
  #ui(name) {
    const input = this.element.querySelector(`[data-field="ui.${name}"]`);
    if (!input) return undefined;
    return input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) || 0 : input.value;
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
      const all = party().map(m => m.id);
      const current = Array.isArray(state.picks[group]) && state.picks[group].length
        ? state.picks[group]
        : group === "checks" ? [] : all;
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
    const members = party();
    const chances = surpriseChances({ ui: state.ui, lights: state.lights, members });
    await surprise({
      members,
      partyChance: chances.party,
      monsterChance: chances.monsters,
      monstersAlert: chances.on.alert,
      partyRoll,
      notes: chances.notes,
      where: { outdoors: surpriseWhere(state).outdoors, terrain: state.wandering.terrain, noisy: chances.on.noisy }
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
    const state = getState();
    const all = party();
    const ids = state.picks.random?.length ? state.picks.random : all.map(m => m.id);
    return randomMember(all.filter(m => ids.includes(m.id)));
  }
}
