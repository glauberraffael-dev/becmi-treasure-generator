/** Base mechanical values from the Rules Cyclopedia equipment lists. */

const ARMOR_AC = Object.freeze({
  "leather armor": 7,
  "scale mail": 6,
  "chain mail": 5,
  "banded mail": 4,
  "plate mail": 3,
  "suit armor": 0
});

/** [matcher, damage, hands, weaponType, range, rate] */
const WEAPON_PROFILES = Object.freeze([
  [/^sword, ?short/, "1d6", 1, "melee", 0, 1],
  [/^sword, ?bastard/, "1d6+1", 1, "melee", 0, 1],
  [/^sword, ?two-handed/, "1d10", 2, "melee", 0, 1],
  [/^sword, ?normal/, "1d8", 1, "melee", 0, 1],
  [/^sword\b/, "1d8", 1, "melee", 0, 1],
  [/^axe, ?battle/, "1d8", 2, "melee", 0, 1],
  [/^axe, ?hand/, "1d6", 1, "melee", 10, 1],
  [/^hammer, ?throwing/, "1d4", 1, "melee", 10, 1],
  [/^hammer, ?war/, "1d6", 1, "melee", 0, 1],
  [/^dagger/, "1d4", 1, "melee", 10, 1],
  [/^mace/, "1d6", 1, "melee", 0, 1],
  [/^polearm|^poleaxe/, "1d10", 2, "melee", 0, 1],
  [/^spear/, "1d6", 1, "melee", 20, 1],
  [/^halberd|^pike|lance/, "1d10", 2, "melee", 0, 1],
  [/^staff/, "1d6", 2, "melee", 0, 1],
  [/^trident/, "1d6", 1, "melee", 10, 1],
  [/^whip|^bola/, "1d2", 1, "melee", 0, 1],
  [/^blowgun/, "Nil", 1, "missile", 10, 1],
  [/^bow, ?long/, "1d6", 2, "missile", 70, 1],
  [/^bow, ?short/, "1d6", 2, "missile", 50, 1],
  [/^crossbow, ?heavy/, "2d4", 2, "missile", 80, 1],
  [/^crossbow, ?light/, "1d6", 2, "missile", 60, 1],
  [/^sling/, "1d4", 1, "missile", 40, 1],
  [/^arrow|^quarrel/, "1d6", 1, "missile", 0, 1],
  [/^shield, ?horned/, "1d2", 1, "melee", 0, 1],
  [/^shield, ?knife/, "1d4+1", 1, "melee", 0, 1],
  [/^shield, ?sword/, "1d4+2", 1, "melee", 0, 1],
  [/^shield, ?tusked/, "1d4+1", 2, "melee", 0, 1]
]);

export function parseBonus(text) {
  const match = String(text ?? "").match(/\+\s*(\d+)/);
  return match ? Number(match[1]) : 0;
}

export function weaponProfile(name) {
  const value = String(name ?? "").toLowerCase().replace(/^(magic|human|dwarf|elf|halfling|giant)\s+/, "").trim();
  for (const [matcher, damage, hands, weaponType, range, rate] of WEAPON_PROFILES) {
    if (matcher.test(value)) return { damage, hands, weaponType, range, rate };
  }
  return { damage: "1d6", hands: 1, weaponType: "melee", range: 0, rate: 1 };
}

/**
 * Base AC for a magic armor roll, matching the BECMI data model: `ac` holds the
 * base armor AC and `acBonus` holds the magic bonus. Combined suits
 * ("Chain & shield") add the shield's -1 on top of the body armor.
 */
export function armorBaseAc(armorName) {
  const value = String(armorName ?? "").toLowerCase().replace(/\s*&\s*/g, " and ").trim();
  const soleShield = /^shields?$/.test(value);
  const shielded = soleShield || /\bshield\b/.test(value);
  const body = value.replace(/\s*(and|with)\s*(a\s+)?shield\b/, "").trim();
  const key = Object.keys(ARMOR_AC).find((name) => body.startsWith(name.split(" ")[0])) ?? "chain mail";
  const base = soleShield ? 0 : ARMOR_AC[key];
  return base + (shielded ? -1 : 0);
}

export function isMissileProfile(profile) {
  return profile?.weaponType === "missile";
}
