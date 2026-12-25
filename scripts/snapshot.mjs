import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCommand } from "./lib/exec.mjs";
import { REPO_ROOT } from "./lib/paths.mjs";

const SAVEPOINT_PREFIX = "[Savepoint] ";
const TRACKED_GAME_PATHS = ["src", "default.project.json"];

function git(args, root = REPO_ROOT) {
  return runCommand("git", args, { cwd: root });
}

function ensureGitAuthor(root) {
  const nameRes = git(["config", "user.name"], root);
  if (!nameRes.ok || !nameRes.stdout) {
    git(["config", "user.name", "Emily Game Builder"], root);
  }
  const emailRes = git(["config", "user.email"], root);
  if (!emailRes.ok || !emailRes.stdout) {
    git(["config", "user.email", "emily@roblox-party.local"], root);
  }
}

function existingGamePaths(root) {
  return TRACKED_GAME_PATHS.filter((rel) => fs.existsSync(path.join(root, rel)));
}

function hasUnrelatedStagedFiles(root) {
  const staged = git(["diff", "--cached", "--name-only"], root);
  if (!staged.ok || !staged.stdout) return false;
  return staged.stdout
    .split(/\r?\n/)
    .some((name) => name && name !== "default.project.json" && !name.startsWith("src/"));
}

export function createSnapshot(label, options = {}) {
  const root = options.root || REPO_ROOT;
  const cleanLabel = (label || "Quick savepoint").trim();
  const forceEmpty = options.forceEmpty === true;

  ensureGitAuthor(root);

  if (hasUnrelatedStagedFiles(root)) {
    throw new Error(
      "There are staged changes outside the game. Commit or unstage them before saving a Time Machine checkpoint."
    );
  }

  const paths = existingGamePaths(root);
  if (paths.length > 0) {
    const addRes = git(["add", "-A", "--", ...paths], root);
    if (!addRes.ok) {
      throw new Error(`Could not stage game files: ${addRes.stderr}`);
    }
  }

  const diffRes = git(["diff", "--cached", "--quiet"], root);
  const hasStagedChanges = !diffRes.ok;

  if (!hasStagedChanges && !forceEmpty) {
    const head = git(["rev-parse", "--short", "HEAD"], root);
    return {
      created: false,
      shortHash: head.ok ? head.stdout : null,
      label: cleanLabel,
      message: "Everything is already saved — no new changes since the last savepoint.",
    };
  }

  const commitArgs = ["commit", "-m", `${SAVEPOINT_PREFIX}${cleanLabel}`];
  if (!hasStagedChanges && forceEmpty) {
    commitArgs.push("--allow-empty");
  }

  const commitRes = git(commitArgs, root);
  if (!commitRes.ok) {
    throw new Error(`Could not create savepoint: ${commitRes.stderr || commitRes.stdout}`);
  }

  const hashRes = git(["rev-parse", "HEAD"], root);
  const shortRes = git(["rev-parse", "--short", "HEAD"], root);

  return {
    created: true,
    hash: hashRes.stdout,
    shortHash: shortRes.stdout,
    label: cleanLabel,
    timestamp: new Date().toISOString(),
    message: `Saved checkpoint "${cleanLabel}" (${shortRes.stdout}).`,
  };
}

export function listSnapshots(options = {}) {
  const root = options.root || REPO_ROOT;
  const limit = Number(options.limit) || 25;
  const gameOnly = options.gameOnly !== false;

  const logArgs = ["log", `-n`, String(limit), "--pretty=format:%H%x1f%h%x1f%aI%x1f%s"];
  if (gameOnly) {
    logArgs.push("--", ...TRACKED_GAME_PATHS);
  }

  const logRes = git(logArgs, root);

  if (!logRes.ok || !logRes.stdout) {
    return [];
  }

  return logRes.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [hash, shortHash, timestamp, subject] = line.split("\x1f");
      const isSavepoint = subject.startsWith(SAVEPOINT_PREFIX);
      const label = isSavepoint ? subject.slice(SAVEPOINT_PREFIX.length) : subject;
      return {
        hash,
        shortHash,
        timestamp,
        subject,
        label,
        isSavepoint,
      };
    });
}

