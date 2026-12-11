---
name: add-world-zone
description: >-
  Use this skill when Emily wants to add a new area, island, obby course,
  trampoline park, hangout room, portal, or friendly NPC to her Roblox world.
---

# Add a World Zone or Obby Area

Follow these steps to expand Emily's world safely without overwriting anything she placed manually in Roblox Studio.

## Steps

1. **Save a Time Machine checkpoint first**:
   ```bash
   node scripts/snapshot.mjs save "Before: add <zone-name>"
   ```

2. **Check existing world layout in `src/shared/GameConfig.json`**:
   - The central Party Plaza spans roughly `X: -42..42, Z: -42..42` at `Y = 0`.
   - The starter Sky Obby stretches along `-Z` (`Z = -54` to `-112`).
   - Pick a fresh direction (`+X` east, `-X` west, `+Z` south, or higher `+Y` sky islands) so the new zone never overlaps existing platforms!

3. **Build with `GameConfig.json` entries first**:
   - Add entries to `world.platforms`, `world.bouncePads`, `world.speedPads`, `world.collectibles`, `world.checkpoints`, `world.portals`, and `world.npcs`.
   - Every entry needs a unique `id`, valid `[x, y, z]` coordinates, and `#RRGGBB` hex colors.
   - Add a **Portal** at the Plaza edge pointing to the new zone (and optionally a return portal!) so Emily can jump straight there right away.

4. **For special custom scenery** (like arches, giant cakes, castles, or custom hazards):
   - Add a clean helper function in `src/server/WorldBuilder.luau` (or a new `src/server/Zones/<ZoneName>.luau` module called from `WorldBuilder.build`) and parent all generated parts under the `PartyGenerated` folder.
   - Tag interactive parts with `CollectionService:AddTag(part, Tags.<TagName>)`.

5. **Validate & Hand Back**:
   - Run `npm run validate`.
   - Tell Emily which direction (or which glowing portal) leads to her new zone!
