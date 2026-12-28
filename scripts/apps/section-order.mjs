/*
 * The Command Palette's sections in the GM's own order. A section is dragged by its title bar, and
 * the order is kept on the user, so it follows them to any browser. Sections the saved order doesn't
 * know (new ones) keep their place after the known ones.
 */
import { MODULE } from "../config.mjs";

const FLAG = "sectionOrder";
const SECTION = "[data-section]";

const savedOrder = () => game.user.getFlag(MODULE, FLAG) ?? [];

const sectionsOf = grid => [...grid.querySelectorAll(`:scope > ${SECTION}`)];

/** Put the grid's sections in the saved order. */
export function applyOrder(grid) {
  const saved = savedOrder();
  const sections = sectionsOf(grid);
  const rank = section => {
    const at = saved.indexOf(section.dataset.section);
    return at === -1 ? saved.length + sections.indexOf(section) : at;
  };
  for (const section of [...sections].sort((a, b) => rank(a) - rank(b))) grid.append(section);
}

/** Back to the template's order. */
export const resetOrder = () => game.user.unsetFlag(MODULE, FLAG);

/** Let the grid's sections be dragged into a new order by their title bars. */
export function sortableSections(grid) {
  let dragged = null;
  for (const section of sectionsOf(grid)) {
    const handle = section.querySelector(":scope > h3");
    if (!handle) continue;
    handle.draggable = true;
    handle.addEventListener("dragstart", event => {
      dragged = section;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", section.dataset.section);
      section.classList.add("tcs1e-dragging");
    });
    handle.addEventListener("dragend", () => {
      section.classList.remove("tcs1e-dragging");
      if (!dragged) return;
      dragged = null;
      game.user.setFlag(MODULE, FLAG, sectionsOf(grid).map(s => s.dataset.section));
    });
    section.addEventListener("dragover", event => {
      if (!dragged || dragged === section) return;
      event.preventDefault();
      const box = section.getBoundingClientRect();
      const after = event.clientX > box.left + box.width / 2;
      const target = after ? section.nextElementSibling : section;
      if (target !== dragged && dragged.nextElementSibling !== target) grid.insertBefore(dragged, target);
    });
    section.addEventListener("drop", event => {
      if (dragged) event.preventDefault();
    });
  }
}
