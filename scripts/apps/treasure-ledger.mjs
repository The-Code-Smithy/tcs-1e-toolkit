/* The Treasure window: what was found but not yet brought back to safety, and what has been banked. */
import { MODULE, PATH } from "../config.mjs";
import { coinText } from "../rules/treasure/coins.mjs";
import { valueText } from "../rules/treasure/gem-value.mjs";
import { getLedger, removeFind, updateFind } from "../rules/treasure/ledger.mjs";
import { backToSafety } from "../rules/treasure/safety.mjs";
import { findCount, treasureView, when } from "../rules/treasure/view.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const findId = target => target.closest("[data-find]").dataset.find;

export class TreasureLedgerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-treasure`,
    classes: ["tcs1e", "tcs1e-treasure"],
    window: { title: "TCS1E.Treasure.Title", icon: "fa-solid fa-coins", resizable: true },
    position: { width: 720, height: 560 },
    actions: {
      toggleAway: TreasureLedgerApp.#onToggleAway,
      removeFind: (event, target) => removeFind(findId(target)),
      backToSafety: () => backToSafety()
    }
  };

  static PARTS = {
    main: { template: `${PATH}/templates/treasure/ledger.hbs`, scrollable: [".tcs1e-treasure-body"] }
  };

  async _prepareContext() {
    const { finds, banked } = getLedger();
    return {
      ...treasureView(),
      lootedFinds: findCount(finds.filter(f => f.looted).length),
      finds: finds.map(f => ({
        ...f,
        coinText: coinText(f.coins),
        stones: (f.stones ?? []).map(stone => ({
          label: `${stone.quantity > 1 ? `${stone.quantity} × ` : ""}${stone.name}, ${valueText(stone.gp)}`,
          working: stone.working.join("<br>")
        })),
        when: when(f.found),
        present: f.present.map(p => ({ ...p, shortName: p.name.split(" ")[0] }))
      })),
      banked: banked.map(b => ({
        gp: b.gp.toLocaleString(),
        count: findCount(b.finds.length),
        when: when(b.banked),
        shares: Object.entries(b.shares ?? {}).map(([id, xp]) => `${game.actors.get(id)?.name ?? "?"}: ${xp}`).join("<br>")
      }))
    };
  }

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    this.hook = Hooks.on("updateSetting", setting => { if (setting.key === `${MODULE}.treasure`) this.render(); });
  }

  _onClose(options) {
    super._onClose(options);
    Hooks.off("updateSetting", this.hook);
  }

  _onRender(context, options) {
    super._onRender(context, options);
    for (const box of this.element.querySelectorAll("input[name=looted]")) {
      box.addEventListener("change", () => updateFind(findId(box), find => { find.looted = box.checked; }));
    }
    for (const input of this.element.querySelectorAll("input[name=gp]")) {
      input.addEventListener("change", () => updateFind(findId(input), find => { find.gp = Math.max(0, Math.floor(Number(input.value) || 0)); }));
    }
  }

  /** Strike someone off a find (they weren't really there), or put them back. */
  static #onToggleAway(event, target) {
    return updateFind(findId(target), find => {
      const member = find.present.find(p => p.id === target.dataset.id);
      if (member) member.away = !member.away;
    });
  }
}
