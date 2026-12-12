/* Inputs, dropdowns and clicks shared by the module's windows. */

/** An input's value as the right type: a tick box gives true/false, a number box a number. */
export function inputValue(input) {
  if (!input) return undefined;
  if (input.type === "checkbox") return input.checked;
  if (input.type === "number") return Number(input.value) || 0;
  return input.value;
}

/**
 * Dropdown entries for Foundry's {{selectOptions}} helper.
 * @param {string[]} values
 * @param {(value: string) => string} [label]  Shown text; defaults to the value itself
 */
export const choices = (values, label = value => value) => values.map(value => ({ value, label: label(value) }));

/** Click action: open the sheet of the actor named in data-id. */
export const openSheet = (event, target) => game.actors.get(target.dataset.id)?.sheet.render(true);
