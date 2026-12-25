import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCommand } from "../scripts/lib/exec.mjs";
import { REPO_ROOT } from "../scripts/lib/paths.mjs";
import { createSnapshot } from "../scripts/snapshot.mjs";
import { createStudioPanelServer } from "../studio-panel/server.mjs";

function makeTempFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "roblox-party-panel-"));
  fs.cpSync(path.join(REPO_ROOT, "src"), path.join(dir, "src"), { recursive: true });
  fs.copyFileSync(
    path.join(REPO_ROOT, "default.project.json"),
    path.join(dir, "default.project.json")
  );
  runCommand("git", ["init"], { cwd: dir });
  createSnapshot("Initial fixture", { root: dir });
  return dir;
}

test("Companion Control Panel API serves status, config updates, snapshots, undo, game library, and static UI", async () => {
  const fixtureRoot = makeTempFixture();
  const { server } = createStudioPanelServer({ root: fixtureRoot });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const { csrfToken } = await (await fetch(`${baseUrl}/api/session`)).json();
    const request = (url, options = {}) =>
      fetch(url, {
        ...options,
        headers: {
          "X-Studio-Token": csrfToken,
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

    // 1. Static HTML, CSS, JS
    const htmlRes = await request(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.ok(htmlText.includes("Companion Control Panel"));
    assert.ok(htmlText.includes("My games"));

    const cssRes = await request(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);

    const jsRes = await request(`${baseUrl}/app.js`);
    assert.equal(jsRes.status, 200);

    // 2. Status + agents presets + setup status endpoints
    const statusRes = await request(`${baseUrl}/api/status`);
    assert.equal(statusRes.status, 200);
    const status = await statusRes.json();
    assert.equal(status.gameTitle, "Emily's Party Plaza");
    assert.ok(status.availableMinigames.includes("StarShower"));
    assert.equal(status.validationOk, true);
    assert.equal(status.gameCount, 1);

    const agentsRes = await request(`${baseUrl}/api/agents`);
    assert.equal(agentsRes.status, 200);
    const agentsData = await agentsRes.json();
    assert.ok(Array.isArray(agentsData.modelPresets?.openai));
    assert.ok(Array.isArray(agentsData.modelPresets?.anthropic));

    const setupStatusRes = await request(`${baseUrl}/api/setup/status`);
    assert.equal(setupStatusRes.status, 200);
    assert.equal((await setupStatusRes.json()).running, false);

    // 3. GET + PUT valid config
    const cfgRes = await request(`${baseUrl}/api/config`);
    const { config } = await cfgRes.json();
    config.game.title = "Emily's Rainbow Kingdom";
    config.player.jumpPower = 88;

    const putRes = await request(`${baseUrl}/api/config`, {
      method: "PUT",
      body: JSON.stringify({ config, saveLabel: "Made Rainbow Kingdom" }),
    });
    assert.equal(putRes.status, 200);
    const putData = await putRes.json();
    assert.equal(putData.ok, true);
    assert.equal(putData.config.game.title, "Emily's Rainbow Kingdom");

    // 4. Reject invalid config cleanly with 400
    const badConfig = structuredClone(config);
    badConfig.game.theme = "not-a-theme";
    const badRes = await request(`${baseUrl}/api/config`, {
      method: "PUT",
      body: JSON.stringify({ config: badConfig }),
    });
    assert.equal(badRes.status, 400);
    const badData = await badRes.json();
    assert.equal(badData.ok, false);
    assert.ok(badData.errors.length > 0);

    // 5. Snapshots list + restore + one-click undo
    const snapsRes = await request(`${baseUrl}/api/snapshots`);
    const { snapshots } = await snapsRes.json();
    assert.ok(snapshots.length >= 2);

    const initialSnap = snapshots[snapshots.length - 1];
    const restoreRes = await request(`${baseUrl}/api/snapshots/restore`, {
      method: "POST",
      body: JSON.stringify({ hash: initialSnap.hash }),
    });
    assert.equal(restoreRes.status, 200);
    const restoreData = await restoreRes.json();
    assert.equal(restoreData.ok, true);
    assert.equal(restoreData.config.game.title, "Emily's Party Plaza");

    const undoRes = await request(`${baseUrl}/api/snapshots/undo`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    assert.equal(undoRes.status, 200);
    const undoData = await undoRes.json();
    assert.equal(undoData.ok, true);
    assert.equal(undoData.config.game.title, "Emily's Rainbow Kingdom");

    // 6. Multi-game library: create from template, switch back, rename, delete
    const gamesList1 = await (await request(`${baseUrl}/api/games`)).json();
    assert.equal(gamesList1.games.length, 1);
    const firstGameId = gamesList1.activeId;

    const createGameRes = await request(`${baseUrl}/api/games`, {
      method: "POST",
      body: JSON.stringify({ title: "Starlight Moon Base", template: "moon-base" }),
    });
    assert.equal(createGameRes.status, 201);
    const createdGame = await createGameRes.json();
    assert.equal(createdGame.games.length, 2);
    assert.equal(createdGame.config.game.title, "Starlight Moon Base");
    assert.equal(createdGame.config.game.theme, "space");
    assert.equal(createdGame.config.game.gravity, 92);
    const moonGameId = createdGame.activeId;

    // Switch back to the original game
    const switchRes = await request(`${baseUrl}/api/games/${firstGameId}/activate`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    assert.equal(switchRes.status, 200);
    const switched = await switchRes.json();
    assert.equal(switched.activeId, firstGameId);
    assert.equal(switched.config.game.title, "Emily's Rainbow Kingdom");

    // Rename moon game while inactive
    const renameRes = await request(`${baseUrl}/api/games/${moonGameId}`, {
      method: "PUT",
      body: JSON.stringify({ title: "Cosmic Moon Adventure" }),
    });
    assert.equal(renameRes.status, 200);
    const renamed = await renameRes.json();
    assert.equal(renamed.game.name, "Cosmic Moon Adventure");

    // Delete moon game
    const deleteRes = await request(`${baseUrl}/api/games/${moonGameId}`, {
      method: "DELETE",
      body: JSON.stringify({}),
    });
    assert.equal(deleteRes.status, 200);
    assert.equal((await deleteRes.json()).games.length, 1);

    // Refuses deleting the last remaining game
    const deleteLastRes = await request(`${baseUrl}/api/games/${firstGameId}`, {
      method: "DELETE",
      body: JSON.stringify({}),
    });
    assert.equal(deleteLastRes.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
  }
});
