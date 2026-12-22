/*
 * The XP Ledger: all experience waiting for Back to safety, in one place. ARS's own awards (monsters
 * and the like), treasure found but not yet brought home, magic items and looted gear, and what has
 * been banked.
 */
import { MODULE, PATH, t } from "../config.mjs";
import { ARS_AWARDS, arsAwardsView } from "../rules/treasure/ars-awards.mjs";
import { coinText } from "../rules/treasure/coins.mjs";
import { valueText } from "../rules/treasure/gem-value.mjs";
import { getLedger, removeFind, updateFind } from "../rules/treasure/ledger.mjs";
import { keepGear, sellGear } from "../rules/treasure/gear.mjs";
import { ignore, sell } from "../rules/treasure/magic-xp.mjs";
import { backToSafety } from "../rules/treasure/safety.mjs";
import { findCount, gearView, magicView, treasureView, when } from "../rules/treasure/view.mjs";
import { addWhoWasThere } from "./who-was-there.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const findId = target => target.closest("[data-find]").dataset.find;

/** The item a magic item or gear row is about. */
const rowItem = target => {
  const row = target.closest("[data-item]");
  return game.actors.get(row.dataset.actor)?.items.get(row.dataset.item);
};

/** Run this on the row's item, if it is still there. */
const onRowItem = action => (event, target) => {
  const item = rowItem(target);
  return item && action(item);
};

/**
 * Sold for gold: ask the price, which is shared like coins at the next Back to safety.
 * @param {Function} record  (item, gp) => records the sale
 * @param {string} intro     Language key for what selling it means
 */
const sellAction = (record, intro) => onRowItem(async item => {
  const gp = await foundry.applications.api.DialogV2.prompt({
    window: { title: t("Treasure.SellTitle", { item: item.name }), icon: "fa-solid fa-scale-balanced" },
    content: `<p>${t(intro)}</p><div class="form-group"><label>${t("Treasure.Price")}</label><input type="number" name="gp" min="0" step="1" autofocus></div>`,
    ok: { label: t("Treasure.Sell"), callback: (ev, button) => button.form.elements.gp.valueAsNumber },
    rejectClose: false
  });
  if (Number.isFinite(gp) && gp >= 0) await record(item, Math.floor(gp));
});

const ITEM_HOOKS = ["createItem", "updateItem", "deleteItem"];

export class TreasureLedgerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-treasure`,
    classes: ["tcs1e", "tcs1e-treasure"],
    window: { title: "TCS1E.Treasure.Title", icon: "fa-solid fa-coins", resizable: true },
    position: { width: 720, height: 560 },
    actions: {
      toggleAway: TreasureLedgerApp.#onToggleAway,
      addThere: TreasureLedgerApp.#onAddThere,
      removeFind: (event, target) => removeFind(findId(target)),
      sellMagic: sellAction(sell, "MagicXp.SellIntro"),
      ignoreMagic: onRowItem(ignore),
      sellGear: sellAction(sellGear, "Gear.SellIntro"),
      keepGear: onRowItem(keepGear),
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
      awards: arsAwardsView(),
      magic: magicView(),
      gear: gearView(),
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
    // The ledger, and ARS's awards (it adds one when a monster is defeated, and empties them when granted)
    const watched = [`${MODULE}.treasure`, ARS_AWARDS];
    this.hook = Hooks.on("updateSetting", setting => { if (watched.includes(setting.key)) this.render(); });
    // Magic items live on the characters, so a change to any item may change the list
    const refresh = foundry.utils.debounce(() => this.render(), 200);
    this.itemHooks = ITEM_HOOKS.map(hook => [hook, Hooks.on(hook, refresh)]);
  }

  _onClose(options) {
    super._onClose(options);
    Hooks.off("updateSetting", this.hook);
    for (const [hook, id] of this.itemHooks ?? []) Hooks.off(hook, id);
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

  static #onAddThere(event, target) {
    const find = getLedger().finds.find(f => f.id === findId(target));
    return find && addWhoWasThere(find);
  }

  /** Strike someone off a find (they weren't really there), or put them back. */
  static #onToggleAway(event, target) {
    return updateFind(findId(target), find => {
      const member = find.present.find(p => p.id === target.dataset.id);
      if (member) member.away = !member.away;
    });
  }
}
