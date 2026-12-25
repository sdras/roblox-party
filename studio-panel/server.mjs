import { randomBytes, timingSafeEqual } from "node:crypto";
import { createCompanionStore } from "./lib/companion-store.mjs";
import { createAgentBridge } from "./lib/agent-bridge.mjs";
import { API_MODEL_PRESETS, detectAgents, validateConnection, publicConnection } from "./lib/agent-providers.mjs";
import { createGameLibrary } from "./lib/game-library.mjs";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateGameConfig } from "../scripts/lib/config-validator.mjs";
import { checkToolVersion, runCommand, withRokitEnv } from "../scripts/lib/exec.mjs";
import { detectRobloxStudio, getConfigPath, REPO_ROOT, resolveToolBinary } from "../scripts/lib/paths.mjs";
import { createSnapshot, listSnapshots, restoreSnapshot, undoLastChange } from "../scripts/snapshot.mjs";
import { validateProject } from "../scripts/validate.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Request body is too large."));
        req.destroy();
        return;
      }
      raw += chunk.toString("utf8");
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Request body is not valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

export function createStudioPanelServer(options = {}) {
  const root = options.root || REPO_ROOT;
  const store = createCompanionStore(root);
  const gameLibrary = createGameLibrary(root, store);
  const bridge = createAgentBridge({ root, store, ...options.agentOptions });
  const csrfToken = randomBytes(32).toString("hex");
  let agentAvailability;
  let agentAvailabilityTime = 0;
  async function availableAgents() {
    if (!agentAvailability || Date.now() - agentAvailabilityTime > 30000) {
      agentAvailabilityTime = Date.now();
      agentAvailability = detectAgents();
    }
    return agentAvailability;
  }
  let rojoProcess = null;
  let rojoLogs = [];
  let setupProcess = null;
  let setupState = { running: false, ok: null, logs: [], finishedAt: null };

  function pushSetupLog(chunk) {
    for (const line of chunk.split(/\r?\n/)) {
      const clean = line.trim();
      if (!clean) continue;
      setupState.logs.push(clean);
      if (setupState.logs.length > 60) {
        setupState.logs = setupState.logs.slice(-60);
      }
    }
  }

  function stopSetup() {
    if (setupProcess && !setupProcess.killed) {
      setupProcess.kill();
      setupProcess = null;
      setupState.running = false;
    }
  }

  function pushLog(line) {
    const clean = line.trim();
    if (!clean) return;
    rojoLogs.push(`[${new Date().toLocaleTimeString()}] ${clean}`);
    if (rojoLogs.length > 40) {
      rojoLogs = rojoLogs.slice(-40);
    }
  }

  function stopRojo() {
    if (rojoProcess && !rojoProcess.killed) {
      rojoProcess.kill();
      rojoProcess = null;
      pushLog("Stopped Rojo live sync.");
    }
  }

  function readConfig() {
    const configPath = getConfigPath(root);
    return JSON.parse(fs.readFileSync(configPath, "utf8"));
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = urlObj.pathname;

    try {
      // Only pages served by this loopback server may control local agents or write files.
      const port = req.socket.localPort;
      const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`];
      if (!allowedHosts.includes(req.headers.host) || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) || req.headers["sec-fetch-site"] === "cross-site") {
        return sendJson(res, 403, { error: "Open the companion panel on localhost to use this action." });
      }
      if (pathname === "/api/session" && req.method === "GET") return sendJson(res, 200, { csrfToken });
      if (pathname.startsWith("/api/") && !["GET", "HEAD"].includes(req.method)) {
        const token = Buffer.from(req.headers["x-studio-token"] || "");
        const expected = Buffer.from(csrfToken);
        if (token.length !== expected.length || !timingSafeEqual(token, expected)) return sendJson(res, 403, { error: "The panel session expired. Reload and try again." });
        if (!req.headers["content-type"]?.startsWith("application/json")) return sendJson(res, 415, { error: "Send this action as JSON." });
        if (
          bridge.busy &&
          (pathname.startsWith("/api/games") ||
            [
              "/api/config",
              "/api/snapshots",
              "/api/snapshots/restore",
              "/api/snapshots/undo",
              "/api/rojo/build",
              "/api/agents/connection",
            ].includes(pathname))
        ) {
          return sendJson(res, 409, {
            error: "Your agent is working. Let it finish or stop the request before changing the world.",
          });
        }
      }
      if (pathname === "/api/agents" && req.method === "GET") {
        return sendJson(res, 200, {
          connection: publicConnection(store.read("connection", null)),
          agents: await availableAgents(),
          modelPresets: API_MODEL_PRESETS,
        });
      }
      if (pathname === "/api/agents/connection" && req.method === "PUT") {
        const connection = validateConnection(await readJsonBody(req), store.read("connection", null));
        store.write("connection", connection);
        return sendJson(res, 200, { connection: publicConnection(connection) });
      }
      if (pathname === "/api/agents/connection" && req.method === "DELETE") {
        store.write("connection", null);
        return sendJson(res, 200, { connection: null });
      }
      if (pathname === "/api/agent/runs" && req.method === "GET") return sendJson(res, 200, { runs: bridge.history(), busy: bridge.busy });
      if (pathname === "/api/agent/runs" && req.method === "POST") {
        const body = await readJsonBody(req);
        return sendJson(res, 202, { run: bridge.start(body.prompt) });
      }
      const cancel = pathname.match(/^\/api\/agent\/runs\/([a-f0-9-]+)\/cancel$/);
      if (cancel && req.method === "POST") return sendJson(res, 200, bridge.cancel(cancel[1]));
      if (pathname === "/api/ideas" && req.method === "GET") return sendJson(res, 200, { ideas: store.listIdeas() });
      if (pathname === "/api/ideas" && req.method === "POST") return sendJson(res, 201, { idea: store.saveIdea(await readJsonBody(req)) });
      const idea = pathname.match(/^\/api\/ideas\/([a-f0-9-]+)$/);
      if (idea && req.method === "PUT") return sendJson(res, 200, { idea: store.saveIdea(await readJsonBody(req), idea[1]) });
      if (idea && req.method === "DELETE") { store.deleteIdea(idea[1]); return sendJson(res, 200, { ok: true }); }
      // Game library routes (create, switch, rename, delete games)
      if (pathname === "/api/games" && req.method === "GET") {
        return sendJson(res, 200, gameLibrary.listGames());
      }
      if (pathname === "/api/games" && req.method === "POST") {
        const body = await readJsonBody(req);
        return sendJson(res, 201, { ok: true, ...gameLibrary.createGame(body) });
      }
      const activateGame = pathname.match(/^\/api\/games\/([a-f0-9-]+)\/activate$/);
      if (activateGame && req.method === "POST") {
        return sendJson(res, 200, { ok: true, ...gameLibrary.switchGame(activateGame[1]) });
      }
      const gameRoute = pathname.match(/^\/api\/games\/([a-f0-9-]+)$/);
      if (gameRoute && req.method === "PUT") {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, ...gameLibrary.renameGame(gameRoute[1], body.title) });
      }
      if (gameRoute && req.method === "DELETE") {
        return sendJson(res, 200, { ok: true, ...gameLibrary.deleteGame(gameRoute[1]) });
      }

      // Guided one-click setup routes
      if (pathname === "/api/setup/status" && req.method === "GET") {
        return sendJson(res, 200, setupState);
      }
      if (pathname === "/api/setup/run" && req.method === "POST") {
        if (setupState.running) {
          return sendJson(res, 200, { ok: true, running: true, message: "Setup is already running!" });
        }
        const body = await readJsonBody(req);
        const setupScript = path.join(REPO_ROOT, "scripts", "setup.mjs");
        const args = [setupScript];
        if (body.installRokit !== false) {
          args.push("--install-rokit");
        }
        setupState = {
          running: true,
          ok: null,
          logs: ["Starting guided Roblox Studio tools setup…"],
          finishedAt: null,
        };
        setupProcess = spawn(process.execPath, args, {
          cwd: root,
          env: withRokitEnv(),
          stdio: ["ignore", "pipe", "pipe"],
          shell: false,
        });
        setupProcess.stdout.on("data", (d) => pushSetupLog(d.toString("utf8")));
        setupProcess.stderr.on("data", (d) => pushSetupLog(d.toString("utf8")));
        setupProcess.on("error", (err) => {
          pushSetupLog(`Setup could not start: ${err.message}`);
          setupState.running = false;
          setupState.ok = false;
          setupState.finishedAt = new Date().toISOString();
          setupProcess = null;
        });
        setupProcess.on("exit", (code) => {
          setupState.running = false;
          setupState.ok = code === 0;
          setupState.finishedAt = new Date().toISOString();
          setupProcess = null;
        });
        return sendJson(res, 202, { ok: true, running: true, message: "Started guided setup!" });
      }

      // Game API routes
      if (pathname === "/api/status" && req.method === "GET") {
        const config = readConfig();
        const rokit = checkToolVersion("rokit");
        const rojo = checkToolVersion("rojo");
        const studio = detectRobloxStudio();
        const snapshots = listSnapshots({ root, limit: 20 });
        const validation = validateProject(root);
        const library = gameLibrary.listGames();

        return sendJson(res, 200, {
          gameTitle: config.game?.title || "Roblox Party",
          theme: config.game?.theme || "candy",
          activeGameId: library.activeId,
          gameCount: library.games.length,
          rokitInstalled: rokit.installed,
          rojoInstalled: rojo.installed,
          rojoVersion: rojo.version,
          rojoRunning: Boolean(rojoProcess && !rojoProcess.killed),
          rojoLogs,
          rbxlExists: fs.existsSync(path.join(root, "roblox-party.rbxl")),
          studioInstalled: studio.installed,
          snapshotCount: snapshots.length,
          availableMinigames: validation.availableMinigames,
          validationOk: validation.ok,
          platform: process.platform,
        });
      }

      if (pathname === "/api/config" && req.method === "GET") {
        return sendJson(res, 200, { config: readConfig() });
      }

      if (pathname === "/api/config" && req.method === "PUT") {
        const body = await readJsonBody(req);
        const nextConfig = body.config ?? body;
        const check = validateGameConfig(nextConfig);
        if (!check.valid) {
          return sendJson(res, 400, {
            ok: false,
            errors: check.errors,
          });
        }

        const configPath = getConfigPath(root);
        fs.writeFileSync(configPath, `${JSON.stringify(nextConfig, null, 2)}\n`, "utf8");
        gameLibrary.syncActiveGameMetadata();

        let snapshotResult = null;
        if (body.autoSave !== false) {
          try {
            snapshotResult = createSnapshot(
              body.saveLabel || `Panel update: ${nextConfig.game.title}`,
              { root }
            );
          } catch (err) {
            if (err.message.includes("staged changes outside")) {
              return sendJson(res, 409, { ok: false, error: err.message });
            }
            // Non-fatal if repo is not a git repo
          }
        }

        return sendJson(res, 200, {
          ok: true,
          config: nextConfig,
          snapshot: snapshotResult,
        });
      }

      if (pathname === "/api/validate" && req.method === "POST") {
        return sendJson(res, 200, validateProject(root));
      }

      if (pathname === "/api/snapshots" && req.method === "GET") {
        return sendJson(res, 200, { snapshots: listSnapshots({ root, limit: 25 }) });
      }

      if (pathname === "/api/snapshots" && req.method === "POST") {
        const body = await readJsonBody(req);
        const label = typeof body.label === "string" && body.label.trim()
          ? body.label.trim()
          : "Emily's Savepoint";
        const result = createSnapshot(label, { root, forceEmpty: true });
        return sendJson(res, 200, { ok: true, snapshot: result });
      }

      if (pathname === "/api/snapshots/restore" && req.method === "POST") {
        const body = await readJsonBody(req);
        if (!body.hash || typeof body.hash !== "string") {
          return sendJson(res, 400, { ok: false, error: "Missing savepoint hash." });
        }
        const result = restoreSnapshot(body.hash, { root });
        gameLibrary.syncActiveGameMetadata();
        return sendJson(res, 200, {
          ok: true,
          result,
          config: readConfig(),
        });
      }

      if (pathname === "/api/snapshots/undo" && req.method === "POST") {
        const result = undoLastChange({ root });
        gameLibrary.syncActiveGameMetadata();
        return sendJson(res, 200, {
          ok: true,
          result,
          config: readConfig(),
        });
      }

      if (pathname === "/api/rojo/start" && req.method === "POST") {
        if (rojoProcess && !rojoProcess.killed) {
          return sendJson(res, 200, { ok: true, running: true, message: "Rojo live sync is already running!" });
        }
        const rojo = checkToolVersion("rojo");
        if (!rojo.installed) {
          return sendJson(res, 400, {
            ok: false,
            error: "Rojo is not installed yet. Run `npm run setup` first!",
          });
        }
        const bin = resolveToolBinary("rojo");
        rojoLogs = [];
        rojoProcess = spawn(bin, ["serve", "default.project.json"], {
          cwd: root,
          env: withRokitEnv(),
          stdio: ["ignore", "pipe", "pipe"],
          shell: false,
        });
        rojoProcess.stdout.on("data", (d) => pushLog(d.toString("utf8")));
        rojoProcess.stderr.on("data", (d) => pushLog(d.toString("utf8")));
        rojoProcess.on("exit", (code) => {
          pushLog(`Rojo exited (code ${code ?? 0}).`);
          rojoProcess = null;
        });
        pushLog("Started Rojo live sync on port 34872!");
        return sendJson(res, 200, { ok: true, running: true, message: "Rojo live sync started!" });
      }

      if (pathname === "/api/rojo/stop" && req.method === "POST") {
        stopRojo();
        return sendJson(res, 200, { ok: true, running: false, message: "Rojo live sync stopped." });
      }

      if (pathname === "/api/rojo/build" && req.method === "POST") {
        const rojo = checkToolVersion("rojo");
        if (!rojo.installed) {
          return sendJson(res, 400, {
            ok: false,
            error: "Rojo is not installed yet. Run `npm run setup` first!",
          });
        }
        const resBuild = runCommand(
          "rojo",
          ["build", "default.project.json", "--output", "roblox-party.rbxl"],
          { cwd: root }
        );
        if (!resBuild.ok) {
          return sendJson(res, 500, {
            ok: false,
            error: resBuild.stderr || resBuild.stdout || "Rojo build failed.",
          });
        }
        return sendJson(res, 200, {
          ok: true,
          message: "Built roblox-party.rbxl! Double-click it to open in Roblox Studio.",
        });
      }

      // Static files from studio-panel/public
      const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const safePath = path.resolve(PUBLIC_DIR, relPath);
      if (!safePath.startsWith(`${PUBLIC_DIR}${path.sep}`) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
        return sendJson(res, 404, { error: "Not found" });
      }

      const ext = path.extname(safePath);
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      fs.createReadStream(safePath).pipe(res);
    } catch (err) {
      sendJson(res, err.statusCode || 500, { ok: false, error: err.message || "Unexpected server error." });
    }
  });

  server.on("close", () => {
    stopSetup();
    stopRojo();
    bridge.shutdown();
  });

  return { server, stopRojo, stopSetup, stopAgent: () => bridge.shutdown() };
}

function openBrowser(url) {
  if (process.env.NO_OPEN === "1") return;
  if (process.platform === "darwin") {
    spawn("open", [url], { stdio: "ignore", detached: true }).unref();
  } else if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { stdio: "ignore", detached: true }).unref();
  } else {
    spawn("xdg-open", [url], { stdio: "ignore", detached: true }).unref();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3487;
  const host = "127.0.0.1";
  const { server, stopRojo, stopAgent } = createStudioPanelServer({ root: REPO_ROOT });

  server.listen(port, host, () => {
    const url = `http://${host}:${port}`;
    console.log(`\n✨ Emily's Roblox Companion Control Panel is running!`);
    console.log(`   Open: ${url}`);
    console.log(`   Press Ctrl+C to stop.\n`);
    openBrowser(url);
  });

  const cleanup = () => {
    stopAgent();
    stopRojo();
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}
