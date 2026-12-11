/**
 * Offline checks for the treasure generator tables and the spell-scroll
 * resolution. Run with: node tools/verify-treasure.mjs
 */
import { TREASURE_TYPES, rollTreasureType, gemValue, jewelryValue } from "../scripts/rc-treasure.mjs";
import { resolveSpellScroll, spellScrollDescription } from "../scripts/spells.mjs";

let failures = 0;
const fail = (message) => { failures += 1; console.log(`FAIL ${message}`); };
const ok = (message) => console.log(`ok   ${message}`);

/* Every treasure type goes through both locations without throwing. */
let rolled = 0;
for (const type of Object.keys(TREASURE_TYPES)) {
  for (const location of ["auto", "lair", "carried"]) {
    const result = rollTreasureType({ type, location });
    if (!result) { fail(`${type}/${location} returned nothing`); continue; }
    rolled += 1;
    if (!result.coins || typeof result.coins !== "object") fail(`${type}/${location} has no coin cells`);
    for (const [coin, cell] of Object.entries(result.coins ?? {})) {
      if (cell && (!Number.isFinite(cell.amount) || cell.amount < 0)) fail(`${type}/${location} ${coin} amount ${cell.amount}`);
    }
  }
}
if (rolled !== Object.keys(TREASURE_TYPES).length * 3) fail(`expected 66 table results, got ${rolled}`);
else ok(`rolled every treasure type in all locations (${rolled})`);

/* Deterministic roll still respects the d100 chance. */
const greedy = () => 0.000001;
const stingy = () => 0.999999;
const rich = rollTreasureType({ type: "A", location: "lair" }, greedy);
const poor = rollTreasureType({ type: "A", location: "lair" }, stingy);
if (!rich?.coins?.gp?.found || !rich.coins.gp.amount) fail("A/lair should hit gold with a low d100");
else ok(`A/lair gold found with amount ${rich.coins.gp.amount}`);
if (poor?.coins?.gp?.found) fail("A/lair should miss gold with a high d100");
else ok("A/lair gold skipped when the chance roll fails");

/* Gems and jewelry use the average-level adjustment. */
const low = gemValue({ roll: 10, averageLevel: 1 });
const high = gemValue({ roll: 10, averageLevel: 20 });
if (low.adjusted !== 1) fail(`gem low level adjustment ${low.adjusted} != 1`);
if (high.adjusted !== 10) fail(`gem high level adjustment ${high.adjusted} != 10`);
const jewel = jewelryValue({ roll: 100, averageLevel: 20 });
if (!jewel.value) fail("jewelry roll 100 has no value");
else ok(`jewelry roll 100 -> ${jewel.value} gp`);

/* Spell scrolls pick a real spell from the (mocked) compendium. */
const docs = [
  { id: "s1", name: "Cure Light Wounds", system: { spellLevels: { cleric: 1 }, spellLists: ["cleric"], description: "Heals 1d6+1.", range: "Touch", duration: "Permanent", effect: "Any living creature" } },
  { id: "s2", name: "Fireball", system: { spellLevels: { "magic-user": 3 }, spellLists: ["magic-user"], description: "Burns everything.", range: "240'", duration: "Instant", effect: "20' radius" } }
];
globalThis.game = { packs: { get: () => ({ getDocuments: async () => docs }) } };
const scroll = { key: "scrolls", name: "Scroll", item: "Spell (see Spell Scrolls)", details: {} };
await resolveSpellScroll(scroll);
if (!/^Scroll of /.test(scroll.item)) fail(`scroll not named after a spell: ${scroll.item}`);
if (!scroll.details?.spell) fail("scroll has no spell details");
if (!spellScrollDescription(scroll).includes(scroll.details?.spell?.name ?? "?")) fail("scroll description misses the spell name");
else ok(`generic scroll resolved to "${scroll.item}" (level ${scroll.details.spell.level})`);

/* Non-spell scrolls are left alone. */
const protection = { key: "scrolls", name: "Scroll", item: "Protection from Undead" };
await resolveSpellScroll(protection);
if (protection.item !== "Protection from Undead") fail("protection scroll was rewritten");
else ok("protection scroll left unchanged");

process.exitCode = failures ? 1 : 0;
console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
