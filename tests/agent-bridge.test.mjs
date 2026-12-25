import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { REPO_ROOT } from "../scripts/lib/paths.mjs";
import { runCommand } from "../scripts/lib/exec.mjs";
import { createSnapshot } from "../scripts/snapshot.mjs";
import { createCompanionStore } from "../studio-panel/lib/companion-store.mjs";
import { createAgentBridge, applyProposal, readGame } from "../studio-panel/lib/agent-bridge.mjs";
import { publicConnection, validateConnection, runApi, runCli } from "../studio-panel/lib/agent-providers.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-agent-test-"));
  fs.cpSync(path.join(REPO_ROOT, "src"), path.join(root, "src"), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, "default.project.json"), path.join(root, "default.project.json"));
  runCommand("git", ["init"], { cwd: root }); createSnapshot("Initial test world", { root });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const store = createCompanionStore(root);
  store.write("connection", { mode: "api", provider: "openai", model: "test-model", apiKey: "not-a-real-key" });
  return { root, store };
}
async function finished(bridge) {
  for (let i = 0; i < 200; i++) {
    if (!bridge.busy) return bridge.history()[0];
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  throw new Error("Agent test did not finish");
}
const changedConfig = files => {
  const config = JSON.parse(files.get("src/shared/GameConfig.json")); config.game.clockTime = 21;
  return { summary: "Your world is moonlit.", files: [{ path: "src/shared/GameConfig.json", content: JSON.stringify(config) }], deleteFiles: [] };
};

test("successful requests validate a staged copy, apply changes, and save checkpoints", async t => {
  const { root, store } = fixture(t); const before = fs.readFileSync(path.join(root, "src/shared/GameConfig.json"), "utf8");
  const bridge = createAgentBridge({ root, store, apiRunner: async (connection, prompt, files) => {
    assert.ok(prompt.includes("Make it nighttime"));
    assert.equal(fs.readFileSync(path.join(root, "src/shared/GameConfig.json"), "utf8"), before);
    return changedConfig(files);
  } });
  bridge.start("Make it nighttime");
  assert.throws(() => bridge.start("Another change"), /already working/);
  const job = await finished(bridge);
  assert.equal(job.status, "succeeded"); assert.equal(job.changedFiles.length, 1); assert.ok(job.checkpoint);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "src/shared/GameConfig.json"))).game.clockTime, 21);
  assert.equal(runCommand("git", ["status", "--porcelain", "--", "src"], { cwd: root }).stdout, "");
});

test("invalid generated game changes never reach the original world", async t => {
  const { root, store } = fixture(t); const before = readGame(root);
  const bridge = createAgentBridge({ root, store, apiRunner: async () => ({ summary: "Bad config", files: [{ path: "src/shared/GameConfig.json", content: "{}" }], deleteFiles: [] }) });
  bridge.start("Try a change"); const job = await finished(bridge);
  assert.equal(job.status, "failed"); assert.ok(job.validationErrors.length); assert.deepEqual(readGame(root), before);
});

test("API proposals reject traversal, unknown types, duplicate paths, and symlinks", t => {
  const { root } = fixture(t);
  for (const file of ["../outside.json", "src/../../outside.json", "/tmp/outside.json", "src/script.js", "src/.hidden.json", "default.project.json"]) {
    assert.throws(() => applyProposal(root, { files: [{ path: file, content: "x" }], deleteFiles: [] }), /invalid game file/);
  }
  assert.throws(() => applyProposal(root, { files: [{ path: "src/new.json", content: "{}" }, { path: "src/new.json", content: "{}" }], deleteFiles: [] }), /invalid game file/);
  fs.symlinkSync(os.tmpdir(), path.join(root, "src", "outside"));
  assert.throws(() => readGame(root), /symbolic links/);
});

test("cancellation discards staged work and releases the request lock", async t => {
  const { root, store } = fixture(t); const before = readGame(root);
  let ready; const started = new Promise(resolve => { ready = resolve; });
  const bridge = createAgentBridge({ root, store, apiRunner: async (connection, prompt, files, signal) => {
    ready(); await new Promise(resolve => signal.addEventListener("abort", resolve, { once: true })); return changedConfig(files);
  } });
  const job = bridge.start("Make it nighttime"); await started; bridge.cancel(job.id);
  assert.equal((await finished(bridge)).status, "cancelled"); assert.deepEqual(readGame(root), before);
});

