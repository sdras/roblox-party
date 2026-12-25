--!strict
--[[
	ColorDrop Minigame
	A 4x4 grid of bright party tiles appears on the plaza!
	Stand on the matching color before the other tiles disappear!
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local WorldPrimitives = require(PartyKit:WaitForChild("WorldPrimitives"))

local ColorDrop = {
	id = "ColorDrop",
	displayName = "Color Drop!",
	description = "Run onto the matching color tile before the other tiles vanish!",
}

local PALETTE = {
	{ name = "PINK", color = Color3.fromRGB(255, 94, 196) },
	{ name = "AQUA", color = Color3.fromRGB(92, 225, 230) },
	{ name = "SUNSHINE", color = Color3.fromRGB(255, 224, 102) },
	{ name = "PURPLE", color = Color3.fromRGB(165, 114, 255) },
}

local function isPlayerOnTile(player: Player, tile: BasePart): boolean
	local character = player.Character
	if not character then
		return false
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if not root or not root:IsA("BasePart") then
		return false
	end
	local delta = root.Position - tile.Position
	local halfX = tile.Size.X * 0.55
	local halfZ = tile.Size.Z * 0.55
	return math.abs(delta.X) <= halfX and math.abs(delta.Z) <= halfZ and delta.Y >= -1 and delta.Y <= 10
end

function ColorDrop.run(ctx: { [string]: any })
	local folder: Folder = ctx.arenaFolder
	local tiles: { { part: Part, colorName: string } } = {}
	local hubSize = (ctx.config and ctx.config.world and ctx.config.world.hub and tonumber(ctx.config.world.hub.size)) or 84
	local roundSeconds = tonumber(ctx.roundSeconds) or 25
	local waves = math.clamp(math.floor((roundSeconds - 4) / 6.5), 2, 5)

	local maxSpan = math.min(42, math.max(20, hubSize - 10))
	local spacing = maxSpan / 4
	local tileSize = spacing - 0.6
	local origin = Vector3.new(0, 2.6, 0)

	for row = 1, 4 do
		for col = 1, 4 do
			local choice = PALETTE[((row + col) % #PALETTE) + 1]
			local x = origin.X + (col - 2.5) * spacing
			local z = origin.Z + (row - 2.5) * spacing
			local tile = WorldPrimitives.createPart({
				name = string.format("ColorTile_%d_%d", row, col),
				size = Vector3.new(tileSize, 1.4, tileSize),
				position = Vector3.new(x, origin.Y, z),
				color = choice.color,
				material = Enum.Material.Neon,
				parent = folder,
			})
			table.insert(tiles, { part = tile, colorName = choice.name })
		end
	end

	ctx.broadcastBanner("🎨 COLOR DROP! Step onto the glowing party tiles!")
	task.wait(4)

	local anyWins: { [Player]: boolean } = {}
	for wave = 1, waves do
		local target = PALETTE[math.random(1, #PALETTE)]

		for countdown = 4, 1, -1 do
			ctx.broadcastBanner(
				string.format("🎨 Wave %d/%d: Stand on %s! (%ds)", wave, waves, target.name, countdown)
			)
			task.wait(1)
		end

		-- Hide non-matching tiles briefly
		for _, entry in ipairs(tiles) do
			if entry.colorName ~= target.name then
				entry.part.Transparency = 0.85
				entry.part.CanCollide = false
			end
		end

		ctx.broadcastBanner(string.format("✨ Safe color: %s!", target.name))

		for _, player in ipairs(Players:GetPlayers()) do
			local safe = false
			for _, entry in ipairs(tiles) do
				if entry.colorName == target.name and isPlayerOnTile(player, entry.part) then
					safe = true
					break
				end
			end
			if safe then
				anyWins[player] = true
				ctx.rewardPlayer(player, ctx.winReward or 15, "Color Drop winner!")
			end
		end

		task.wait(2.5)

		-- Restore tiles for next wave
		for _, entry in ipairs(tiles) do
			entry.part.Transparency = 0
			entry.part.CanCollide = true
		end
	end

	for _, player in ipairs(Players:GetPlayers()) do
		if not anyWins[player] then
			ctx.rewardPlayer(player, ctx.participationReward or 5, "Color Drop fun!")
		end
	end

	ctx.broadcastBanner("🎉 Color Drop finished! Awesome reflexes!")
end

return ColorDrop
