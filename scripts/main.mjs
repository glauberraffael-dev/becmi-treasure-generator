import { registerTreasureGenerator } from "./generator.mjs";
Hooks.once("init", () => { registerTreasureGenerator(); console.log("BECMI Treasure Generator | init"); });
