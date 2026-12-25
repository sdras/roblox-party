import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { REPO_ROOT } from "../scripts/lib/paths.mjs";
import { checkLuauBlockBalance, extractDefinedTags, validateProject } from "../scripts/validate.mjs";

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

test("checkLuauBlockBalance handles Luau inline if-expressions and catches missing end statements", () => {
  const validLuau = `
local function demo(flag: boolean): number
	local x = if flag then 10 else 20
	if x > 5 then
		return if flag then 1 else 2
	end
	return 0
end
`;
  assert.equal(checkLuauBlockBalance(validLuau), 0);

  const brokenLuau = `
local function broken()
	if true then
		print("missing end")
end
`;
  assert.equal(checkLuauBlockBalance(brokenLuau), 1);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "luau-validate-test-"));
  try {
    fs.cpSync(path.join(REPO_ROOT, "src"), path.join(tmp, "src"), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, "default.project.json"), path.join(tmp, "default.project.json"));
    fs.writeFileSync(path.join(tmp, "src", "server", "Broken.luau"), brokenLuau);
    const res = validateProject(tmp);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("unbalanced Luau blocks")));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
