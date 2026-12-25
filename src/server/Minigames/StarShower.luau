--!strict
--[[
	StarShower Minigame
	Golden bonus stars rain onto the Party Plaza! Grab as many as you can
	before the timer runs out.
]]

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local Tags = require(PartyKit:WaitForChild("Tags"))
local WorldPrimitives = require(PartyKit:WaitForChild("WorldPrimitives"))

local StarShower = {
	id = "StarShower",
	displayName = "Star Shower!",
	description = "Glowing stars are raining on the plaza — grab as many as you can!",
}

function StarShower.run(ctx: { [string]: any })
	local duration = tonumber(ctx.roundSeconds) or 25
	local folder: Folder = ctx.arenaFolder
	local hubSize = (ctx.config and ctx.config.world and ctx.config.world.hub and tonumber(ctx.config.world.hub.size)) or 84
	local spawnRadius = math.max(10, math.floor(hubSize / 2) - 8)

	ctx.broadcastBanner("⭐ STAR SHOWER! Grab the falling stars!")

	local startTime = os.clock()
	local starColors = {
		Color3.fromRGB(255, 224, 102),
		Color3.fromRGB(255, 130, 214),
		Color3.fromRGB(122, 231, 255),
	}

	while os.clock() - startTime < duration do
		local x = math.random(-spawnRadius, spawnRadius)
		local z = math.random(-spawnRadius, spawnRadius)
		local color = starColors[math.random(1, #starColors)]

		local star = WorldPrimitives.createPart({
			name = "ShowerStar",
			size = Vector3.new(3.2, 3.2, 3.2),
			position = Vector3.new(x, 4.5, z),
			color = color,
			material = Enum.Material.Neon,
			shape = Enum.PartType.Ball,
			canCollide = false,
			parent = folder,
		})
		star:SetAttribute("Value", 5)
		star:SetAttribute("DestroyOnCollect", true)
		star:SetAttribute("SpinSpeed", 3)

		local light = Instance.new("PointLight")
		light.Color = color
		light.Range = 9
		light.Brightness = 1.5
		light.Parent = star

		CollectionService:AddTag(star, Tags.Collectible)
		CollectionService:AddTag(star, Tags.SpinningPart)

		local remaining = math.max(0, math.ceil(duration - (os.clock() - startTime)))
		ctx.broadcastBanner(string.format("⭐ STAR SHOWER! %ds left — grab the glowing stars!", remaining))
		task.wait(0.75)
	end

	for _, player in ipairs(Players:GetPlayers()) do
		ctx.rewardPlayer(player, ctx.participationReward or 5, "Star Shower fun!")
	end

	ctx.broadcastBanner("🎉 Star Shower finished! Great job everyone!")
end

return StarShower
