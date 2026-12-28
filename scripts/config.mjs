export const MODULE = "tcs-1e-toolkit";
export const PATH = `modules/${MODULE}`;

export const t = (key, data) => (data
  ? game.i18n.format(`TCS1E.${key}`, data)
  : game.i18n.localize(`TCS1E.${key}`));

export const getSetting = key => game.settings.get(MODULE, key);
export const setSetting = (key, value) => game.settings.set(MODULE, key, value);

/** @param {object} handlers  onChange callbacks: { refresh } re-renders open windows. */
export function registerSettings({ refresh }) {
  const define = (key, data) => game.settings.register(MODULE, key, {
    name: `TCS1E.Settings.${key}.name`,
    hint: `TCS1E.Settings.${key}.hint`,
    scope: "world",
    config: true,
    ...data
  });

  define("tokenLight", { type: Boolean, default: true });
  define("consumeItems", { type: Boolean, default: true });
  define("secretRolls", { type: Boolean, default: true });
  define("longRestHours", {
    type: Number, default: 1, range: { min: 1, max: 24, step: 1 }
  });

  // Hidden: the Actor folders the Party window lists people from ("" = every actor)
  game.settings.register(MODULE, "folders", {
    scope: "world", config: false, type: Object, default: { characters: "", henchmen: "", animals: "" }, onChange: refresh
  });

  // Hidden: world time of the campaign's first day (empty until the GM picks one; dates before the
  // calendar's year zero are below 0)
  game.settings.register(MODULE, "campaignStart", {
    scope: "world", config: false, type: new foundry.data.fields.NumberField({ nullable: true, initial: null }), onChange: refresh
  });

  // Hidden: the GM's foraging chances (rules/foraging/chances.mjs); none ship with the module
  game.settings.register(MODULE, "forageChances", {
    scope: "world", config: false, type: Object, default: {}, onChange: refresh
  });

  // Hidden: the treasure ledger (coins found, and what has been brought back to safety)
  game.settings.register(MODULE, "treasure", {
    scope: "world", config: false, type: Object, default: {}, onChange: refresh
  });

  // Hidden: whether the dashboard's log is showing, remembered on this browser
  game.settings.register(MODULE, "logOpen", {
    scope: "client", config: false, type: Boolean, default: true, onChange: refresh
  });

  // Hidden: dashboard state, kept by the GM
  game.settings.register(MODULE, "state", {
    scope: "world", config: false, type: Object, default: {}, onChange: refresh
  });
}
