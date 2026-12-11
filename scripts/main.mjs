import { registerTreasureGenerator, registerTreasureSettings, handleTreasureChatAction } from "./generator.mjs";

const MODULE_ID = "becmi-treasure-generator";
const MINIMUM_SYSTEM = "0.1.54";

function addGeneratorControl(name, title, icon, open) {
  Hooks.on("getSceneControlButtons", (controls) => {
    const tool = { name, title, icon, button: true, visible: true, onChange: open, onClick: open };
    if (Array.isArray(controls)) {
      let group = controls.find((c) => c.name === "becmi-generators");
      if (!group) {
        group = { name: "becmi-generators", title: "BECMI Generators", icon: "fas fa-dice-d20", layer: "controls", tools: [] };
        controls.push(group);
      }
      if (!group.tools.some((t) => t.name === name)) group.tools.push(tool);
      return;
    }
    controls["becmi-generators"] ??= { name: "becmi-generators", title: "BECMI Generators", icon: "fas fa-dice-d20", order: Object.keys(controls).length, tools: {} };
    controls["becmi-generators"].tools[name] = tool;
  });
}

function wireChat(message, html) {
  const flags = message.flags?.becmiGenerators;
  if (flags?.kind !== "treasure") return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  for (const button of root.querySelectorAll('[data-becmi-kind="treasure"][data-becmi-action]')) {
    if (button.dataset.becmiBound) continue;
    button.dataset.becmiBound = "1";
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      await handleTreasureChatAction(button.dataset.becmiAction, flags.payload);
    });
  }
}

function versionParts(value) {
  return String(value ?? "0").split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0);
}

function isOlderThan(current, minimum) {
  const a = versionParts(current);
  const b = versionParts(minimum);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left !== right) return left < right;
  }
  return false;
}

Hooks.once("init", () => {
  registerTreasureGenerator();
  registerTreasureSettings();
  addGeneratorControl("treasure", "BECMI Treasure Generator", "fas fa-coins", () => game.becmiGenerators?.treasure?.open());
  console.log("BECMI Treasure Generator | init");
});

Hooks.on("renderChatMessageHTML", (message, html) => wireChat(message, html));
Hooks.on("renderChatMessage", (message, html) => wireChat(message, html));

Hooks.once("ready", () => {
  if (game.system?.id !== "becmi") return;
  if (isOlderThan(game.system.version, MINIMUM_SYSTEM)) {
    ui.notifications.warn(game.i18n.format("BECMI_TG.requires", { version: MINIMUM_SYSTEM, current: game.system.version }));
  }
  console.log(`${MODULE_ID} | ready`);
});