test("a timeout leaves the original game untouched", async t => {
  const { root, store } = fixture(t); const before = readGame(root);
  const bridge = createAgentBridge({ root, store, timeoutMs: 40, apiRunner: async (c, p, files, signal) => { await new Promise(resolve => signal.addEventListener("abort", resolve, { once: true })); return changedConfig(files); } });
  bridge.start("Take too long"); const job = await finished(bridge);
  assert.equal(job.status, "failed"); assert.match(job.message, /too long/); assert.deepEqual(readGame(root), before);
});

test("concurrent external game edits are preserved instead of overwritten", async t => {
  const { root, store } = fixture(t);
  const bridge = createAgentBridge({ root, store, apiRunner: async (connection, prompt, files) => {
    const live = JSON.parse(files.get("src/shared/GameConfig.json")); live.game.title = "Manual Studio edit";
    fs.writeFileSync(path.join(root, "src/shared/GameConfig.json"), JSON.stringify(live)); return changedConfig(files);
  } });
  bridge.start("Make it nighttime"); const job = await finished(bridge);
  assert.equal(job.status, "failed"); assert.match(job.message, /changed while/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "src/shared/GameConfig.json"))).game.title, "Manual Studio edit");
});

test("clarifying replies do not invent a successful game change", async t => {
  const { root, store } = fixture(t);
  const bridge = createAgentBridge({ root, store, apiRunner: async () => ({ summary: "Which character should glow?", files: [], deleteFiles: [] }) });
  bridge.start("Make it glow"); const job = await finished(bridge);
  assert.equal(job.status, "answered"); assert.equal(job.reply, "Which character should glow?"); assert.deepEqual(job.changedFiles, []);
});

test("checkpoints never commit unrelated staged application changes", async t => {
  const { root, store } = fixture(t);
  fs.writeFileSync(path.join(root, "notes.txt"), "Do not commit this"); runCommand("git", ["add", "notes.txt"], { cwd: root });
  let invoked = false;
  const bridge = createAgentBridge({ root, store, apiRunner: async () => { invoked = true; } });
  bridge.start("Make it nighttime"); const job = await finished(bridge);
  assert.equal(job.status, "failed"); assert.match(job.message, /staged changes outside/); assert.equal(invoked, false);
  assert.match(runCommand("git", ["diff", "--cached", "--name-only"], { cwd: root }).stdout, /notes.txt/);
});

test("a real custom child process can edit a staged game without a shell", async t => {
  const { root, store } = fixture(t);
  const code = `const fs=require('fs');process.stdin.resume();process.stdin.on('end',()=>{let p='src/shared/GameConfig.json',c=JSON.parse(fs.readFileSync(p));c.game.clockTime=22;fs.writeFileSync(p,JSON.stringify(c));console.log('Made it nighttime.');});`;
  store.write("connection", { mode: "cli", provider: "custom", command: process.execPath, args: ["-e", code] });
  const bridge = createAgentBridge({ root, store }); bridge.start("Nighttime; $(do not run this)");
  const job = await finished(bridge); assert.equal(job.status, "succeeded"); assert.match(job.reply, /nighttime/);
});

test("connection settings redact keys and never reuse a key for another host", t => {
  const { root, store } = fixture(t);
  const previous = { mode: "api", provider: "compatible", model: "model", baseUrl: "https://one.example/v1", apiKey: "secret-key" };
  const safe = publicConnection(previous); assert.equal(safe.apiKey, undefined); assert.equal(safe.hasKey, true);
  assert.equal(validateConnection({ ...previous, apiKey: "", baseUrl: "https://two.example/v1" }, previous).apiKey, "");
  assert.equal(validateConnection({ ...previous, apiKey: "" }, previous).apiKey, "secret-key");
  assert.throws(() => validateConnection({ ...previous, baseUrl: "http://remote.example/v1" }), /HTTPS/);
  store.write("connection", previous);
  if (process.platform !== "win32") assert.equal(fs.statSync(path.join(root, ".studio/connection.json")).mode & 0o777, 0o600);
});

