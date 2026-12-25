import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { validateGameConfig } from "../scripts/lib/config-validator.mjs";
import { getConfigPath } from "../scripts/lib/paths.mjs";
import { createTemplateConfig, GAME_TEMPLATES } from "../studio-panel/lib/game-templates.mjs";

function loadStarterConfig() {
  return JSON.parse(fs.readFileSync(getConfigPath(), "utf8"));
}

test("starter GameConfig.json passes validation cleanly", () => {
  const config = loadStarterConfig();
  const result = validateGameConfig(config);
  assert.equal(result.valid, true, `Unexpected errors: ${result.errors.join("; ")}`);
  assert.deepEqual(result.errors, []);
});

test("rejects unknown theme and invalid hex colors", () => {
  const config = loadStarterConfig();
  config.game.theme = "underwater-volcano";
  config.player.trailColor = "hotpink";
  const result = validateGameConfig(config);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("game.theme")));
  assert.ok(result.errors.some((e) => e.includes("player.trailColor")));
});

test("rejects out-of-range walkSpeed, jumpPower, and duplicate shop IDs", () => {
  const config = loadStarterConfig();
  config.player.walkSpeed = 500;
  config.player.jumpPower = 5;
  config.shop.push({ ...config.shop[0] });
  const result = validateGameConfig(config);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("walkSpeed")));
  assert.ok(result.errors.some((e) => e.includes("jumpPower")));
  assert.ok(result.errors.some((e) => e.includes("Duplicate shop item id")));
});

test("rejects NPC without dialog lines or with blank dialog lines", () => {
  const config = loadStarterConfig();
  config.world.npcs[0].lines = [];
  let result = validateGameConfig(config);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("world.npcs[0].lines")));

  config.world.npcs[0].lines = ["   "];
  result = validateGameConfig(config);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("world.npcs[0].lines")));
});

test("rejects invalid platform motion fields, shop bonus, and minigame rewards", () => {
  const config = loadStarterConfig();
  config.world.platforms[1].moveOffset = "bad";
  config.world.platforms[1].moveSpeed = -5;
  config.shop[1].bonus = "fast";
  config.minigames.winReward = -10;
  const result = validateGameConfig(config);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("moveOffset")));
  assert.ok(result.errors.some((e) => e.includes("moveSpeed")));
  assert.ok(result.errors.some((e) => e.includes("bonus")));
  assert.ok(result.errors.some((e) => e.includes("winReward")));
});

test("all built-in starter game templates produce valid GameConfig objects", () => {
  assert.ok(GAME_TEMPLATES.length >= 4);
  for (const tpl of GAME_TEMPLATES) {
    const cfg = createTemplateConfig(tpl.id, `My ${tpl.name}`);
    const result = validateGameConfig(cfg);
    assert.equal(result.valid, true, `Template ${tpl.id} failed: ${result.errors.join("; ")}`);
    assert.equal(cfg.game.title, `My ${tpl.name}`);
  }
});
