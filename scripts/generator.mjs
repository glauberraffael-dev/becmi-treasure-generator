import { rollTreasureType, rollMagicItem, gemValue, jewelryValue, TREASURE_TYPES } from "./rc-treasure.mjs";
import { findCompendiumItem, copyCompendiumItem, clearCompendiumCache } from "./compendium.mjs";
import { parseBonus, weaponProfile, armorBaseAc } from "./item-data.mjs";
import { resolveSpellScroll, spellScrollDescription, isSpellScroll, clearSpellCache } from "./spells.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const MODULE_ID = "becmi-treasure-generator";
const WEAPON_KEYS = ["swords", "miscWeapons", "missiles"];
const COINS = ["pp", "gp", "ep", "sp", "cp"];

function esc(v){ return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }
const localize = (key, data) => game.i18n.format(`BECMI_TG.${key}`, data);

function whisperTargets(){
  return game.settings?.get?.(MODULE_ID, "whisperGm") ? ChatMessage.getWhisperRecipients("GM") : undefined;
}

function magicDetail(m){
  const details = m?.details ?? {};
  return [details.special, details.possibleTalent ? `Talent: ${details.possibleTalent}` : "", details.spell ? `Spell: ${details.spell.name}` : ""]
    .filter(Boolean).join(" | ");
}

function formatResult(r){
  if(!r) return localize("none");
  const lines=[`Type ${r.type} (${r.location})`];
  for (const [coin,v] of Object.entries(r.coins||{})) if (v?.found) lines.push(`${coin.toUpperCase()}: ${v.amount} (${v.recipe}, d100 ${v.roll}/${v.chance})`);
  if (r.gems?.found) lines.push(`Gems: ${r.gems.amount} (${r.gems.recipe})`);
  if (r.jewelry?.found) lines.push(`Jewelry: ${r.jewelry.amount} (${r.jewelry.recipe})`);
  if (r.special?.found) lines.push(`Special: ${r.special.amount} (${r.special.recipe})`);
  if (r.magic?.found) lines.push(`Magic: ${r.magic.amount} (${r.magic.recipe})`);
  if (r.averageGp) lines.push(`Average GP: ${r.averageGp}`);
  return lines.join("\n");
}

export function coinAmounts(result){
  const out = {};
  for (const coin of COINS) {
    const cell = result?.coins?.[coin];
    if (cell?.found && Number(cell.amount) > 0) out[coin] = Number(cell.amount);
  }
  return out;
}

function selectedActor(){
  const token = canvas?.tokens?.controlled?.[0];
  if (token?.actor) return token.actor;
  if (game.user?.character) return game.user.character;
  return null;
}

export async function giveCoinsToActor(actor, coins){
  if (!actor || !coins) return false;
  const updates = {};
  for (const [coin, amount] of Object.entries(coins)) {
    if (!amount) continue;
    updates[`system.gold.${coin}`] = Number(actor.system?.gold?.[coin] ?? 0) + Number(amount);
  }
  if (!Object.keys(updates).length) return false;
  await actor.update(updates);
  return true;
}

function fallbackMagicData(m){
  const name = m?.item ?? "Magic item";
  const bonus = parseBonus(name);
  const detail = magicDetail(m);
  const scrollText = isSpellScroll(m) ? spellScrollDescription(m) : "";
  const description = `<p><strong>${esc(m?.name ?? "")}</strong>: ${esc(name)}</p>${detail ? `<p>${esc(detail)}</p>` : ""}${scrollText}`;
  const common = { source: "Rules Cyclopedia", notes: "Generated" };
  if (isSpellScroll(m)) {
    return { name, type: "equipment", system: { ...common, description, treasureType: "Scrolls", quantity: 1, value: 0, cost: "", weight: 0 } };
  }
  if (m?.key === "armor") {
    const armorType = m?.details?.armor ?? "";
    return { name, type: "armor", system: { ...common, description, ac: armorBaseAc(armorType), acBonus: bonus, armorType, cost: "", weight: 0 } };
  }
  if (WEAPON_KEYS.includes(m?.key)) {
    const profile = weaponProfile(name);
    return { name, type: "weapon", system: { ...common, description, damage: profile.damage, damageBonus: 0, attackBonus: 0, magicBonus: bonus, hands: profile.hands, weaponType: profile.weaponType, range: profile.range, rate: profile.rate, cost: "", weight: 0 } };
  }
  return { name, type: "treasure", system: { ...common, description, treasureType: m?.name ?? "", value: 0 } };
}

