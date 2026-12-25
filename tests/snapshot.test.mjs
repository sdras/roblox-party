import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCommand } from "../scripts/lib/exec.mjs";
import { getConfigPath, REPO_ROOT } from "../scripts/lib/paths.mjs";
import { createSnapshot, listSnapshots, restoreSnapshot, undoLastChange } from "../scripts/snapshot.mjs";

function makeTempGameRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "roblox-party-snap-"));
  fs.cpSync(path.join(REPO_ROOT, "src"), path.join(dir, "src"), { recursive: true });
  fs.copyFileSync(
    path.join(REPO_ROOT, "default.project.json"),
    path.join(dir, "default.project.json")
  );
  const initRes = runCommand("git", ["init"], { cwd: dir });
  assert.equal(initRes.ok, true, initRes.stderr);
  return dir;
}

test("Time Machine creates, lists, restores, and undoes savepoints safely", () => {
  const tempRoot = makeTempGameRepo();
  try {
    const cfgPath = getConfigPath(tempRoot);

    // Savepoint 1: original starter config
    const snap1 = createSnapshot("Starter world", { root: tempRoot });
    assert.equal(snap1.created, true);

    // Edit title + add a temporary extra Luau file
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfg.game.title = "Super Space Castle";
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
    const extraFile = path.join(tempRoot, "src", "server", "Minigames", "TempTestGame.luau");
    fs.writeFileSync(extraFile, "return { id = 'TempTestGame', run = function() end }\n");

    // Savepoint 2
    const snap2 = createSnapshot("Changed to Space Castle", { root: tempRoot });
    assert.equal(snap2.created, true);

    const history = listSnapshots({ root: tempRoot });
    assert.equal(history.length, 2);
    assert.equal(history[0].label, "Changed to Space Castle");
    assert.equal(history[1].label, "Starter world");

    // Make an unsaved tweak before restoring snap1 -> restore must auto-backup first!
    cfg.game.title = "Unsaved Experiment";
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));

    const restoreRes = restoreSnapshot(snap1.hash, { root: tempRoot });
    assert.equal(restoreRes.safetyBackupCreated, true);

    // Verify restored config AND that extraFile added after snap1 was cleanly removed
    const restoredCfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    assert.equal(restoredCfg.game.title, "Emily's Party Plaza");
    assert.equal(fs.existsSync(extraFile), false);

    // Undo should bring back the pre-restore state (non-destructive history!)
    undoLastChange({ root: tempRoot });
    const afterUndoCfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    assert.equal(afterUndoCfg.game.title, "Unsaved Experiment");
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("Time Machine refuses unrelated staged files and ignores non-game commits", () => {
  const tempRoot = makeTempGameRepo();
  try {
    // Commit a non-game file BEFORE src/ is committed
    fs.writeFileSync(path.join(tempRoot, "README_ONLY.md"), "hello");
    runCommand("git", ["config", "user.name", "Test"], { cwd: tempRoot });
    runCommand("git", ["config", "user.email", "test@example.com"], { cwd: tempRoot });
    runCommand("git", ["add", "README_ONLY.md"], { cwd: tempRoot });
    runCommand("git", ["commit", "-m", "Docs only"], { cwd: tempRoot });
    const docsHash = runCommand("git", ["rev-parse", "HEAD"], { cwd: tempRoot }).stdout;

    createSnapshot("First game savepoint", { root: tempRoot });

    // Default gameOnly listSnapshots hides non-game docs commit
    const gameSnaps = listSnapshots({ root: tempRoot });
    assert.equal(gameSnaps.length, 1);
    assert.equal(gameSnaps[0].label, "First game savepoint");

    // Restoring docs-only commit fails cleanly BEFORE creating a safety backup commit
    assert.throws(() => restoreSnapshot(docsHash, { root: tempRoot }), /does not contain any game files/);
    assert.equal(listSnapshots({ root: tempRoot }).length, 1);

    // Unrelated staged file blocks createSnapshot so it is never committed accidentally
    fs.writeFileSync(path.join(tempRoot, "unrelated.txt"), "keep out");
    runCommand("git", ["add", "unrelated.txt"], { cwd: tempRoot });
    assert.throws(() => createSnapshot("Should fail", { root: tempRoot }), /staged changes outside/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
