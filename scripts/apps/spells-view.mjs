/* The DM screen's Spells tab: the scene's spells shaped for the template, grouped by spell level. */
import { t } from "../config.mjs";
import { allowsSave, sceneSpells } from "../rules/spells.mjs";

const { TextEditor } = foundry.applications.ux;

const describe = spell => TextEditor.implementation.enrichHTML(spell.system.description ?? "", { secrets: true });

async function viewSpell({ key, spell, casters }, isOpen) {
  const { type, school, range, durationText, areaOfEffect, castingTime, save } = spell.system;
  return {
    key, type, range, castingTime, casters, isOpen,
    name: spell.name,
    img: spell.img,
    duration: durationText,
    area: areaOfEffect,
    save: save?.trim() || t("Spells.SaveBlank"),
    hasSave: allowsSave(save),
    description: isOpen ? await describe(spell) : "",
    text: [spell.name, type, school, save, areaOfEffect, ...casters.map(c => c.name)].join(" ").toLowerCase()
  };
}

/**
 * The Spells tab for a scene.
 * @param {Scene|null} scene
 * @param {Set<string>} open  Keys of the spells whose description is showing
 */
export async function viewSpells(scene, open) {
  const levels = new Map();
  for (const entry of await sceneSpells(scene)) {
    const { level } = entry.spell.system;
    if (!levels.has(level)) levels.set(level, { title: t("Spells.Level", { level }), spells: [] });
    levels.get(level).spells.push(await viewSpell(entry, open.has(entry.key)));
  }
  return { scene: scene?.name ?? "", levels: [...levels.values()] };
}
