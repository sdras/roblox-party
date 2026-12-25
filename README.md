# roblox-party

A joyful, kid-friendly Roblox game-making kit built for Emily — designed so she can create, remix, and playtest Roblox worlds with AI agents (Antigravity, Claude Code, Cursor) plus a simple browser Companion Control Panel.

## What's Inside

- **Multi-Game Studio & Starter Templates**: Start with *Emily's Party Plaza* or spin up brand-new games from built-in templates (*Sky Obby Adventure*, *Cosmic Moon Base*, *Cozy Forest Hangout*) and switch between worlds anytime in **My games**.
- **Companion Control Panel (`studio-panel/`)**: Local browser dashboard to pick themes, tweak jump/speed/gravity sliders, create & edit NPCs/bounce pads/shop items, run one-click Roblox tools setup, manage Rojo live sync, talk to your AI helper, and undo changes with the **Time Machine**.
- **AI Agent Brain (`AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `.agents/skills/`)**: Teaches coding agents to speak in warm, plain game-designer English ("Gentle Curiosity"), auto-save undo checkpoints before every edit, and build cleanly on top of `PartyKit`.
- **Safe Hybrid Studio Building**: Rojo syncs code and `GameConfig.json` live into Studio while leaving manual `Workspace` creations completely untouched (`$ignoreUnknownInstances: true`) — so you can also attach it to any existing Roblox Studio game!

## Quick Start (No Terminal Needed!)

### Prerequisites (One-Time Free Downloads)
1. [Node.js 20+](https://nodejs.org/)
2. [Roblox Studio](https://create.roblox.com/) (free)
3. [Git](https://git-scm.com/) *(already included on macOS; used by Time Machine undo)*

### 1. Double-Click to Open Emily's Studio
- **macOS:** Double-click **`Open Emily's Studio.command`**
- **Windows:** Double-click **`Open Emily's Studio.bat`**
*(Prefer the terminal? Run `npm start`.)*

Your browser opens **`http://localhost:3487`** automatically.

### 2. One-Click Roblox Setup (Inside the Browser)
1. Click **Set up live sync** (or **How to play in Studio**) in the panel.
2. Click **Install Roblox tools & build game** — this installs Rojo, the Roblox Studio plugin, and builds **`roblox-party.rbxl`** automatically.
3. Double-click **`roblox-party.rbxl`** (or open any existing Roblox game in Roblox Studio!).

### 3. Connect & Play!
1. Click **Start live sync** in the Companion Control Panel.
2. In Roblox Studio, open **Plugins → Rojo → Connect**.
3. Press **Play (F5)** in Roblox Studio and start playing!

*(Optional — enable Roblox Studio's built-in AI MCP server in 3 clicks: **Assistant → `...` → Manage MCP Servers → Enable Studio as MCP server**.)*

Now any slider change, new game template, or creative prompt syncs straight into Roblox Studio — with one-click **Time Machine** undo if you ever want to go back.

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

## Your agent, your ideas

Open **Make a change → Agent settings** to choose how Emily connects:

- **Installed agent:** Codex, Claude Code, Gemini CLI, or another trusted local coding agent. Install and sign in to the agent once in a terminal, then restart the panel so it can find the command. Choosing it checks that it is installed; the first request checks its authentication. The panel uses the agent’s existing account and usage limits.
- **API key:** OpenAI, Anthropic, Google Gemini, or an OpenAI-compatible endpoint (including a local model server). Enter a model ID your account can access and save the connection. Keys and model access are checked on the first request. API requests can incur provider charges.

Type a change, or choose **Speak a change**, review the transcript, and press **Send to agent**. Voice never sends automatically. After a successful update, connect Rojo, then press **Stop** and **Play** in Roblox Studio. Game checks catch configuration and module errors; playtest the result in Studio to check how it behaves.

**Idea notebook** is editable. Write an original idea, save it, and reopen it later. **Make it mine** creates a personal copy of a starter idea. **Use in my game** puts the text in the request composer for editing before sending. Unfinished drafts stay in that browser; saved ideas stay in the project.

### Connections and local data

- API keys are saved in `.studio/connection.json`, with owner-only file permissions on systems that support them. This file is not encrypted. The `.studio/` directory is ignored by Git and never served by the panel. Keys are never returned to the browser. Disconnect removes the saved key.
- Notebook pages live in `.studio/ideas.json`; the last 30 requests live in `.studio/requests.json`. Back up this directory if you want to preserve the notebook when moving computers. Do not share it publicly.
- API requests include the game’s source files and up to four recent completed exchanges. Installed agents receive an isolated working copy of the game and use their own provider settings.
- The compatible API base URL must use HTTPS, except for a server on `localhost`, `127.0.0.1`, or `::1`. It should expose `/chat/completions`, support JSON mode, and return the selected model’s final text.
- **Another local agent** accepts an executable and a JSON array of arguments, never a shell command. It must read the request from standard input, edit game files in its working directory, print a final plain-text summary, and exit. Keep credentials out of arguments. On Windows, use WSL for npm `.cmd` agent launchers, or select a native executable.

### How game requests are applied

The panel saves a Time Machine checkpoint, gives the agent a temporary working copy, validates the result, and applies only `.luau` and `.json` game files under `src/`. It preserves `default.project.json` and refuses to overwrite a world that changed during the request. Failed, cancelled, and timed-out requests do not apply their staged changes. Requests time out after ten minutes, and only one can run at a time. Unrelated staged Git files must be committed or unstaged first so Time Machine cannot include them accidentally.

The API connection generates structured file changes; an installed coding agent uses its own editing tools. The panel does not publish the game or install dependencies. A custom executable remains a trusted local program with its own permissions.

Speech support depends on the browser. The panel prefers on-device recognition when the browser reports an installed language pack; otherwise the browser’s speech service may process audio online. If speech recognition is unavailable or permission is denied, typing and the operating system’s keyboard dictation remain available.

Provider references: [Codex CLI](https://developers.openai.com/codex/cli/), [Claude Code automation](https://code.claude.com/docs/en/headless), [Gemini CLI headless mode](https://geminicli.com/docs/cli/headless/), [OpenAI structured output](https://developers.openai.com/api/docs/guides/structured-outputs), [Anthropic Messages API](https://platform.claude.com/docs/en/api/messages), [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output), [browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition).

The automated tests use isolated game copies and deterministic agent responses. They do not send requests to a paid model or require microphone access.
