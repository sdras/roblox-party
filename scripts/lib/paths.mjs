import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, "..", "..");

export function getConfigPath(root = REPO_ROOT) {
  return path.join(root, "src", "shared", "GameConfig.json");
}

export function getProjectPath(root = REPO_ROOT) {
  return path.join(root, "default.project.json");
}

export function getRokitBinDir() {
  return path.join(os.homedir(), ".rokit", "bin");
}

export function resolveToolBinary(toolName) {
  const isWin = process.platform === "win32";
  const exeName = isWin ? `${toolName}.exe` : toolName;
  const rokitCandidate = path.join(getRokitBinDir(), exeName);

  if (fs.existsSync(rokitCandidate)) {
    return rokitCandidate;
  }

  return toolName;
}

export function detectRobloxStudio() {
  if (process.platform === "darwin") {
    const candidates = [
      "/Applications/RobloxStudio.app",
      path.join(os.homedir(), "Applications", "RobloxStudio.app"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return { installed: true, path: candidate };
      }
    }
    return { installed: false, path: null };
  }

  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    const versionsDir = path.join(localAppData, "Roblox", "Versions");
    if (fs.existsSync(versionsDir)) {
      const entries = fs.readdirSync(versionsDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const studioExe = path.join(versionsDir, entry.name, "RobloxStudioBeta.exe");
        if (fs.existsSync(studioExe)) {
          return { installed: true, path: studioExe };
        }
      }
    }
    return { installed: false, path: null };
  }

  return { installed: false, path: null };
}
