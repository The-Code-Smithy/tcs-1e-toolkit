/* The GM's menu entries on a character's ration stack (item sheet header menu). */
import { editCondition } from "./condition.mjs";
import { purify } from "./purify.mjs";
import { isRation } from "./rations.mjs";

const ENTRIES = [
  { icon: "fa-solid fa-scale-unbalanced", label: "TCS1E.Rations.ConditionMenu", action: "tcs1eFoodCondition", run: editCondition },
  { icon: "fa-solid fa-hand-sparkles", label: "TCS1E.Rations.PurifyMenu", action: "tcs1ePurify", run: purify }
];

/** getHeaderControlsItemSheetV2 hook. */
export function rationHeaderControls(app, controls) {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item) || item.parent?.type !== "character" || !isRation(item)) return;
  for (const { run, ...entry } of ENTRIES) controls.push({ ...entry, onClick: () => run(item) });
}