test("all API adapters read only final output and reject incomplete responses", async () => {
  const proposal = { summary: "Done", files: [], deleteFiles: [] };
  const cases = [
    ["openai", { status: "completed", output: [{ type: "reasoning", content: [{ type: "summary_text", text: "private" }] }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(proposal) }] }] }],
    ["anthropic", { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "private" }, { type: "text", text: JSON.stringify(proposal) }] }],
    ["google", { candidates: [{ finishReason: "STOP", content: { parts: [{ thought: true, text: "private" }, { text: JSON.stringify(proposal) }] } }] }],
    ["compatible", { choices: [{ finish_reason: "stop", message: { content: JSON.stringify(proposal) } }] }],
  ];
  for (const [provider, payload] of cases) {
    let request;
    const result = await runApi({ provider, model: "model", apiKey: "fake-key", baseUrl: "https://example.com/v1" }, "Make a change", new Map(), new AbortController().signal, async (url, init) => { request = { url, ...init }; return new Response(JSON.stringify(payload)); });
    assert.deepEqual(result, proposal); assert.equal(request.redirect, "error"); assert.ok(JSON.parse(request.body).model || provider === "google");
  }
  await assert.rejects(runApi({ provider: "compatible", model: "m", apiKey: "", baseUrl: "https://example.com/v1" }, "Change", new Map(), new AbortController().signal, async () => new Response(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: JSON.stringify(proposal) } }] }))), /didn’t finish/);

  // Anthropic fenced JSON response should parse cleanly
  const fencedText = "Here is your update:\n```json\n" + JSON.stringify(proposal) + "\n```";
  const fencedResult = await runApi(
    { provider: "anthropic", model: "claude-sonnet-4-20250514", apiKey: "fake-key" },
    "Make a change",
    new Map(),
    new AbortController().signal,
    async () => new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: fencedText }] }))
  );
  assert.deepEqual(fencedResult, proposal);
});

test("notebook ideas persist through restart and validate text limits", t => {
  const { root, store } = fixture(t);
  const idea = store.saveIdea({ title: "Moon garden", text: "Plant pale flowers" });
  const reopened = createCompanionStore(root); assert.equal(reopened.listIdeas()[0].id, idea.id);
  reopened.saveIdea({ title: "Moon garden", text: "Add a friendly ghost" }, idea.id);
  assert.equal(reopened.listIdeas()[0].text, "Add a friendly ghost");
  assert.throws(() => store.saveIdea({ title: "x", text: "x".repeat(6001) }), /6000/);
  reopened.deleteIdea(idea.id); assert.deepEqual(store.listIdeas(), []);
});

test("local API enforces session protection, keeps keys private, and persists notebook edits", async t => {
  const { createStudioPanelServer } = await import("../studio-panel/server.mjs");
  const { root, store } = fixture(t);
  const { server } = createStudioPanelServer({ root, agentOptions: { apiRunner: async (c, p, files) => changedConfig(files) } });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { csrfToken } = await (await fetch(base + "/api/session")).json();
  const request = (url, method, body) => fetch(base + url, { method, headers: { "Content-Type": "application/json", "X-Studio-Token": csrfToken }, body: body ? JSON.stringify(body) : undefined });
  const blocked = await fetch(base + "/api/agent/runs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "Do not run" }) });
  assert.equal(blocked.status, 403);
  const foreign = await fetch(base + "/api/session", { headers: { Origin: "https://untrusted.example" } }); assert.equal(foreign.status, 403);
  const reboundStatus = await new Promise((resolve, reject) => {
    http.get(base + "/api/session", { headers: { Host: "untrusted.example" } }, response => { response.resume(); resolve(response.statusCode); }).on("error", reject);
  }); assert.equal(reboundStatus, 403);
  const connected = await request("/api/agents/connection", "PUT", { mode: "api", provider: "openai", model: "test-model", apiKey: "test-secret-key" });
  assert.equal(connected.status, 200); assert.ok(!(await connected.text()).includes("test-secret-key"));
  const created = await request("/api/ideas", "POST", { title: "Moonlit garden", text: "A tiny ghost in the flowers" });
  const { idea } = await created.json(); assert.equal(created.status, 201);
  await request(`/api/ideas/${idea.id}`, "PUT", { title: "Moonlit garden", text: "A gentle ghost called Moth" });
  assert.equal((await (await request("/api/ideas", "GET")).json()).ideas[0].text, "A gentle ghost called Moth");
  const runResponse = await request("/api/agent/runs", "POST", { prompt: "Make it nighttime" }); assert.equal(runResponse.status, 202);
  let runs;
  for(let i=0;i<100;i++) { runs = (await (await request("/api/agent/runs", "GET")).json()).runs; if (runs[0].status !== "running") break; await new Promise(resolve=>setTimeout(resolve,15)); }
  assert.equal(runs[0].status, "succeeded");
  await request("/api/agents/connection", "DELETE", {}); assert.equal(store.read("connection", null), null);
});
