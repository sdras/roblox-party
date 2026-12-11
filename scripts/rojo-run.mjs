import { spawn } from "node:child_process";
import { withRokitEnv } from "./lib/exec.mjs";
import { REPO_ROOT, resolveToolBinary } from "./lib/paths.mjs";

const [, , mode = "serve"] = process.argv;
const rojoBin = resolveToolBinary("rojo");

const args =
  mode === "build"
    ? ["build", "default.project.json", "--output", "roblox-party.rbxl"]
    : ["serve", "default.project.json"];

console.log(`🚀 Running: ${rojoBin} ${args.join(" ")}`);

const child = spawn(rojoBin, args, {
  cwd: REPO_ROOT,
  env: withRokitEnv(),
  stdio: "inherit",
  shell: false,
});

child.on("error", (err) => {
  console.error(`❌ Could not launch Rojo (${err.message}).`);
  console.error("   Run `npm run setup` first to install Rokit & Rojo!");
  process.exit(1);
});

child.on("exit", (code) => {
  if (mode === "build" && code === 0) {
    console.log("✅ Built roblox-party.rbxl! Double-click it to open in Roblox Studio.");
  }
  process.exit(code ?? 0);
});
