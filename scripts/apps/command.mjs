/* The GM's command dashboard. */
import { advance, clockLabel, undo } from "../clock.mjs";
import { MODULE, PATH, t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { party } from "../party.mjs";
import { dress, findSecret, hearNoise, openDoor, randomMember, readDressing, track } from "../rules/checks.mjs";
import { reaction, surprise } from "../rules/encounter.mjs";
import { lightSource, lightView, refuel, removeSource, toggleSource } from "../rules/lights.mjs";
import { eat, rationView } from "../rules/rations.mjs";
import { check, rollEncounter } from "../rules/wandering.mjs";
import { getState, updateState } from "../state.mjs";
import { osricAvailable } from "../tables.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const ENCUMBRANCE_TONE = { unencumbered: "good", light: "good", moderate: "warn", heavy: "bad", severe: "bad", max: "bad" };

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
      eat: () => eat(party()),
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
      openScreen: () => game.modules.get(MODULE).api.openScreen()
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
      rations: rationView(members),
      wandering: {
        ...wandering,
        nextCheck,
        dungeonLevel: state.dungeonLevel,
        osric: osricAvailable(),
        tables: game.tables.map(tbl => ({ uuid: tbl.uuid, name: tbl.name, selected: tbl.uuid === wandering.tableUuid }))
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
  }

  #onField(event) {
    const input = event.currentTarget;
    const field = input.dataset.field;
    const value = input.type === "checkbox" ? input.checked
      : input.type === "number" ? Number(input.value) || 0
        : input.value;
    updateState(state => {
      foundry.utils.setProperty(state, field, value);
      if (field === "wandering.tableUuid") state.wandering.source = value ? "table" : "matrix";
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

  static #onSurprise() {
    return surprise({
      members: party(),
      partyChance: this.#ui("partySurprised") || 2,
      monsterChance: this.#ui("monstersSurprised") || 2,
      monstersAlert: !!this.#ui("monstersAlert")
    });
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

  /** Choose who is in the party. Nobody ticked means "player characters on the scene". */
  static async #onEditParty() {
    const chosen = new Set(getState().party);
    const rows = game.actors.filter(a => a.type === "character")
      .sort((a, b) => Number(b.hasPlayerOwner) - Number(a.hasPlayerOwner) || a.name.localeCompare(b.name))
      .map(a => `<label class="tcs1e-party-pick"><input type="checkbox" name="ids" value="${a.id}" ${chosen.has(a.id) ? "checked" : ""}> <img src="${a.img}" alt=""> ${foundry.utils.escapeHTML(a.name)}${a.hasPlayerOwner ? "" : ` <small>(${t("Party.NoPlayer")})</small>`}</label>`)
      .join("");
    const ids = await foundry.applications.api.DialogV2.prompt({
      window: { title: t("Party.Choose") },
      content: `<p class="tcs1e-hint">${t("Party.ChooseHint")}</p><div class="tcs1e-party-list">${rows}</div>`,
      ok: { label: t("Party.Save"), callback: (ev, button) => [...button.form.elements.ids].filter(i => i.checked).map(i => i.value) }
    }).catch(() => null);
    if (ids) await updateState(state => { state.party = ids; });
  }

  static #onRandom() {
    const state = getState();
    const all = party();
    const ids = state.picks.random?.length ? state.picks.random : all.map(m => m.id);
    return randomMember(all.filter(m => ids.includes(m.id)));
  }
}
