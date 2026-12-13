/*
 * The Party window: who is in the party (the ARS Party Tracker), their henchmen, animals and
 * familiars, and everyone else from the GM's character folder who could join.
 */
import { MODULE, PATH, t } from "../config.mjs";
import { acceptActorDrops } from "../drop.mjs";
import { chooseFolder, FOLDER_KINDS, folderChoice, folderOptions, actorsFor } from "../folders.mjs";
import { addToParty, dismiss, hire, release, removeFromParty } from "../membership.mjs";
import { companionsOf, masterOf, partyActors, setMaster } from "../party.mjs";
import { openSheet } from "./forms.mjs";
import { animalChoices, henchmanChoices } from "./party-choices.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** How far a henchman is indented under their master, per level of service. */
const INDENT = 26;

const searchText = (...names) => names.filter(Boolean).join(" ").toLowerCase();

/** Character portraits first by player, then by name. */
const playersFirst = (a, b) => Number(b.hasPlayerOwner) - Number(a.hasPlayerOwner) || a.name.localeCompare(b.name);

export class PartyEditorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-party`,
    classes: ["tcs1e", "tcs1e-party-editor"],
    window: { title: "TCS1E.Party.Choose", icon: "fa-solid fa-users-gear", resizable: true },
    position: { width: 560, height: 680 },
    actions: {
      removeCompanion: PartyEditorApp.#onRemoveCompanion,
      release: PartyEditorApp.#withActor(release),
      dismiss: PartyEditorApp.#withActor(dismiss),
      openSheet,
      done: function () { return this.close(); }
    }
  };

  static PARTS = {
    main: { template: `${PATH}/templates/party/editor.hbs`, scrollable: [".tcs1e-party-rows"] }
  };

  search = "";

  /** A row's actor, then re-draw. */
  static #withActor(change) {
    return async function (event, target) {
      const actor = game.actors.get(target.closest("[data-id]").dataset.id);
      if (actor) await change(actor);
      this.render();
    };
  }

  async _prepareContext() {
    const members = partyActors();
    const inParty = new Set(members.map(actor => actor.id));
    const depth = actor => {
      let n = 0;
      for (let master = masterOf(actor); master && inParty.has(master.id) && n < 10; master = masterOf(master)) n += 1;
      return n;
    };

    const memberRows = members.map(actor => {
      const master = masterOf(actor);
      const henchman = actor.type === "character" && !!master && inParty.has(master.id);
      const companions = companionsOf(actor).filter(c => c.type !== "character");
      return {
        id: actor.id,
        name: actor.name,
        img: actor.img,
        player: actor.hasPlayerOwner,
        henchman,
        masterName: master?.name ?? "",
        indent: depth(actor) * INDENT,
        hireChoices: henchman ? [] : henchmanChoices(actor),
        companions: companions.map(c => ({ id: c.id, name: c.name, img: c.img })),
        search: searchText(actor.name, master?.name, ...companions.map(c => c.name))
      };
    });

    const otherRows = actorsFor("characters")
      .filter(actor => actor.type === "character" && !inParty.has(actor.id))
      .sort(playersFirst)
      .map(actor => ({ id: actor.id, name: actor.name, img: actor.img, player: actor.hasPlayerOwner, search: searchText(actor.name) }));

    this.animalChoices = animalChoices();
    return {
      search: this.search,
      folders: FOLDER_KINDS.map(kind => ({ kind, label: t(`Party.Folder.${kind}`), value: folderChoice(kind) })),
      folderChoices: folderOptions(),
      memberRows,
      otherRows,
      animalChoices: this.animalChoices
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const html = this.element;
    const on = (selector, handler) => html.querySelectorAll(selector).forEach(el => el.addEventListener("change", async event => {
      const actor = game.actors.get(event.target.closest("[data-id]")?.dataset.id);
      await handler(event.target, actor);
      this.render();
    }));

    html.querySelector("[name=search]").addEventListener("input", event => {
      this.search = event.target.value;
      this.#applySearch();
    });
    this.#applySearch();

    // A character dropped anywhere joins the party; an animal dropped on a row goes with that character
    acceptActorDrops(html.querySelector(".tcs1e-party-editor-body"), {
      masterSelector: ".tcs1e-party-row[data-member]",
      after: () => this.render()
    });

    on("select[name=folder]", select => chooseFolder(select.dataset.kind, select.value));
    on("input[name=inParty]", (box, actor) => (box.checked ? addToParty(actor) : removeFromParty(actor)));
    on("select[name=hire]", (select, master) => {
      const henchman = game.actors.get(select.value);
      return henchman ? hire(master, henchman) : null;
    });
    on("input[name=addCompanion]", (input, master) => {
      const choice = this.animalChoices.find(c => c.label === input.value.trim());
      return choice ? hire(master, game.actors.get(choice.value)) : null;
    });
  }

  /** Hide rows that don't match; the search also matches a row's companions and master. */
  #applySearch() {
    const text = this.search.trim().toLowerCase();
    for (const row of this.element.querySelectorAll(".tcs1e-party-row")) {
      row.hidden = !!text && !row.dataset.search.includes(text);
    }
  }

  static async #onRemoveCompanion(event, target) {
    const companion = game.actors.get(target.dataset.id);
    if (companion) await setMaster(companion, null);
    this.render();
  }
}
