import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { runCommand } from "../../scripts/lib/exec.mjs";
import { createSnapshot } from "../../scripts/snapshot.mjs";
import { validateProject } from "../../scripts/validate.mjs";
import { inputError, requiredText } from "./companion-store.mjs";
import { runCli, runApi, publicConnection } from "./agent-providers.mjs";

export function isGamePath(file) {
  return typeof file === "string" && /^src\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:luau|json)$/.test(file) && !file.split("/").some(part => part === "." || part === ".." || part.startsWith("."));
}
export function readGame(root) {
  const files = new Map(); let total = 0;
  function walk(relative) {
    const absolute = path.join(root, relative); const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new Error("Game files must not contain symbolic links.");
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(absolute).sort()) walk(`${relative}/${entry}`);
    } else {
      if (relative !== "default.project.json" && !isGamePath(relative)) throw new Error(`Unsupported game file: ${relative}. Use .luau or .json files.`);
      if (!stat.isFile() || stat.nlink > 1 || stat.size > 1_000_000) throw new Error(`Cannot safely read ${relative}.`);
      total += stat.size;
      if (total > 5_000_000 || files.size >= 300) throw new Error("This world is too large for the companion agent runner.");
      files.set(relative, fs.readFileSync(absolute, "utf8"));
    }
  }
  walk("src"); walk("default.project.json"); return files;
}
function equalFiles(a, b) { return a.size === b.size && [...a].every(([name, content]) => b.get(name) === content); }
function writeGame(root, from, to) {
  for (const name of from.keys()) if (!to.has(name)) fs.rmSync(path.join(root, name));
  for (const [name, content] of to) {
    if (from.get(name) === content) continue;
    const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.studio-tmp`;
    fs.writeFileSync(temp, content); fs.renameSync(temp, file);
  }
}
export function applyProposal(workspace, proposal) {
  if (proposal.files.length + proposal.deleteFiles.length > 100) throw new Error("The request changed too many files. Try a smaller idea.");
  const files = readGame(workspace); const changed = new Set();
  for (const file of proposal.files) {
    if (!file || !isGamePath(file.path) || typeof file.content !== "string" || Buffer.byteLength(file.content) > 1_000_000 || changed.has(file.path)) throw new Error("The agent returned an invalid game file. Nothing was changed.");
    changed.add(file.path); files.set(file.path, file.content);
  }
  for (const name of proposal.deleteFiles) {
    if (!isGamePath(name) || changed.has(name)) throw new Error("The agent returned an invalid deletion. Nothing was changed.");
    changed.add(name); files.delete(name);
  }
  writeGame(workspace, readGame(workspace), files);
}
function checkpoint(root, label) {
  const staged = runCommand("git", ["diff", "--cached", "--name-only"], { cwd: root });
  if (!staged.ok) throw new Error("Time Machine needs a Git repository before an agent can change the game.");
  if (staged.stdout.split(/\r?\n/).some(name => name && name !== "default.project.json" && !name.startsWith("src/"))) {
    throw new Error("There are staged changes outside the game. Commit or unstage them before sending an agent request.");
  }
  return createSnapshot(label, { root });
}
function instructions(root, prompt, history) {
  const guidePath = path.join(root, "AGENTS.md");
  const guide = fs.existsSync(guidePath) ? fs.readFileSync(guidePath, "utf8").slice(0, 16000) : "Prefer GameConfig.json changes, then modular Luau files.";
  const recent = history.filter(job => ["succeeded", "answered"].includes(job.status)).slice(0, 4).reverse().map(job => ({ request: job.prompt, reply: job.reply }));
  return `You are Emily's game-building companion. Make the requested change to this Roblox game. Speak clearly, warmly, and briefly.\n\nProject guide:\n${guide}\n\nRUN CONTEXT (overrides checkpoint commands in the guide):\nThis is a temporary working copy. The companion server has already saved a Time Machine checkpoint and will validate and apply your changes. Do not run git, create commits, install dependencies, or access Roblox Studio/MCP. Edit only .luau and .json files under src/. Keep default.project.json unchanged. Preserve unknown Studio instances. Put generated parts in PartyGenerated or PartyMinigameArena. Do not edit panel, setup, or instruction files. Do not publish anything. If the request is ambiguous, ask one short question and leave files unchanged. Finish with a short description of what changed and how to try it.\n\nRecent conversation:\n${JSON.stringify(recent)}\n\nEmily's request:\n${prompt}`;
}
export function createAgentBridge({ root, store, timeoutMs = 10 * 60 * 1000, cliRunner = runCli, apiRunner = runApi, validate = validateProject } = {}) {
  let jobs = store.read("requests", []);
  for (const job of jobs) if (job.status === "running") { job.status = "interrupted"; job.message = "The panel stopped before this request finished. Check your game and Time Machine before trying again."; }
  let active = null;
  function persist() { store.write("requests", jobs); }
  function update(job, stage, message) { job.stage = stage; job.message = message; persist(); }
  async function execute(job, connection, controller) {
    let workspace; const timer = setTimeout(() => { job.timedOut = true; controller.abort(); }, timeoutMs); timer.unref();
    try {
      const before = readGame(root);
      job.beforeCheckpoint = checkpoint(root, `Before agent: ${job.prompt.slice(0, 65)}`).shortHash;
      workspace = fs.mkdtempSync(path.join(os.tmpdir(), "emily-agent-"));
      writeGame(workspace, new Map(), before);
      for (const name of ["package.json", "scripts", "selene.toml", "stylua.toml", "rokit.toml"]) {
        if (fs.existsSync(path.join(root, name))) fs.cpSync(path.join(root, name), path.join(workspace, name), { recursive: true, dereference: false });
      }
      const prompt = instructions(root, job.prompt, jobs.filter(other => other.id !== job.id));
      const stagingGuide = "This is an isolated Roblox game working copy. Edit only src/**/*.luau and src/**/*.json. Do not run git or modify default.project.json. Checkpoints and validation are handled by the companion server.\n";
      for (const name of ["AGENTS.md", "CLAUDE.md", "GEMINI.md"]) fs.writeFileSync(path.join(workspace, name), stagingGuide);
      update(job, "working", `${job.agentName} is working on your idea…`);
      if (connection.mode === "cli") job.reply = (await cliRunner(connection, workspace, prompt, controller.signal)).slice(0, 6000);
      else {
        const proposal = await apiRunner(connection, prompt, before, controller.signal);
        if (controller.signal.aborted) throw new Error("Request stopped.");
        applyProposal(workspace, proposal); job.reply = proposal.summary.slice(0, 6000);
      }
      if (controller.signal.aborted) throw new Error("Request stopped.");
      update(job, "checking", "Checking the game before applying your changes…");
      const after = readGame(workspace);
      if (after.get("default.project.json") !== before.get("default.project.json")) throw new Error("The agent changed the Studio connection file. Your original game was kept; ask it to change only game files.");
      const result = validate(workspace);
      if (!result.ok) { job.validationErrors = result.errors.slice(0, 10); throw new Error("The change didn’t pass the game checks. Your original world is safe. Try a smaller request or ask your agent to fix the reported checks."); }
      job.warnings = result.warnings || [];
      if (!equalFiles(readGame(root), before)) throw new Error("Your game changed while the agent was working. Its changes were not applied; send the request again with the latest world.");
      job.changedFiles = [...new Set([...before.keys(), ...after.keys()])].filter(name => before.get(name) !== after.get(name));
      if (!job.changedFiles.length) {
        job.status = "answered"; job.message = "Your agent replied. No game files changed.";
      } else {
        update(job, "applying", "Saving your updated world…");
        try {
          writeGame(root, before, after);
          job.checkpoint = checkpoint(root, `Agent: ${job.prompt.slice(0, 65)}`).shortHash;
        } catch (error) {
          writeGame(root, after, before);
          runCommand("git", ["add", "-A", "--", "src", "default.project.json"], { cwd: root });
          throw error;
        }
        job.status = "succeeded"; job.message = "Changes saved. Connect live sync, then Stop and Play in Roblox Studio to try them.";
      }
    } catch (error) {
      job.status = controller.signal.aborted ? (job.timedOut ? "failed" : "cancelled") : "failed";
      job.message = job.timedOut ? "This request took too long and was stopped. Your game was not changed. Try a smaller idea." : controller.signal.aborted ? "Request stopped. Your game was not changed." : error.message;
      if (job.status !== "succeeded") job.reply = "";
    } finally {
      clearTimeout(timer); job.finishedAt = new Date().toISOString(); active = null;
      if (workspace) fs.rmSync(workspace, { recursive: true, force: true });
      try { persist(); } catch { job.message += " The request history couldn’t be saved to disk."; }
    }
  }
  return {
    get busy() { return Boolean(active); },
    history: () => structuredClone(jobs),
    start(prompt) {
      if (active) throw inputError("Your agent is already working. Let it finish or stop the current request.", 409);
      const connection = store.read("connection", null);
      if (!connection) throw inputError("Choose an agent in Agent settings first.");
      const job = { id: randomUUID(), prompt: requiredText(prompt, "Your request", 6000), agentName: publicConnection(connection).name, status: "running", stage: "preparing", message: "Saving a checkpoint and preparing your world…", startedAt: new Date().toISOString(), changedFiles: [] };
      jobs = [job, ...jobs].slice(0, 30); persist();
      const controller = new AbortController(); active = { job, controller };
      // Yield so the HTTP request returns the accepted job before the agent starts.
      setImmediate(() => execute(job, connection, controller));
      return structuredClone(job);
    },
    cancel(id) {
      if (!active || active.job.id !== id) throw inputError("That request is no longer running.", 409);
      active.controller.abort(); return { ok: true };
    },
    shutdown() { active?.controller.abort(); },
  };
}
