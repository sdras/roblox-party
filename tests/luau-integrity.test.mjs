import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { REPO_ROOT } from "../scripts/lib/paths.mjs";
import { extractDefinedTags, validateProject } from "../scripts/validate.mjs";

test("project static validation passes for all Luau files, Rojo paths, and minigames", () => {
  const result = validateProject(REPO_ROOT);
  assert.equal(result.ok, true, `Validation errors: ${result.errors.join("\n")}`);
  assert.ok(result.checkedLuauFiles >= 12, "Expected all PartyKit Luau modules to be checked");
  assert.ok(result.availableMinigames.includes("StarShower"));
  assert.ok(result.availableMinigames.includes("ColorDrop"));
});

test("default.project.json keeps Workspace safe with $ignoreUnknownInstances", () => {
  const project = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "default.project.json"), "utf8"));
  assert.equal(project.tree.Workspace.$ignoreUnknownInstances, true);
  assert.equal(project.tree.Workspace.$path, undefined);
});

test("Tags.luau exports every core PartyKit gameplay tag", () => {
  const tagsSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "shared", "Tags.luau"), "utf8");
  const tags = extractDefinedTags(tagsSrc);
  for (const required of [
    "BouncePad",
    "SpeedPad",
    "Hazard",
    "Collectible",
    "Checkpoint",
    "Portal",
    "MovingPlatform",
    "SpinningPart",
    "NpcGreeter",
  ]) {
    assert.ok(tags.has(required), `Missing required tag: ${required}`);
  }
});
