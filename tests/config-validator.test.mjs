import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { validateGameConfig } from "../scripts/lib/config-validator.mjs";
import { getConfigPath } from "../scripts/lib/paths.mjs";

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

test("rejects NPC without dialog lines", () => {
  const config = loadStarterConfig();
  config.world.npcs[0].lines = [];
  const result = validateGameConfig(config);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("world.npcs[0].lines")));
});
