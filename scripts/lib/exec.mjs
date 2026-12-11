import { spawnSync } from "node:child_process";
import { getRokitBinDir, resolveToolBinary } from "./paths.mjs";

export function withRokitEnv(baseEnv = process.env) {
  const rokitBin = getRokitBinDir();
  const sep = process.platform === "win32" ? ";" : ":";
  const currentPath = baseEnv.PATH || baseEnv.Path || "";
  const hasRokit = currentPath.split(sep).includes(rokitBin);
  return {
    ...baseEnv,
    PATH: hasRokit ? currentPath : `${rokitBin}${sep}${currentPath}`,
  };
}

export function runCommand(binary, args = [], options = {}) {
  const resolved = resolveToolBinary(binary);
  const result = spawnSync(resolved, args, {
    encoding: "utf8",
    env: withRokitEnv(options.env),
    cwd: options.cwd,
    stdio: options.stdio ?? "pipe",
    shell: false,
  });

  return {
    ok: result.status === 0 && !result.error,
    status: result.status ?? -1,
    stdout: (result.stdout || "").trim(),
    stderr: (result.stderr || "").trim(),
    error: result.error || null,
    binary: resolved,
  };
}

export function checkToolVersion(toolName, versionFlag = "--version") {
  const res = runCommand(toolName, [versionFlag]);
  if (!res.ok) {
    return { installed: false, version: null, binary: res.binary };
  }
  const firstLine = (res.stdout || res.stderr).split(/\r?\n/)[0] || "installed";
  return { installed: true, version: firstLine, binary: res.binary };
}
