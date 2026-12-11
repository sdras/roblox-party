import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateGameConfig } from "../scripts/lib/config-validator.mjs";
import { checkToolVersion, runCommand, withRokitEnv } from "../scripts/lib/exec.mjs";
import { detectRobloxStudio, getConfigPath, REPO_ROOT, resolveToolBinary } from "../scripts/lib/paths.mjs";
import { createSnapshot, listSnapshots, restoreSnapshot } from "../scripts/snapshot.mjs";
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
  let rojoProcess = null;
  let rojoLogs = [];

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
      // API routes
      if (pathname === "/api/status" && req.method === "GET") {
        const config = readConfig();
        const rojo = checkToolVersion("rojo");
        const studio = detectRobloxStudio();
        const snapshots = listSnapshots({ root, limit: 20 });
        const validation = validateProject(root);

        return sendJson(res, 200, {
          gameTitle: config.game?.title || "Roblox Party",
          theme: config.game?.theme || "candy",
          rojoInstalled: rojo.installed,
          rojoVersion: rojo.version,
          rojoRunning: Boolean(rojoProcess && !rojoProcess.killed),
          rojoLogs,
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

        let snapshotResult = null;
        if (body.autoSave !== false) {
          try {
            snapshotResult = createSnapshot(
              body.saveLabel || `Panel update: ${nextConfig.game.title}`,
              { root }
            );
          } catch {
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
      if (!safePath.startsWith(PUBLIC_DIR) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
        return sendJson(res, 404, { error: "Not found" });
      }

      const ext = path.extname(safePath);
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      fs.createReadStream(safePath).pipe(res);
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err.message || "Unexpected server error." });
    }
  });

  server.on("close", () => {
    stopRojo();
  });

  return { server, stopRojo };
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
  const { server, stopRojo } = createStudioPanelServer({ root: REPO_ROOT });

  server.listen(port, host, () => {
    const url = `http://${host}:${port}`;
    console.log(`\n✨ Emily's Roblox Companion Control Panel is running!`);
    console.log(`   Open: ${url}`);
    console.log(`   Press Ctrl+C to stop.\n`);
    openBrowser(url);
  });

  const cleanup = () => {
    stopRojo();
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}
