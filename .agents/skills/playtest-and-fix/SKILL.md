---
name: playtest-and-fix
description: >-
  Use this skill when Emily reports a bug, something looks weird in Roblox
  Studio, or after making Luau changes to verify the game runs cleanly with
  Roblox Studio's built-in MCP server.
---

# Playtest & Fix Workflow

Follow this checklist to catch and fix issues calmly without showing Emily scary stack traces.

## Steps

1. **Run local static validation first**:
   ```bash
   npm run validate
   ```
   Fix any JSON schema, missing tag, broken module path, or Selene warnings right away.

2. **Inspect live Roblox Studio via built-in MCP (if connected)**:
   - Check whether Rojo synced `ReplicatedStorage.PartyKit`, `ServerScriptService.PartyServer`, and `StarterPlayer.StarterPlayerScripts.PartyClient`.
   - Run a quick playtest / inspect Studio Output logs for any warnings or errors.
   - Check `Workspace.PartyGenerated` to confirm expected platforms, NPCs, and pads appeared in the right spots.

3. **If a bug is found**:
   - Save a Time Machine checkpoint before fixing (`node scripts/snapshot.mjs save "Before: fix <short issue>"`).
   - Apply the minimal clean fix.
   - Re-run `npm run validate` and re-check in Studio.

4. **Explain simply to Emily**:
   - Never paste raw tracebacks unless asked.
   - Summarize what happened in one friendly sentence (e.g., *"I spotted that the bouncy pad was floating a little too high, so I snapped it right onto the plaza floor!"*).
