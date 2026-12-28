/* The GM's hunting, foraging and searching settings: chances, game, weights, times and daily limits. */
import { MODULE, PATH, setSetting, t } from "../config.mjs";
import { DATA } from "../data.mjs";
import { allChances, ANY_CLIMATE, GAME_SIZES, LIMITED, PARTY_LIMITED, SEARCHES } from "../rules/foraging/chances.mjs";
import { exportChances, importChances } from "../rules/foraging/transfer.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class ForageChancesApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE}-forage-chances`,
    tag: "form",
    classes: ["tcs1e", "tcs1e-forage-chances"],
    window: {
      title: "TCS1E.Forage.Chances.Title", icon: "fa-solid fa-seedling", resizable: true,
      controls: [
        { action: "exportChances", icon: "fa-solid fa-file-export", label: "TCS1E.Forage.Chances.Export" },
        { action: "importChances", icon: "fa-solid fa-file-import", label: "TCS1E.Forage.Chances.Import" }
      ]
    },
    position: { width: 720, height: 680 },
    form: { handler: ForageChancesApp.#onSave, closeOnSubmit: true },
    actions: {
      chancesTab: ForageChancesApp.#onTab,
      exportChances: () => exportChances(),
      importChances: async function () { if (await importChances()) this.render(); }
    }
  };

  static PARTS = {
    main: { template: `${PATH}/templates/forage/chances.hbs`, scrollable: [".tcs1e-chances-body"] }
  };

  tab = "water";

  async _prepareContext() {
    const saved = allChances();
    const { terrains } = DATA.config.compendium;
    const { climates, seasons } = DATA.config.weather;
    const seasonHeads = seasons.map(season => ({ label: t(`Terrain.Season.${season}`) }));
    const input = (name, value) => ({ name, value: value ?? "" });

    const sections = Object.entries(SEARCHES).map(([kind, search]) => {
      const table = saved[kind] ?? {};
      const groupFor = climate => ({
        label: search.byClimate ? t(`Terrain.Climate.${climate}`) : "",
        seasons: seasonHeads,
        rows: terrains.map(terrain => ({
          terrain,
          cells: seasons.map(season => {
            const path = `${kind}.${climate}.${terrain}.${season}`;
            const cell = table[climate]?.[terrain]?.[season] ?? {};
            return { find: input(`${path}.find`, cell.find), bad: search.bad ? input(`${path}.bad`, cell.bad) : null };
          })
        }))
      });
      return {
        kind,
        label: t(`Forage.Chances.${kind}`),
        hint: t(`Forage.Chances.${kind}Hint`),
        active: kind === this.tab,
        groups: search.byClimate ? climates.map(groupFor) : [groupFor(ANY_CLIMATE)],
        extras: kind === "food" ? {
          title: t("Forage.Chances.FoodMore"),
          hint: t("Forage.Chances.FoodMoreHint"),
          inputs: [
            { label: t("Forage.Chances.ProficientMeals"), ...input("food.proficient.meals", table.proficient?.meals) },
            { label: t("Forage.Chances.ProficientBad"), ...input("food.proficient.badModifier", table.proficient?.badModifier) },
            { label: t("Forage.Chances.KeepsDays"), ...input("food.keeping.keepsDays", table.keeping?.keepsDays) },
            { label: t("Forage.Chances.DailyChance"), ...input("food.keeping.dailyChance", table.keeping?.dailyChance) },
            { label: t("Forage.Chances.FoodWeight"), ...input("food.weight", table.weight), step: "any" }
          ]
        } : kind === "hunt" ? {
          title: t("Forage.Chances.Meat"),
          hint: t("Forage.Chances.MeatHint"),
          inputs: [{ label: t("Forage.Chances.MeatWeight"), ...input("hunt.meat.weight", table.meat?.weight), step: "any" }]
        } : null,
        sizes: kind === "hunt" ? GAME_SIZES.map(size => ({
          label: t(`Forage.Size.${size}`),
          chance: input(`hunt.size.${size}.chance`, table.size?.[size]?.chance),
          meals: input(`hunt.size.${size}.meals`, table.size?.[size]?.meals)
        })) : null,
        timing: [
          { label: t("Forage.Chances.Turns"), ...input(`time.${kind}`, saved.time?.[kind]) },
          ...(LIMITED.includes(kind) ? [{ label: t(PARTY_LIMITED.includes(kind) ? "Forage.Chances.LimitParty" : "Forage.Chances.Limit"), ...input(`limit.${kind}`, saved.limit?.[kind]) }] : [])
        ],
        modifiers: search.modifier
          ? climates.map(climate => ({ label: t(`Terrain.Climate.${climate}`), ...input(`${kind}.modifier.${climate}`, table.modifier?.[climate]) }))
          : null
      };
    });
    return { sections };
  }

  /** Switch tabs without drawing again, so nothing typed is lost. */
  static #onTab(event, target) {
    this.tab = target.dataset.tab;
    for (const el of this.element.querySelectorAll("[data-tab]")) el.classList.toggle("active", el.dataset.tab === this.tab);
  }

  static async #onSave(event, form, formData) {
    await setSetting("forageChances", foundry.utils.expandObject(formData.object));
  }
}
