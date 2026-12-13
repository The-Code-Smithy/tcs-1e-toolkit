/*
 * The Actor folders the GM points the Party window at, so it lists the campaign's people and not
 * every actor in the world: characters, hirable henchmen, and animals and familiars.
 */
import { getSetting, setSetting } from "./config.mjs";

export const FOLDER_KINDS = ["characters", "henchmen", "animals"];

export const folderChoice = kind => getSetting("folders")?.[kind] ?? "";

export const chooseFolder = (kind, id) => setSetting("folders", { ...getSetting("folders"), [kind]: id });

/** Actors in the chosen folder and its subfolders; every actor when no folder is chosen. */
export function actorsFor(kind) {
  const folder = game.folders.get(folderChoice(kind));
  if (!folder) return game.actors.contents;
  return [folder, ...folder.getSubfolders(true)].flatMap(f => f.contents);
}

/** Actor folders as select choices, named by their path: "NPC's › Hirable Henchmen". */
export const folderOptions = () => game.folders.filter(folder => folder.type === "Actor")
  .map(folder => ({ value: folder.id, label: [...folder.ancestors].reverse().map(f => f.name).concat(folder.name).join(" › ") }))
  .sort((a, b) => a.label.localeCompare(b.label));
