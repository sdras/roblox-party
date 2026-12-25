--!strict
--[[
	WorldBuilder
	Reads GameConfig.json and builds the starter Party Plaza and world pieces
	inside Workspace/PartyGenerated so Emily's manual Studio creations stay untouched.
]]

local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local ColorUtils = require(PartyKit:WaitForChild("ColorUtils"))
local WorldPrimitives = require(PartyKit:WaitForChild("WorldPrimitives"))

local WorldBuilder = {}

local GENERATED_FOLDER_NAME = "PartyGenerated"

local function applyThemeAndLighting(config: { [string]: any })
	local gameCfg = config.game or {}
	local theme = ColorUtils.getTheme(gameCfg.theme)

	Lighting.ClockTime = tonumber(gameCfg.clockTime) or 14
	Lighting.Brightness = theme.brightness
	Lighting.Ambient = ColorUtils.fromHex(theme.ambient)
	Lighting.OutdoorAmbient = ColorUtils.fromHex(theme.outdoorAmbient)
	Lighting.FogColor = ColorUtils.fromHex(theme.fogColor)
	Lighting.FogEnd = 700

	Workspace.Gravity = tonumber(gameCfg.gravity) or 196.2
end

local function buildWelcomeArch(parent: Instance, hubCfg: { [string]: any }, accentColor: Color3, hubSize: number)
	local half = hubSize / 2
	local archZ = -math.min(24, math.max(10, half - 6))
	local archHalfWidth = math.min(12, math.max(7, half - 5))

	local leftPillar = WorldPrimitives.createPart({
		name = "ArchLeft",
		size = Vector3.new(2.5, 16, 2.5),
		position = Vector3.new(-archHalfWidth, 9, archZ),
		color = accentColor,
		material = Enum.Material.Neon,
		parent = parent,
	})

	WorldPrimitives.createPart({
		name = "ArchRight",
		size = Vector3.new(2.5, 16, 2.5),
		position = Vector3.new(archHalfWidth, 9, archZ),
		color = accentColor,
		material = Enum.Material.Neon,
		parent = parent,
	})

	local banner = WorldPrimitives.createPart({
		name = "WelcomeBanner",
		size = Vector3.new(archHalfWidth * 2 + 2.5, 4.5, 2.5),
		position = Vector3.new(0, 17.5, archZ),
		color = Color3.fromRGB(36, 28, 62),
		material = Enum.Material.SmoothPlastic,
		parent = parent,
	})

	local surfaceGui = Instance.new("SurfaceGui")
	surfaceGui.Face = Enum.NormalId.Front
	surfaceGui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	surfaceGui.PixelsPerStud = 30
	surfaceGui.Parent = banner

	local label = Instance.new("TextLabel")
	label.Size = UDim2.new(1, 0, 1, 0)
	label.BackgroundTransparency = 1
	label.Text = tostring(hubCfg.welcomeSign or "Welcome to Emily's Party Plaza!")
	label.TextColor3 = Color3.fromRGB(255, 255, 255)
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.Parent = surfaceGui

	local backGui = surfaceGui:Clone()
	backGui.Face = Enum.NormalId.Back
	backGui.Parent = banner

	return leftPillar
end

function WorldBuilder.build(config: { [string]: any }): Folder
	applyThemeAndLighting(config)

	local existing = Workspace:FindFirstChild(GENERATED_FOLDER_NAME)
	if existing then
		existing:Destroy()
	end

	local root = Instance.new("Folder")
	root.Name = GENERATED_FOLDER_NAME
	root.Parent = Workspace

	local gameCfg = config.game or {}
	local theme = ColorUtils.getTheme(gameCfg.theme)
	local worldCfg = config.world or {}
	local hubCfg = worldCfg.hub or {}

	local hubSize = tonumber(hubCfg.size) or 84
	local floorColor = ColorUtils.fromHex(hubCfg.floorColor, ColorUtils.fromHex(theme.floorTint))
	local accentColor = ColorUtils.fromHex(hubCfg.accentColor, ColorUtils.fromHex(theme.accent))

	-- Central Party Plaza floor
	WorldPrimitives.createPart({
		name = "PartyPlazaFloor",
		size = Vector3.new(hubSize, 2, hubSize),
		position = Vector3.new(0, 0, 0),
		color = floorColor,
		material = Enum.Material.SmoothPlastic,
		parent = root,
	})

	-- Decorative border ring around the plaza
	local half = hubSize / 2
	local borderConfigs = {
		{ Vector3.new(hubSize + 4, 2.4, 2), Vector3.new(0, 0.2, -half - 1) },
		{ Vector3.new(hubSize + 4, 2.4, 2), Vector3.new(0, 0.2, half + 1) },
		{ Vector3.new(2, 2.4, hubSize + 4), Vector3.new(-half - 1, 0.2, 0) },
		{ Vector3.new(2, 2.4, hubSize + 4), Vector3.new(half + 1, 0.2, 0) },
	}
	for index, cfg in ipairs(borderConfigs) do
		WorldPrimitives.createPart({
			name = "PlazaBorder_" .. tostring(index),
			size = cfg[1],
			position = cfg[2],
			color = accentColor,
			material = Enum.Material.Neon,
			parent = root,
		})
	end

	-- SpawnLocation in the center of the plaza
	local spawnPad = Instance.new("SpawnLocation")
	spawnPad.Name = "PartySpawn"
	spawnPad.Size = Vector3.new(10, 1, 10)
	spawnPad.Position = Vector3.new(0, 1.2, 10)
	spawnPad.Anchored = true
	spawnPad.Color = accentColor
	spawnPad.Material = Enum.Material.SmoothPlastic
	spawnPad.Neutral = true
	spawnPad.Parent = root

	buildWelcomeArch(root, hubCfg, accentColor, hubSize)

	-- Build configured world pieces
	for _, spec in ipairs(worldCfg.platforms or {}) do
		WorldPrimitives.createPlatform(spec, root)
	end
	for _, spec in ipairs(worldCfg.bouncePads or {}) do
		WorldPrimitives.createBouncePad(spec, root)
	end
	for _, spec in ipairs(worldCfg.speedPads or {}) do
		WorldPrimitives.createSpeedPad(spec, root)
	end
	for _, spec in ipairs(worldCfg.collectibles or {}) do
		WorldPrimitives.createCollectible(spec, root)
	end
	for _, spec in ipairs(worldCfg.checkpoints or {}) do
		WorldPrimitives.createCheckpoint(spec, root)
	end
	for _, spec in ipairs(worldCfg.portals or {}) do
		WorldPrimitives.createPortal(spec, root)
	end
	for _, spec in ipairs(worldCfg.npcs or {}) do
		WorldPrimitives.createNpc(spec, root)
	end

	return root
end

return WorldBuilder
