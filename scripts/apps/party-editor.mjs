/* Choose the party and link henchmen, animals and familiars to their masters. */
import { MODULE, PATH, t } from "../config.mjs";
import { acceptActorDrops } from "../drop.mjs";
import { baseParty, companionsOf, masterOf, partyActors, partySource, serves, setMaster } from "../party.mjs";
import { getState, updateState } from "../state.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class PartyEditorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-party`,
    classes: ["tcs1e", "tcs1e-party-editor"],
    window: { title: "TCS1E.Party.Choose", icon: "fa-solid fa-users-gear", resizable: true },
    position: { width: 520, height: 640 },
    actions: {
      removeCompanion: PartyEditorApp.#onRemoveCompanion,
      useDefault: PartyEditorApp.#onUseDefault,
      openSheet: (event, target) => game.actors.get(target.dataset.id)?.sheet.render(true),
      done: function () { return this.close(); }
    }
  };

  static PARTS = {
    main: { template: `${PATH}/templates/party/editor.hbs`, scrollable: [".tcs1e-party-rows"] }
  };

  search = "";

  async _prepareContext() {
    const source = partySource();
    const inParty = new Set(partyActors().map(actor => actor.id));
    const base = new Set(baseParty().map(actor => actor.id));
    const characters = game.actors.filter(actor => actor.type === "character")
      .sort((a, b) => Number(b.hasPlayerOwner) - Number(a.hasPlayerOwner) || a.name.localeCompare(b.name));

    // Anything that isn't already someone's companion can be added as one; names must be unique in the list
    const linked = new Set(game.actors.contents.flatMap(actor => companionsOf(actor).map(c => c.id)));
    const seenNames = new Map();
    const companionOptions = game.actors
      .filter(actor => actor.type !== "character" && !linked.has(actor.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(actor => {
        const count = (seenNames.get(actor.name) ?? 0) + 1;
        seenNames.set(actor.name, count);
        return { id: actor.id, label: count > 1 ? `${actor.name} (${count})` : actor.name };
      });
    this.companionOptions = companionOptions;

    const rows = characters.map(actor => {
      const master = masterOf(actor);
      const companions = companionsOf(actor).filter(c => c.type !== "character");
      return {
        id: actor.id,
        name: actor.name,
        img: actor.img,
        player: actor.hasPlayerOwner,
        inParty: inParty.has(actor.id),
        // A henchman travels with their master; untick the master instead
        followsMaster: inParty.has(actor.id) && !base.has(actor.id) && !!master && inParty.has(master.id),
        masterName: master?.name ?? "",
        henchman: !!actor.getFlag("world", "henchman"),
        masterId: master?.id ?? "",
        masters: characters
          .filter(other => other.id !== actor.id && !serves(other, actor))
          .map(other => ({ id: other.id, name: other.name, selected: other.id === master?.id })),
        companions: companions.map(c => ({ id: c.id, name: c.name, img: c.img })),
        search: [actor.name, master?.name, ...companions.map(c => c.name)].filter(Boolean).join(" ").toLowerCase()
      };
    });

    return {
      rows,
      search: this.search,
      companionOptions,
      sourceLabel: t(`Party.Source.${source}`),
      usingDefault: source !== "chosen"
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const html = this.element;
    const search = html.querySelector("[name=search]");
    search.addEventListener("input", event => {
      this.search = event.target.value;
      this.#applySearch();
    });
    this.#applySearch();

    // Drop an actor on a row to link it to that character, or anywhere else to add it to the party
    acceptActorDrops(html.querySelector(".tcs1e-party-editor-body"), {
      masterSelector: ".tcs1e-party-row",
      after: () => this.render()
    });

    for (const box of html.querySelectorAll("input[name=inParty]")) {
      box.addEventListener("change", event => this.#onToggle(event.target));
    }

    for (const select of html.querySelectorAll("select[name=master]")) {
      select.addEventListener("change", async event => {
        const actor = game.actors.get(event.target.closest("[data-id]").dataset.id);
        await setMaster(actor, game.actors.get(event.target.value) ?? null);
        this.render();
      });
    }

    for (const input of html.querySelectorAll("input[name=addCompanion]")) {
      input.addEventListener("change", async event => {
        const option = this.companionOptions.find(o => o.label === event.target.value.trim());
        if (!option) return;
        const master = game.actors.get(event.target.closest("[data-id]").dataset.id);
        await setMaster(game.actors.get(option.id), master);
        this.render();
      });
    }
  }

  /** Hide rows that don't match; the search also matches a row's companions and master. */
  #applySearch() {
    const text = this.search.trim().toLowerCase();
    for (const row of this.element.querySelectorAll(".tcs1e-party-row")) {
      row.hidden = !!text && !row.dataset.search.includes(text);
    }
  }

  async #onToggle(target) {
    const id = target.closest("[data-id]").dataset.id;
    const on = target.checked;
    // The first change starts from whatever the party is now, not from an empty list
    const start = partySource() === "chosen" ? getState().party : baseParty().map(actor => actor.id);
    await updateState(state => {
      const ids = new Set(start);
      if (on) ids.add(id);
      else ids.delete(id);
      state.party = [...ids];
    });
    this.render();
  }

  static async #onRemoveCompanion(event, target) {
    const companion = game.actors.get(target.dataset.id);
    if (companion) await setMaster(companion, null);
    this.render();
  }

  static async #onUseDefault() {
    await updateState(state => { state.party = []; });
    this.render();
  }
}
