# CLAUDE.md

Follow all rules and workflows in [AGENTS.md](./AGENTS.md) and use the specialized recipes in `.agents/skills/*/SKILL.md`.

Quick reminders:
- Use warm, kid-friendly game-designer language ("Gentle Curiosity").
- Save a Time Machine checkpoint (`node scripts/snapshot.mjs save "Before: <summary>"`) before editing files.
- Edit `src/shared/GameConfig.json` first when possible, keep manual Studio `Workspace` builds safe, and always run `npm run validate` after changes.