/**
 * Build every document for a generated hoard: coins, gems, jewelry and the
 * real magic items (cloned from the compendium when possible).
 */
export async function createTreasureDocuments(state = {}){
  const result = state.result;
  if (!result) return [];
  const docs = [];
  for (const [coin, v] of Object.entries(result.coins || {})) {
    if (!v?.found || !v.amount) continue;
    docs.push({ name: `${v.amount} ${coin.toUpperCase()}`, type: "treasure", system: { treasureType: "Coins", value: 0, description: `<p>${coin.toUpperCase()}: ${v.amount}</p>`, source: "Rules Cyclopedia" } });
  }
  for (const g of (state.gems || [])) docs.push({ name: `Gem (${g.value ?? "special"} gp)`, type: "treasure", system: { treasureType: "Gem", value: g.value ?? 0, description: `<p>${esc(g.examples)}</p>`, source: "Rules Cyclopedia" } });
  for (const j of (state.jewelry || [])) docs.push({ name: `Jewelry (${j.value} gp)`, type: "treasure", system: { treasureType: "Jewelry", value: j.value, description: `<p>${j.enc} cn</p>`, source: "Rules Cyclopedia" } });
  for (const m of (state.magicItems || [])) {
    let doc = null;
    const hit = await findCompendiumItem(m);
    if (hit) doc = await copyCompendiumItem(hit);
    if (!doc) doc = await Item.create(fallbackMagicData(m));
    if (doc) docs.push(doc);
  }
  return docs;
}

export async function handleTreasureChatAction(action, payload = {}){
  if (action === "create") {
    const created = await createTreasureDocuments(payload);
    ui.notifications.info(localize("created", { count: created.length }));
    return;
  }
  if (action === "coins") {
    const actor = selectedActor();
    if (!actor) { ui.notifications.warn(localize("noActor")); return; }
    const applied = await giveCoinsToActor(actor, payload.coins ?? coinAmounts(payload.result));
    if (applied) ui.notifications.info(localize("coinsGiven", { name: actor.name }));
    else ui.notifications.warn(localize("noCoins"));
  }
}

class BecmiTreasureGeneratorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id:"becmi-treasure-generator",
    classes:["becmi-gen-app"],
    window:{ title:"BECMI_TG.title", resizable:true },
    position:{ width:660, height:"auto" },
    actions:{ generate: BecmiTreasureGeneratorApp.#generate, post: BecmiTreasureGeneratorApp.#post, create: BecmiTreasureGeneratorApp.#create, coins: BecmiTreasureGeneratorApp.#coins }
  };
  static PARTS = { main:{ template:"modules/becmi-treasure-generator/templates/generator.hbs" } };

  constructor(options={}){
    super(options);
    this._state = { type:"A", location:"auto", averageLevel:9, result:null, text:"", magicItems:[], gems:[], jewelry:[] };
  }

  async _prepareContext(){
    return {
      ...this._state,
      types: Object.keys(TREASURE_TYPES).map(t=>({key:t, label:t, selected:t===this._state.type})),
      locations: ["auto","lair","carried"].map(l=>({key:l, label:game.i18n.localize(`BECMI_TG.${l}`), selected:l===this._state.location})),
      hasHoards: Boolean(this._state.result)
    };
  }

  _onRender(context, options){
    super._onRender(context, options);
    for (const el of this.element.querySelectorAll("[name]")) {
      el.addEventListener("change", () => {
        const v = el.type==="number" ? Number(el.value) : el.value;
        this._state[el.name] = v;
      });
    }
  }

  static async #generate(){
    const r = rollTreasureType({ type:this._state.type, location:this._state.location });
    this._state.result = r;
    this._state.magicItems = [];
    if (r?.magic?.found) {
      for (let i=0;i<Math.min(r.magic.count,20);i++) {
        const magic = rollMagicItem({});
        if (!magic) continue;
        await resolveSpellScroll(magic);
        this._state.magicItems.push(magic);
      }
    }
    this._state.gems = [];
    if (r?.gems?.found) for (let i=0;i<Math.min(r.gems.amount,50);i++) this._state.gems.push(gemValue({averageLevel:this._state.averageLevel}));
    this._state.jewelry = [];
    if (r?.jewelry?.found) for (let i=0;i<Math.min(r.jewelry.amount,50);i++) this._state.jewelry.push(jewelryValue({averageLevel:this._state.averageLevel}));
    let text = formatResult(r);
    if (this._state.magicItems.length) text += "\nMagic items:\n" + this._state.magicItems.map((m,i)=>`  ${i+1}. ${m?.name}: ${m?.item}${magicDetail(m)?` (${magicDetail(m)})`:""}`).join("\n");
    if (this._state.gems.length) text += "\nGems:\n" + this._state.gems.map((g,i)=>`  ${i+1}. ${g.value??"special"} gp (${g.examples})`).join("\n");
    if (this._state.jewelry.length) text += "\nJewelry:\n" + this._state.jewelry.map((j,i)=>`  ${i+1}. ${j.value} gp (${j.enc} cn)`).join("\n");
    this._state.text = text;
    this.render({ force: true });
  }

  static async #post(){
    if (!this._state.result) await this.constructor.#generate.call(this);
    const r=this._state.result;
    if (!r) return;
    const rows = formatResult(r).split("\n").map(line=>`<p>${esc(line)}</p>`).join("");
    let html = `<div class="becmi-gen-card"><h3>${esc(game.i18n.localize("BECMI_TG.title"))} - ${esc(r.type)}</h3>${rows}`;
    if (this._state.magicItems?.length) html += `<p><strong>Magic</strong><br>${this._state.magicItems.map(m=>esc(`${m?.name}: ${m?.item}${magicDetail(m)?` (${magicDetail(m)})`:""}`)).join("<br>")}</p>`;
    const coins = coinAmounts(r);
    const buttons = [
      `<button type="button" data-becmi-kind="treasure" data-becmi-action="create">${esc(localize("createItems"))}</button>`,
      Object.keys(coins).length ? `<button type="button" data-becmi-kind="treasure" data-becmi-action="coins">${esc(localize("giveCoins"))}</button>` : ""
    ].filter(Boolean).join("");
    html += `<p class="becmi-gen-chat-actions">${buttons}</p></div>`;
    await ChatMessage.create({
      content: html,
      speaker: ChatMessage.getSpeaker(),
      whisper: whisperTargets(),
      flags: { becmiGenerators: { kind: "treasure", payload: {
        result: r, gems: this._state.gems, jewelry: this._state.jewelry,
        magicItems: this._state.magicItems, coins
      } } }
    });
  }

  static async #create(){
    if (!this._state.result) await this.constructor.#generate.call(this);
    const created = await createTreasureDocuments(this._state);
    ui.notifications.info(localize("created", { count: created.length }));
    if (created.length) {
      this._state.text += `\n${localize("created", { count: created.length })}`;
      this.render({ force: true });
    }
  }

  static async #coins(){
    if (!this._state.result) await this.constructor.#generate.call(this);
    const actor = selectedActor();
    if (!actor) {
      this._state.text += `\n${localize("noActor")}`;
      this.render({ force: true });
      ui.notifications.warn(localize("noActor"));
      return;
    }
    const applied = await giveCoinsToActor(actor, coinAmounts(this._state.result));
    if (applied) ui.notifications.info(localize("coinsGiven", { name: actor.name }));
    else ui.notifications.warn(localize("noCoins"));
  }
}

export function registerTreasureGenerator(){
  game.becmiGenerators ??= {};
  game.becmiGenerators.treasure = {
    open: (options = {}) => {
      const app = new BecmiTreasureGeneratorApp();
      if (options?.type) app._state.type = String(options.type).toUpperCase();
      if (options?.location) app._state.location = String(options.location);
      if (options?.averageLevel) app._state.averageLevel = Number(options.averageLevel) || 9;
      return app.render({ force: true });
    },
    roll: rollTreasureType,
    create: createTreasureDocuments,
    handleChatAction: handleTreasureChatAction
  };
}

export function registerTreasureSettings(){
  game.settings.register(MODULE_ID, "whisperGm", {
    name: "BECMI_TG.settings.whisperGm", hint: "BECMI_TG.settings.whisperGmHint",
    scope: "world", config: true, type: Boolean, default: false
  });
  Hooks.once("ready", () => { clearCompendiumCache(); clearSpellCache(); });
}
