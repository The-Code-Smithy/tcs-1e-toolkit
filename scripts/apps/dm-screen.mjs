/* The DM screen: rules tables by topic, with a filter and a few roll widgets. */
import { MODULE, PATH, t } from "../config.mjs";
import { DATA, table } from "../data.mjs";
import { party } from "../party.mjs";
import { signed } from "../format.mjs";
import { hitDiceOf, morale, reaction, surprise, turnUndead } from "../rules/encounter.mjs";
import { inputValue } from "./forms.mjs";
import { viewSpells } from "./spells-view.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** A data table shaped for the template: header labels and display cells. */
function viewTable(ref) {
  const tbl = table(ref);
  if (!tbl) return null;
  const rows = tbl.rows.map(row => ({
    tone: row.tone ?? "",
    cells: tbl.columns.map(col => {
      const value = row[col.key];
      const shown = col.signed ? signed(value) : value;
      return `${shown ?? ""}${col.suffix && value !== undefined ? col.suffix : ""}`;
    })
  }));
  const text = [tbl.title, ...tbl.rows.flatMap(row => Object.values(row)), ...(tbl.notes ?? [])].join(" ").toLowerCase();
  return { ref, title: tbl.title, source: tbl.source, columns: tbl.columns, rows, notes: tbl.notes ?? [], text };
}

/** The party's thieves and assassins with their skill chances, and the column headings. */
function viewThieves(members) {
  const thieves = members.filter(member => member.thiefSkills);
  const columns = (thieves[0]?.thiefSkills ?? []).map(({ key }) => ({
    short: t(`Thieves.Short.${key}`), full: t(`Thieves.Full.${key}`)
  }));
  const rows = thieves.map(member => ({
    name: member.name,
    classLabel: member.classLabel,
    cells: member.thiefSkills.map(({ chance }) => (chance === null ? "—" : `${chance}%`))
  }));
  return { columns, rows };
}

export class DmScreenApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-screen`,
    classes: ["tcs1e", "tcs1e-screen"],
    window: { title: "TCS1E.Screen.Title", icon: "fa-solid fa-book-open", resizable: true },
    position: { width: 820, height: 760 },
    actions: {
      screenTab: DmScreenApp.#onTab,
      toggleSpell: DmScreenApp.#onToggleSpell,
      reaction: DmScreenApp.#onReaction,
      morale: DmScreenApp.#onMorale,
      moraleFromToken: DmScreenApp.#onMoraleToken,
      surprise: DmScreenApp.#onSurprise,
      turning: DmScreenApp.#onTurning
    }
  };

  static PARTS = {
    main: { template: `${PATH}/templates/screen/screen.hbs`, scrollable: [".tcs1e-screen-body"] }
  };

  tab = "combat";
  filter = "";
  /** Spells whose description is showing. */
  #openSpells = new Set();

  async _prepareContext() {
    const available = DATA.screen.tabs;
    const tabs = available.map(tab => ({ ...tab, active: tab.id === this.tab }));
    const searching = this.filter.trim().length > 0;
    const shownTabs = searching ? available : available.filter(tab => tab.id === this.tab);
    const refs = [...new Set(shownTabs.flatMap(tab => tab.tables ?? []))];
    const widgets = searching ? [] : (shownTabs[0]?.widgets ?? []);
    const members = party();
    return {
      tabs,
      filter: this.filter,
      searching,
      tables: refs.map(viewTable).filter(Boolean),
      spells: shownTabs.some(tab => tab.id === "spells") ? await viewSpells(canvas.scene, this.#openSpells) : null,
      widgets: Object.fromEntries(widgets.map(w => [w, true])),
      members,
      thieves: widgets.includes("thieves") ? viewThieves(members) : null,
      moraleRows: table("encounters.moraleModifiers").rows,
      undeadTypes: table("undead.turning").rows.map(r => ({ type: r.type, label: `${r.type}: ${r.example}` }))
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const input = this.element.querySelector("[name=filter]");
    input?.addEventListener("input", foundry.utils.debounce(event => {
      this.filter = event.target.value;
      this.render().then(() => {
        const box = this.element.querySelector("[name=filter]");
        box?.focus();
        box?.setSelectionRange(box.value.length, box.value.length);
      });
    }, 250));
    if (this.filter) this.#applyFilter();
  }

  /** Rebuild the Spells tab when the scene or its actors change; the other tabs don't depend on them. */
  refreshSpells() {
    if (this.rendered && this.tab === "spells") this.render();
  }

  /** Hide tables and spells whose text doesn't contain every filter word. */
  #applyFilter() {
    const words = this.filter.toLowerCase().split(/\s+/).filter(Boolean);
    for (const section of this.element.querySelectorAll("[data-text]")) {
      const text = section.dataset.text;
      section.hidden = !words.every(word => text.includes(word));
    }
    for (const level of this.element.querySelectorAll(".tcs1e-spell-level")) {
      level.hidden = !level.querySelector(".tcs1e-spell:not([hidden])");
    }
  }

  #value(name) {
    return inputValue(this.element.querySelector(`[name="${name}"]`));
  }

  static #onTab(event, target) {
    this.tab = target.dataset.tab;
    this.filter = "";
    return this.render();
  }

  static #onToggleSpell(event, target) {
    const { key } = target.dataset;
    if (!this.#openSpells.delete(key)) this.#openSpells.add(key);
    return this.render();
  }

  static #onReaction() {
    return reaction({ actorId: this.#value("speaker"), modifier: this.#value("reactionMod") });
  }

  static #onMorale() {
    const counts = Object.fromEntries(table("encounters.moraleModifiers").rows.map(row => [row.key, this.#value(`morale.${row.key}`)]));
    return morale({ hd: this.#value("moraleHd") || 1, adjust: this.#value("moraleAdjust"), counts });
  }

  /** Fill hit dice from the first controlled or targeted token. */
  static #onMoraleToken() {
    const token = canvas.tokens?.controlled[0] ?? [...game.user.targets][0];
    const hd = hitDiceOf(token?.actor);
    if (hd === null) return ui.notifications.warn(t("Morale.NoToken"));
    this.element.querySelector("[name=moraleHd]").value = hd;
  }

  static #onSurprise() {
    return surprise({
      members: party(),
      partyChance: this.#value("partySurprised") || 2,
      monsterChance: this.#value("monstersSurprised") || 2,
      monstersAlert: this.#value("monstersAlert")
    });
  }

  static #onTurning() {
    const paladin = this.#value("paladin");
    const level = this.#value("turnLevel") - (paladin ? 2 : 0);
    return turnUndead({ level, type: Number(this.#value("undeadType")), evil: this.#value("evil") });
  }
}
