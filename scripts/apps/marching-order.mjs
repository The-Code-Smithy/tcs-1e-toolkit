/*
 * Marching order on the party strip. The GM drags portraits into order, front to back, and the ARS
 * Party Tracker's list follows, so there is one order everywhere. How many walk abreast (1, 2 or 3)
 * groups the line into ranks; those marked away are in no rank.
 */
import { orderTracker } from "../ars-party.mjs";

/** How many can walk side by side. */
export const ABREAST = [1, 2, 3];

const MEMBER = ".tcs1e-member:not(.tcs1e-cart)";

/** Each member's rank, front to back, and whether they start it; those away have none. */
export function withRanks(members, abreast) {
  let placed = 0;
  return members.map(member => {
    if (member.away) return { ...member, rank: null, rankStart: false };
    const rank = Math.floor(placed / abreast) + 1;
    const rankStart = placed % abreast === 0;
    placed++;
    return { ...member, rank, rankStart };
  });
}

/** Let the strip's portraits be dragged into marching order. */
export function sortableMembers(strip) {
  if (!strip) return;
  let dragged = null;
  const members = () => [...strip.querySelectorAll(`:scope > ${MEMBER}`)];
  for (const figure of members()) {
    figure.draggable = true;
    figure.addEventListener("dragstart", event => {
      // A pet's picture on the portrait drags as itself
      if (event.target !== figure) return;
      dragged = figure;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", JSON.stringify({ type: "tcs1e-marching-order" }));
      figure.classList.add("tcs1e-dragging");
    });
    figure.addEventListener("dragend", () => {
      figure.classList.remove("tcs1e-dragging");
      if (dragged !== figure) return;
      dragged = null;
      orderTracker(members().map(el => el.dataset.id));
    });
  }
  // Caught before the strip's own drop handling (characters, animals and items dropped on it)
  strip.addEventListener("dragover", event => {
    if (!dragged) return;
    event.preventDefault();
    event.stopPropagation();
    const over = event.target.closest(MEMBER);
    if (!over || over === dragged) return;
    const box = over.getBoundingClientRect();
    const target = event.clientX > box.left + box.width / 2 ? over.nextElementSibling : over;
    if (target !== dragged && dragged.nextElementSibling !== target) strip.insertBefore(dragged, target);
  }, { capture: true });
  strip.addEventListener("drop", event => {
    if (!dragged) return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
}
