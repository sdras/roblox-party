# roblox-party

A joyful, kid-friendly Roblox game-making kit built for Emily — designed so she can create, remix, and playtest Roblox worlds with AI agents (Antigravity, Claude Code, Cursor) plus a simple browser Companion Control Panel.

## What's Inside

- **Playable Starter Game (`src/`)**: *Emily's Party Plaza* — complete with a themed hub, bouncy trampolines, turbo speed pads, a sky obby with moving/spinning platforms, collectibles, checkpoints, portals, friendly talking NPCs, an in-game Shop (trails, boosts, floating pet buddies), and two automatic party minigames (*Star Shower* and *Color Drop*).
- **Companion Control Panel (`studio-panel/`)**: Local browser dashboard (`npm start`) to pick themes, tweak jump/speed/gravity sliders, add NPCs/bounce pads/shop items, manage Rojo live sync, grab prompt sparks, and undo changes with the **Time Machine**.
- **AI Agent Brain (`AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `.agents/skills/`)**: Teaches coding agents to speak in warm, plain game-designer English ("Gentle Curiosity"), auto-save undo checkpoints before every edit, and build cleanly on top of `PartyKit`.
- **Safe Hybrid Studio Building**: Rojo syncs code and `GameConfig.json` live into Studio while leaving Emily's manual `Workspace` creations completely untouched (`$ignoreUnknownInstances: true`).

## Quick Start (macOS & Windows)

### Prerequisites
1. [Node.js 20+](https://nodejs.org/)
2. [Git](https://git-scm.com/)
3. [Roblox Studio](https://create.roblox.com/) (free)

### 1. Run the One-Command Setup
```bash
npm run setup
```
*(If Rokit isn't installed yet, run `npm run setup -- --install-rokit` or follow the printed 1-line command, then re-run `npm run setup`.)*

This installs pinned Roblox tools (`rojo`, `selene`, `stylua`), installs the matching Rojo plugin into Roblox Studio, validates the project, and builds a ready-to-open **`roblox-party.rbxl`** file!

### 2. Open in Roblox Studio & Enable Built-in AI MCP (3 Clicks)
1. Double-click **`roblox-party.rbxl`** to open Emily's Party Plaza in Roblox Studio.
2. In Roblox Studio's top-right corner, click **Assistant** → **`...`** → **Manage MCP Servers**.
3. Turn on **Enable Studio as MCP server** and toggle **Quick connect** for your AI coding tool (Antigravity, Claude, or Cursor).

### 3. Launch Emily's Companion Control Panel
```bash
npm start
```
Open **`http://localhost:3487`**:
1. Click **Start Live Sync** (starts Rojo).
2. In Roblox Studio, open the **Plugins** tab → **Rojo** → **Connect**.
3. Press **Play (F5)** in Roblox Studio and start playing!

Now any slider change in the Companion Panel or any creative prompt Emily gives her AI helper syncs straight into Roblox Studio — with one-click **Time Machine** undo if she ever wants to go back.

## Helpful Commands

| Command | What it does |
| --- | --- |
| `npm run setup` | Checks environment, installs Rokit/Rojo plugin, builds `roblox-party.rbxl` |
| `npm start` | Launches Emily's Companion Control Panel at `http://localhost:3487` |
| `npm run sync` | Runs `rojo serve` directly from the terminal |
| `npm run build` | Rebuilds `roblox-party.rbxl` |
| `npm run validate` | Checks `GameConfig.json`, Luau tags/modules, and runs Selene if installed |
| `npm run save -- "My note"` | Saves a named Time Machine checkpoint |
| `npm run history` | Lists recent Time Machine checkpoints |
| `npm run undo` | Safely restores the previous Time Machine checkpoint |
| `npm test` | Runs the automated test suite |

Check out [IDEA_BOOK.md](./IDEA_BOOK.md) for fun starter prompts Emily can try right away!
