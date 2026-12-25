import { checkToolVersion, runCommand } from "./lib/exec.mjs";
import { detectRobloxStudio, REPO_ROOT } from "./lib/paths.mjs";
import { listSnapshots, createSnapshot } from "./snapshot.mjs";
import { validateProject } from "./validate.mjs";

const isWin = process.platform === "win32";
const wantsInstallRokit = process.argv.includes("--install-rokit");

console.log("\n🎉 Welcome to Emily's Roblox Party Setup!\n");

// 1. Check Node & Git
const nodeMajor = Number(process.versions.node.split(".")[0]);
console.log(nodeMajor >= 20 ? `✅ Node.js ${process.versions.node}` : `⚠️  Node.js ${process.versions.node} (Node 20+ recommended)`);

const git = checkToolVersion("git");
console.log(git.installed ? `✅ Git (${git.version})` : "❌ Git not found — install from https://git-scm.com/");

// 2. Check Roblox Studio
const studio = detectRobloxStudio();
if (studio.installed) {
  console.log(`✅ Roblox Studio found at ${studio.path}`);
} else {
  console.log("⚠️  Roblox Studio not detected yet.");
  console.log("   Download it free from: https://create.roblox.com/");
}

// 3. Check Rokit & install pinned tools
let rokit = checkToolVersion("rokit");
if (!rokit.installed && wantsInstallRokit) {
  console.log("\n📦 Installing Rokit...");
  const installRes = isWin
    ? runCommand("powershell", [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        "Invoke-RestMethod https://raw.githubusercontent.com/rojo-rbx/rokit/main/scripts/install.ps1 | Invoke-Expression",
      ])
    : runCommand("bash", [
        "-c",
        "curl -sSf https://raw.githubusercontent.com/rojo-rbx/rokit/main/scripts/install.sh | bash",
      ]);

  if (installRes.ok) {
    rokit = checkToolVersion("rokit");
  } else {
    console.log(`⚠️  Rokit auto-install did not complete: ${installRes.stderr || installRes.stdout}`);
  }
}

if (rokit.installed) {
  console.log(`✅ Rokit (${rokit.version})`);
  console.log("📦 Installing pinned Roblox tools from rokit.toml...");
  const rokitInstall = runCommand("rokit", ["install", "--no-trust-check"], { cwd: REPO_ROOT });
  if (rokitInstall.ok) {
    console.log("✅ Rokit tools installed (Rojo, Selene, StyLua).");
  } else {
    console.log(`⚠️  rokit install reported: ${rokitInstall.stderr || rokitInstall.stdout}`);
  }
} else {
  console.log("\n⚠️  Rokit (Roblox tool manager) is not installed yet.");
  if (isWin) {
    console.log("   Run this in PowerShell (or run `npm run setup -- --install-rokit`):");
    console.log("   Invoke-RestMethod https://raw.githubusercontent.com/rojo-rbx/rokit/main/scripts/install.ps1 | Invoke-Expression");
  } else {
    console.log("   Run this in Terminal (or run `npm run setup -- --install-rokit`):");
    console.log("   curl -sSf https://raw.githubusercontent.com/rojo-rbx/rokit/main/scripts/install.sh | bash");
  }
}

// 4. Rojo Studio Plugin & initial .rbxl build
const rojo = checkToolVersion("rojo");
let rbxlBuilt = false;
if (rojo.installed) {
  console.log(`✅ Rojo (${rojo.version})`);

  const pluginRes = runCommand("rojo", ["plugin", "install"], { cwd: REPO_ROOT });
  if (pluginRes.ok) {
    console.log("✅ Rojo plugin installed into Roblox Studio!");
  } else {
    console.log(`ℹ️  Could not auto-install Rojo Studio plugin (${pluginRes.stderr || "install Roblox Studio first, then re-run npm run setup"}).`);
  }

  const buildRes = runCommand("rojo", ["build", "default.project.json", "--output", "roblox-party.rbxl"], {
    cwd: REPO_ROOT,
  });
  if (buildRes.ok) {
    rbxlBuilt = true;
    console.log("✅ Built roblox-party.rbxl — double-click it to open Emily's game in Roblox Studio!");
  } else {
    console.log(`⚠️  Could not build roblox-party.rbxl: ${buildRes.stderr}`);
  }
} else {
  console.log("ℹ️  Rojo will be ready as soon as Rokit is installed.");
}

// 5. Validate game files & Time Machine
const validation = validateProject(REPO_ROOT);
if (validation.ok) {
  console.log(`✅ Project validated (${validation.checkedLuauFiles} Luau files, ${validation.availableMinigames.length} minigames).`);
} else {
  console.log("⚠️  Validation found issues:");
  for (const err of validation.errors) {
    console.log(`   • ${err}`);
  }
}

if (git.installed) {
  const existing = listSnapshots({ limit: 5 });
  if (existing.length === 0) {
    try {
      createSnapshot("Starter Party Plaza ready!");
      console.log("✅ Created initial Time Machine savepoint.");
    } catch {
      // Ignore if outside git repo
    }
  }
}

// 6. Friendly Studio Built-in MCP checklist
const stepOne = rbxlBuilt
  ? "1. Double-click roblox-party.rbxl to open Emily's game in Roblox Studio."
  : "1. Install Rokit (`npm run setup -- --install-rokit`) so Rojo can build roblox-party.rbxl.";
console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✨ Next Steps for Emily & Sarah:

${stepOne}
2. Enable Roblox Studio's built-in AI MCP server (3 clicks!):
   • Click "Assistant" in the top-right of Roblox Studio
   • Click "..." -> "Manage MCP Servers"
   • Turn on "Enable Studio as MCP server" -> Quick Connect your AI client
3. Start Emily's Companion Control Panel (or double-click "Open Emily's Studio"):
   npm start
4. Click "Start Live Sync" in the panel, click "Connect" in Studio's Rojo
   plugin, and press Play (F5) to jump into Emily's Party Plaza!
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`);
