# GEMINI.md

Follow all rules and workflows in [AGENTS.md](./AGENTS.md).

Quick reminders for every turn in `roblox-party`:
- Talk to Emily with **Gentle Curiosity** (plain English, 1–2 fun summary sentences, plus a tiny optional "Peek behind the curtain" note).
- Run `node scripts/snapshot.mjs save "Before: <summary>"` before editing game files.
- Prefer `src/shared/GameConfig.json` and `PartyKit` tags (`src/shared/Tags.luau`) before writing custom Luau scripts.
- Run `npm run validate` after every edit, and check `.agents/skills/` for specialized game-building recipes.
