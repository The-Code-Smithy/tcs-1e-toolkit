/* The GM's menu entries on a ration stack a character or a carrier holds (item sheet header menu). */
import { editCondition } from "./condition.mjs";
import { purify } from "./purify.mjs";
import { isRation, keepsFood } from "./rations.mjs";

const ENTRIES = [
  { icon: "fa-solid fa-scale-unbalanced", label: "TCS1E.Rations.ConditionMenu", action: "tcs1eFoodCondition", run: editCondition },
  { icon: "fa-solid fa-hand-sparkles", label: "TCS1E.Rations.PurifyMenu", action: "tcs1ePurify", run: purify }
];

/** getHeaderControlsItemSheetV2 hook. */
export function rationHeaderControls(app, controls) {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item) || !keepsFood(item.parent) || !isRation(item)) return;
  for (const { run, ...entry } of ENTRIES) controls.push({ ...entry, onClick: () => run(item) });
}