export function restoreSnapshot(targetRef, options = {}) {
  const root = options.root || REPO_ROOT;
  if (!targetRef || typeof targetRef !== "string") {
    throw new Error("Please choose a savepoint ID to restore.");
  }

  const verifyRes = git(["rev-parse", "--verify", `${targetRef}^{commit}`], root);
  if (!verifyRes.ok) {
    throw new Error(`Could not find savepoint "${targetRef}".`);
  }
  const resolvedHash = verifyRes.stdout;
  const shortTarget = resolvedHash.slice(0, 7);

  // Check target commit contains game files BEFORE mutating git history with a safety backup
  const targetTreeRes = git(["ls-tree", "--name-only", resolvedHash, "--", ...TRACKED_GAME_PATHS], root);
  const targetPaths = targetTreeRes.ok
    ? targetTreeRes.stdout.split(/\r?\n/).filter(Boolean)
    : [];

  if (targetPaths.length === 0) {
    throw new Error(`Savepoint ${shortTarget} does not contain any game files in src/.`);
  }

  const subjectRes = git(["show", "-s", "--format=%s", resolvedHash], root);
  const rawSubject = subjectRes.ok ? subjectRes.stdout : shortTarget;
  const targetLabel = rawSubject.startsWith(SAVEPOINT_PREFIX)
    ? rawSubject.slice(SAVEPOINT_PREFIX.length)
    : rawSubject;

  // Step 1: Always auto-backup current unsaved game edits first so Emily can undo an undo!
  const backup = createSnapshot(`Safety backup before restoring "${targetLabel}"`, { root });

  // Remove current src/ files cleanly so files added after targetRef don't linger
  if (fs.existsSync(path.join(root, "src"))) {
    git(["rm", "-rf", "--ignore-unmatch", "--", "src"], root);
  }

  const checkoutRes = git(["checkout", resolvedHash, "--", ...targetPaths], root);
  if (!checkoutRes.ok) {
    throw new Error(`Could not restore files from ${shortTarget}: ${checkoutRes.stderr}`);
  }

  const restored = createSnapshot(`Restored: ${targetLabel} (${shortTarget})`, {
    root,
    forceEmpty: true,
  });

  return {
    restoredTo: shortTarget,
    targetLabel,
    safetyBackupCreated: backup.created,
    newSavepoint: restored,
  };
}

export function undoLastChange(options = {}) {
  const root = options.root || REPO_ROOT;
  const snapshots = listSnapshots({ root, limit: 15 });
  if (snapshots.length < 2) {
    throw new Error("There is no earlier savepoint to undo back to yet.");
  }
  // Restore the commit right before HEAD
  return restoreSnapshot(snapshots[1].hash, { root });
}

// CLI execution
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [, , command, ...rest] = process.argv;

  try {
    if (command === "save") {
      const label = rest.join(" ").trim() || "Manual savepoint";
      const res = createSnapshot(label);
      console.log(`🕰️  ${res.message}`);
    } else if (command === "list" || command === "history") {
      const items = listSnapshots({ limit: 15 });
      if (items.length === 0) {
        console.log("No savepoints yet. Run `npm run save -- \"First version\"` to make one!");
      } else {
        console.log("🕰️  Recent Time Machine Savepoints:\n");
        for (const item of items) {
          const badge = item.isSavepoint ? "★" : "•";
          console.log(`  ${badge} ${item.shortHash}  ${item.label}  (${item.timestamp.slice(0, 16).replace("T", " ")})`);
        }
      }
    } else if (command === "restore") {
      const target = rest[0];
      const res = restoreSnapshot(target);
      console.log(`🕰️  Restored game to "${res.targetLabel}" (${res.restoredTo})!`);
    } else if (command === "undo") {
      const res = undoLastChange();
      console.log(`↩️  Undid last change! Back to "${res.targetLabel}" (${res.restoredTo}).`);
    } else {
      console.log("Usage:");
      console.log('  npm run save -- "Added rainbow trampoline"');
      console.log("  npm run history");
      console.log("  npm run undo");
      console.log("  npm run restore -- <savepoint-id>");
    }
  } catch (err) {
    console.error(`❌ Time Machine error: ${err.message}`);
    process.exitCode = 1;
  }
}
