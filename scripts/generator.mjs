import { rollTreasureType, rollMagicItem, gemValue, jewelryValue, TREASURE_TYPES } from "./rc-treasure.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
function esc(v){ return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }

function formatResult(r){
  if(!r) return "No result";
  const lines=[`Type ${r.type} (${r.location})`];
  for (const [coin,v] of Object.entries(r.coins||{})) if (v?.found) lines.push(`${coin.toUpperCase()}: ${v.amount} (${v.recipe}, d100 ${v.roll}/${v.chance})`);
  if (r.gems?.found) lines.push(`Gems: ${r.gems.amount} (${r.gems.recipe})`);
  if (r.jewelry?.found) lines.push(`Jewelry: ${r.jewelry.amount} (${r.jewelry.recipe})`);
  if (r.special?.found) lines.push(`Special: ${r.special.amount} (${r.special.recipe})`);
  if (r.magic?.found) lines.push(`Magic: ${r.magic.amount} (${r.magic.recipe})`);
  if (r.averageGp) lines.push(`Average GP: ${r.averageGp}`);
  return lines.join("\n");
}

class BecmiTreasureGeneratorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id:"becmi-treasure-generator",
    classes:["becmi-gen-app"],
    window:{ title:"BECMI_TG.title", resizable:true },
    position:{ width:620, height:"auto" },
    actions:{ generate: BecmiTreasureGeneratorApp.#generate, post: BecmiTreasureGeneratorApp.#post, create: BecmiTreasureGeneratorApp.#create }
  };
  static PARTS = { main:{ template:"modules/becmi-treasure-generator/templates/generator.hbs" } };

  constructor(options={}){
    super(options);
    this._state = { type:"A", location:"auto", averageLevel:9, result:null, text:"", magicItems:[] };
  }

  async _prepareContext(){
    return {
      ...this._state,
      types: Object.keys(TREASURE_TYPES).map(t=>({key:t, label:t, selected:t===this._state.type})),
      locations: ["auto","lair","carried"].map(l=>({key:l, label:game.i18n.localize(`BECMI_TG.${l}`), selected:l===this._state.location}))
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
      for (let i=0;i<Math.min(r.magic.count,20);i++) this._state.magicItems.push(rollMagicItem({}));
    }
    this._state.gems = [];
    if (r?.gems?.found) for (let i=0;i<Math.min(r.gems.amount,50);i++) this._state.gems.push(gemValue({averageLevel:this._state.averageLevel}));
    this._state.jewelry = [];
    if (r?.jewelry?.found) for (let i=0;i<Math.min(r.jewelry.amount,50);i++) this._state.jewelry.push(jewelryValue({averageLevel:this._state.averageLevel}));
    let text = formatResult(r);
    if (this._state.magicItems.length) text += "\nMagic items:\n" + this._state.magicItems.map((m,i)=>`  ${i+1}. ${m?.name}: ${m?.item}`).join("\n");
    if (this._state.gems.length) text += "\nGems:\n" + this._state.gems.map((g,i)=>`  ${i+1}. ${g.value??"special"} gp (${g.examples})`).join("\n");
    if (this._state.jewelry.length) text += "\nJewelry:\n" + this._state.jewelry.map((j,i)=>`  ${i+1}. ${j.value} gp (${j.enc} cn)`).join("\n");
    this._state.text = text;
    this.render();
  }

  static async #post(){
    if (!this._state.result) await this.constructor.#generate.call(this);
    const r=this._state.result;
    let html = `<div class="becmi-gen-card"><h3>${esc(game.i18n.localize("BECMI_TG.title"))} - ${esc(r.type)}</h3><p>${esc(formatResult(r)).replace(/\n/g,"<br>")}</p>`;
    if (this._state.magicItems?.length) html += `<p><strong>Magic</strong><br>${this._state.magicItems.map(m=>esc(`${m?.name}: ${m?.item}`)).join("<br>")}</p>`;
    html += `</div>`;
    await ChatMessage.create({content:html,speaker:ChatMessage.getSpeaker()});
  }

  static async #create(){
    if (!this._state.result) await this.constructor.#generate.call(this);
    const r=this._state.result; const docs=[];
    for (const [coin,v] of Object.entries(r.coins||{})) {
      if (!v?.found || !v.amount) continue;
      docs.push({name:`${v.amount} ${coin.toUpperCase()}`, type:"treasure", system:{treasureType:"Coins", value:0, description:`<p>${coin.toUpperCase()}: ${v.amount}</p>`, source:"Rules Cyclopedia"}});
    }
    for (const g of (this._state.gems||[])) docs.push({name:`Gem (${g.value??"special"} gp)`, type:"treasure", system:{treasureType:"Gem", value:g.value??0, description:`<p>${esc(g.examples)}</p>`, source:"Rules Cyclopedia"}});
    for (const j of (this._state.jewelry||[])) docs.push({name:`Jewelry (${j.value} gp)`, type:"treasure", system:{treasureType:"Jewelry", value:j.value, description:`<p>${j.enc} cn</p>`, source:"Rules Cyclopedia"}});
    for (const m of (this._state.magicItems||[])) docs.push({name:m.item, type:"treasure", system:{treasureType:m.name, value:0, description:`<p>${esc(m.name)}: ${esc(m.item)}</p>`, source:"Rules Cyclopedia"}});
    const created = docs.length ? await Item.createDocuments(docs) : [];
    ui.notifications.info(game.i18n.format("BECMI_TG.created", {count: created.length}));
  }
}

export function registerTreasureGenerator(){
  game.becmiGenerators ??= {};
  game.becmiGenerators.treasure = { open: () => new BecmiTreasureGeneratorApp().render({ force: true }), roll: rollTreasureType };
}

