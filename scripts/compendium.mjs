/**
 * The BECMI system ships every magic item from RC Table 7 as a compendium
 * document with the correct mechanics (damage, AC, bonuses, talents).
 * Reusing those documents is far more accurate than rebuilding them by hand,
 * so the generator looks a roll up in the compendium first.
 */

const indexCache = new Map();

function norm(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 +,/'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripParenthetical(value) {
  return String(value ?? "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

/** Candidate compendium names for one roll, most specific first. */
export function nameCandidates(result) {
  const item = String(result?.item ?? "");
  const details = result?.details ?? {};
  const out = [];
  const push = (value) => {
    const text = String(value ?? "").trim();
    if (text && !out.some((existing) => norm(existing) === norm(text))) out.push(text);
  };
  const bare = stripParenthetical(item);

  switch (result?.key) {
    case "armor": {
      const armor = String(details.armor ?? "").replace(/\s*&\s*/g, " and ");
      const bonus = details.ac ?? "";
      const size = details.size ?? "";
      push(`Magic ${armor} ${bonus} (${size})`);
      push(`Magic ${armor} ${bonus}`);
      push(`${armor} ${bonus}`);
      push(armor);
      break;
    }
    case "scrolls":
      if (/^scroll of /i.test(bare)) push(bare);
      else push(`Scroll of ${bare}`);
      push(`Scroll of ${item}`);
      break;
    case "rings":
      push(`Ring of ${bare}`);
      break;
    default:
      push(bare);
      push(item);
      break;
  }
  return out;
}

function buildIndex(entries) {
  const byName = new Map();
  for (const entry of entries) {
    const key = norm(entry.name);
    if (!byName.has(key)) byName.set(key, entry);
  }
  return { byName, entries: [...entries] };
}

async function indexFor(pack) {
  const collection = pack.collection;
  if (!indexCache.has(collection)) {
    indexCache.set(collection, pack.getIndex().then((index) => buildIndex([...index])));
  }
  return indexCache.get(collection);
}

function packOrder(result) {
  const social = ["potions", "scrolls", "wands", "rings", "miscellaneous"];
  return social.includes(result?.key) ? ["treasure", "equipment"] : ["equipment", "treasure"];
}

export async function findCompendiumItem(result) {
  const candidates = nameCandidates(result);
  for (const packName of packOrder(result)) {
    const pack = game.packs?.get(`becmi.${packName}`);
    if (!pack) continue;
    const index = await indexFor(pack);
    for (const candidate of candidates) {
      const entry = index.byName.get(norm(candidate));
      if (entry) return { pack, entry };
    }
  }
  return null;
}

/** Clone a compendium item into the world, dropping source-only metadata. */
export async function copyCompendiumItem(hit) {
  const source = await hit.pack.getDocument(hit.entry._id);
  if (!source) return null;
  const data = source.toObject();
  delete data._id;
  delete data.folder;
  delete data.sort;
  delete data._stats;
  delete data.ownership;
  return Item.create(data);
}

export function clearCompendiumCache() {
  indexCache.clear();
}
