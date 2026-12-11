---
name: add-minigame
description: >-
  Use this skill when Emily wants to create a new party minigame or round-based
  game mode (like Floor is Lava, Tag, Coin Rain, Hide and Seek, or Obstacle Race)
  in roblox-party.
---

# Add a New Party Minigame

Follow these steps to add a clean, self-contained minigame that plugs directly into `MinigameManager`.

## Steps

1. **Save a Time Machine checkpoint first**:
   ```bash
   node scripts/snapshot.mjs save "Before: add <minigame-name> minigame"
   ```
2. **Create `src/server/Minigames/<PascalCaseName>.luau`** using this contract:
   - Export a table with `id`, `displayName`, `description`, and `run(ctx)`.
   - Place **all** spawned minigame parts inside `ctx.arenaFolder` so `MinigameManager` automatically cleans them up when the round ends!
   - Use `ctx.broadcastBanner(text)` for countdowns and live status.
   - Use `ctx.rewardPlayer(player, amount, reason)` to award currency.
   - Reuse `WorldPrimitives` and `Tags` (`BouncePad`, `Collectible`, `Hazard`, etc.) whenever possible.

   ```luau
   --!strict
   local Players = game:GetService("Players")
   local ReplicatedStorage = game:GetService("ReplicatedStorage")

   local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
   local WorldPrimitives = require(PartyKit:WaitForChild("WorldPrimitives"))

   local MyMinigame = {
   	id = "MyMinigame",
   	displayName = "My Fun Minigame!",
   	description = "One-line kid-friendly description.",
   }

   function MyMinigame.run(ctx: { [string]: any })
   	local folder: Folder = ctx.arenaFolder
   	local duration = tonumber(ctx.roundSeconds) or 25
   	ctx.broadcastBanner("🎮 My Fun Minigame is starting!")

   	-- Build arena parts inside `folder`, run the round loop, reward players
   	task.wait(duration)
   	for _, player in ipairs(Players:GetPlayers()) do
   		ctx.rewardPlayer(player, ctx.participationReward or 5, "Great round!")
   	end
   end

   return MyMinigame
   ```

3. **Register the minigame in `src/shared/GameConfig.json`**:
   - Add `"<PascalCaseName>"` to `minigames.rotation`.
   - Ensure `minigames.enabled` is `true`.

4. **Validate and verify**:
   - Run `npm run validate`.
   - If Roblox Studio MCP is connected, check Output logs during playtest to confirm the minigame starts and cleans up with zero errors.

5. **Celebrate with Emily**:
   - Explain the rules of her new minigame in 2 fun sentences, tell her she can adjust round duration in the Companion Control Panel, and add a tiny "Peek behind the curtain" note.
