/**
 * "Scroll of Spell (see Spell Scrolls)" is the one magic item the RC tables
 * leave open: the scroll holds a real spell. This module draws that spell from
 * the BECMI Spell compendium so the generated scroll has actual contents.
 */

let spellCache = null;

/** Weights by spell level: low-level spells are far more common on scrolls. */
const LEVEL_WEIGHTS = { 1: 6, 2: 5, 3: 4, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 };

const LIST_LABELS = {
  cleric: "Cleric",
  "magic-user": "Magic-User",
  elf: "Elf",
  dwarf: "Dwarf",
  halfling: "Halfling"
};

function spellLevel(doc) {
  const levels = doc?.system?.spellLevels ?? {};
  const values = Object.values(levels).filter((value) => Number.isFinite(Number(value)));
  if (values.length) return Math.min(...values.map(Number));
  const direct = Number(doc?.system?.spellLevel);
  return Number.isFinite(direct) && direct > 0 ? direct : null;
}

function spellLists(doc) {
  const lists = doc?.system?.spellLists ?? [];
  return [...new Set(lists)].map((list) => LIST_LABELS[list] ?? list);
}

async function loadSpells() {
  if (spellCache) return spellCache;
  const pack = game.packs?.get("becmi.spells");
  if (!pack) return [];
  try {
    const docs = await pack.getDocuments();
    spellCache = docs
      .map((doc) => ({
        id: doc.id,
        name: doc.name,
        level: spellLevel(doc),
        lists: spellLists(doc),
        description: doc.system?.description ?? "",
        range: doc.system?.range ?? "",
        duration: doc.system?.duration ?? "",
        effect: doc.system?.effect ?? ""
      }))
      .filter((spell) => spell.level && spell.name);
  } catch (error) {
    console.warn("BECMI Item Generator | could not read the spell compendium", error);
    spellCache = [];
  }
  return spellCache;
}

function weightedLevel() {
  const entries = Object.entries(LEVEL_WEIGHTS);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = Math.random() * total;
  for (const [level, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return Number(level);
  }
  return 1;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

export function isSpellScroll(result) {
  return result?.key === "scrolls" && (Boolean(result?.details?.spell) || /see spell scrolls/i.test(String(result?.item ?? "")));
}

/**
 * Replace a generic spell scroll with a concrete spell. Returns the same
 * result object; when no spell compendium is available it stays generic.
 */
export async function resolveSpellScroll(result) {
  if (!isSpellScroll(result) || result?.details?.spell) return result;
  const spells = await loadSpells();
  if (!spells.length) return result;

  const level = weightedLevel();
  let pool = spells.filter((spell) => spell.level === level);
  if (!pool.length) pool = spells;
  const spell = pool[Math.floor(Math.random() * pool.length)];
  if (!spell) return result;

  const listText = spell.lists.length ? ` (${spell.lists.join("/")})` : "";
  result.item = `Scroll of ${spell.name}`;
  result.details = {
    ...(result.details ?? {}),
    spell: {
      name: spell.name,
      level: spell.level,
      lists: spell.lists,
      description: spell.description,
      range: spell.range,
      duration: spell.duration,
      effect: spell.effect
    }
  };
  result.spellLabel = `${spell.name} - level ${spell.level}${listText}`;
  return result;
}

/** HTML description used when the scroll has no compendium counterpart. */
export function spellScrollDescription(result) {
  const spell = result?.details?.spell;
  if (!spell) return "";
  const listText = spell.lists.length ? ` (${spell.lists.join("/")})` : "";
  const stats = [spell.range ? `Range: ${spell.range}` : "", spell.duration ? `Duration: ${spell.duration}` : "", spell.effect ? `Effect: ${spell.effect}` : ""]
    .filter(Boolean).join("; ");
  return [
    `<p><strong>${escapeHtml(spell.name)}</strong> - level ${spell.level}${escapeHtml(listText)}</p>`,
    stats ? `<p>${escapeHtml(stats)}</p>` : "",
    spell.description ? `<p>${escapeHtml(spell.description)}</p>` : "",
    "<p>Read to activate; the scroll is then consumed.</p>"
  ].join("");
}

export function clearSpellCache() {
  spellCache = null;
}
