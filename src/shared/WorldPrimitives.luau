--!strict
--[[
	PartyKit WorldPrimitives
	Reusable "Lego brick" constructors for platforms, bounce pads, speed pads,
	collectibles, checkpoints, portals, and friendly NPCs.
]]

local CollectionService = game:GetService("CollectionService")

local ColorUtils = require(script.Parent.ColorUtils)
local Tags = require(script.Parent.Tags)

local WorldPrimitives = {}

function WorldPrimitives.toVector3(coords: { number }?, fallback: Vector3): Vector3
	if type(coords) == "table" and #coords >= 3 then
		return Vector3.new(coords[1], coords[2], coords[3])
	end
	return fallback
end

function WorldPrimitives.addLabel(parent: Instance, text: string, textColor: Color3?, heightOffset: number?): BillboardGui
	local gui = Instance.new("BillboardGui")
	gui.Name = "PartyLabel"
	gui.Size = UDim2.new(0, 220, 0, 44)
	gui.StudsOffset = Vector3.new(0, heightOffset or 3.5, 0)
	gui.AlwaysOnTop = true
	gui.MaxDistance = 80
	gui.Parent = parent

	local label = Instance.new("TextLabel")
	label.Size = UDim2.new(1, 0, 1, 0)
	label.BackgroundTransparency = 0.25
	label.BackgroundColor3 = Color3.fromRGB(30, 24, 52)
	label.Text = text
	label.TextColor3 = textColor or Color3.fromRGB(255, 255, 255)
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.Parent = gui

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 10)
	corner.Parent = label

	local padding = Instance.new("UIPadding")
	padding.PaddingLeft = UDim.new(0, 8)
	padding.PaddingRight = UDim.new(0, 8)
	padding.Parent = label

	return gui
end

function WorldPrimitives.createPart(options: {
	name: string,
	size: Vector3,
	position: Vector3,
	color: Color3,
	material: Enum.Material?,
	shape: Enum.PartType?,
	canCollide: boolean?,
	transparency: number?,
	parent: Instance?,
}): Part
	local part = Instance.new("Part")
	part.Name = options.name
	part.Size = options.size
	part.Position = options.position
	part.Color = options.color
	part.Material = options.material or Enum.Material.SmoothPlastic
	part.Shape = options.shape or Enum.PartType.Block
	part.Anchored = true
	part.CanCollide = if options.canCollide ~= nil then options.canCollide else true
	part.Transparency = options.transparency or 0
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	if options.parent then
		part.Parent = options.parent
	end
	return part
end

function WorldPrimitives.createPlatform(spec: { [string]: any }, parent: Instance): Part
	local part = WorldPrimitives.createPart({
		name = spec.name or spec.id or "Platform",
		size = WorldPrimitives.toVector3(spec.size, Vector3.new(12, 2, 12)),
		position = WorldPrimitives.toVector3(spec.position, Vector3.new(0, 6, -50)),
		color = ColorUtils.fromHex(spec.color, Color3.fromRGB(255, 156, 227)),
		material = Enum.Material.SmoothPlastic,
		parent = parent,
	})

	if spec.motion == "moving" then
		local offset = WorldPrimitives.toVector3(spec.moveOffset, Vector3.new(12, 0, 0))
		part:SetAttribute("MoveOffset", offset)
		part:SetAttribute("MoveSpeed", tonumber(spec.moveSpeed) or 1.5)
		CollectionService:AddTag(part, Tags.MovingPlatform)
	elseif spec.motion == "spinning" then
		part:SetAttribute("SpinSpeed", tonumber(spec.spinSpeed) or 1.2)
		CollectionService:AddTag(part, Tags.SpinningPart)
	end

	return part
end

function WorldPrimitives.createBouncePad(spec: { [string]: any }, parent: Instance): Part
	local part = WorldPrimitives.createPart({
		name = spec.name or spec.id or "BouncePad",
		size = WorldPrimitives.toVector3(spec.size, Vector3.new(8, 1.5, 8)),
		position = WorldPrimitives.toVector3(spec.position, Vector3.new(-20, 1.5, -10)),
		color = ColorUtils.fromHex(spec.color, Color3.fromRGB(255, 94, 196)),
		material = Enum.Material.Neon,
		parent = parent,
	})
	part:SetAttribute("BouncePower", tonumber(spec.power) or 105)
	WorldPrimitives.addLabel(part, "BOUNCE!", Color3.fromRGB(255, 255, 255), 3)
	CollectionService:AddTag(part, Tags.BouncePad)
	return part
end

function WorldPrimitives.createSpeedPad(spec: { [string]: any }, parent: Instance): Part
	local part = WorldPrimitives.createPart({
		name = spec.name or spec.id or "SpeedPad",
		size = WorldPrimitives.toVector3(spec.size, Vector3.new(8, 1, 14)),
		position = WorldPrimitives.toVector3(spec.position, Vector3.new(20, 1.2, -10)),
		color = ColorUtils.fromHex(spec.color, Color3.fromRGB(91, 255, 176)),
		material = Enum.Material.Neon,
		parent = parent,
	})
	part:SetAttribute("BoostSpeed", tonumber(spec.boostSpeed) or 40)
	part:SetAttribute("BoostDuration", tonumber(spec.duration) or 5)
	WorldPrimitives.addLabel(part, "TURBO!", Color3.fromRGB(255, 255, 255), 3)
	CollectionService:AddTag(part, Tags.SpeedPad)
	return part
end

function WorldPrimitives.createCollectible(spec: { [string]: any }, parent: Instance): Part
	local part = WorldPrimitives.createPart({
		name = spec.id or "CollectibleStar",
		size = Vector3.new(3, 3, 3),
		position = WorldPrimitives.toVector3(spec.position, Vector3.new(0, 5, 0)),
		color = ColorUtils.fromHex(spec.color, Color3.fromRGB(255, 217, 61)),
		material = Enum.Material.Neon,
		shape = Enum.PartType.Ball,
		canCollide = false,
		parent = parent,
	})
	part:SetAttribute("Value", tonumber(spec.value) or 5)
	part:SetAttribute("RespawnSeconds", tonumber(spec.respawnSeconds) or 10)
	part:SetAttribute("SpinSpeed", 2.2)

	local light = Instance.new("PointLight")
	light.Color = part.Color
	light.Range = 10
	light.Brightness = 1.6
	light.Parent = part

	CollectionService:AddTag(part, Tags.Collectible)
	CollectionService:AddTag(part, Tags.SpinningPart)
	return part
end

function WorldPrimitives.createCheckpoint(spec: { [string]: any }, parent: Instance): Part
	local part = WorldPrimitives.createPart({
		name = spec.name or spec.id or "Checkpoint",
		size = Vector3.new(8, 1, 8),
		position = WorldPrimitives.toVector3(spec.position, Vector3.new(0, 1.2, -30)),
		color = ColorUtils.fromHex(spec.color, Color3.fromRGB(122, 231, 255)),
		material = Enum.Material.Neon,
		parent = parent,
	})
	part:SetAttribute("CheckpointOrder", tonumber(spec.order) or 1)
	part:SetAttribute("CheckpointName", spec.name or "Checkpoint")
	WorldPrimitives.addLabel(part, spec.name or "Checkpoint", Color3.fromRGB(255, 255, 255), 3.5)
	CollectionService:AddTag(part, Tags.Checkpoint)
	return part
end

function WorldPrimitives.createPortal(spec: { [string]: any }, parent: Instance): Part
	local part = WorldPrimitives.createPart({
		name = spec.name or spec.id or "Portal",
		size = Vector3.new(6, 9, 1.5),
		position = WorldPrimitives.toVector3(spec.position, Vector3.new(0, 5, 0)),
		color = ColorUtils.fromHex(spec.color, Color3.fromRGB(155, 114, 255)),
		material = Enum.Material.ForceField,
		canCollide = false,
		parent = parent,
	})
	local target = WorldPrimitives.toVector3(spec.targetPosition, Vector3.new(0, 6, 0))
	part:SetAttribute("TargetPosition", target)
	WorldPrimitives.addLabel(part, spec.name or "Portal", Color3.fromRGB(255, 255, 255), 6)
	CollectionService:AddTag(part, Tags.Portal)
	return part
end

function WorldPrimitives.createNpc(spec: { [string]: any }, parent: Instance): Model
	local model = Instance.new("Model")
	model.Name = spec.name or spec.id or "FriendlyNPC"

	local basePos = WorldPrimitives.toVector3(spec.position, Vector3.new(10, 4, 10))
	local shirtColor = ColorUtils.fromHex(spec.shirtColor, Color3.fromRGB(255, 107, 214))
	local accentColor = ColorUtils.fromHex(spec.accentColor, Color3.fromRGB(255, 224, 102))

	local torso = WorldPrimitives.createPart({
		name = "Torso",
		size = Vector3.new(2.6, 2.8, 1.5),
		position = basePos,
		color = shirtColor,
		parent = model,
	})

	local head = WorldPrimitives.createPart({
		name = "Head",
		size = Vector3.new(2.2, 2.2, 2.2),
		position = basePos + Vector3.new(0, 2.6, 0),
		color = Color3.fromRGB(255, 232, 209),
		shape = Enum.PartType.Ball,
		parent = model,
	})

	WorldPrimitives.createPart({
		name = "Hat",
		size = Vector3.new(2.4, 0.7, 2.4),
		position = basePos + Vector3.new(0, 3.8, 0),
		color = accentColor,
		material = Enum.Material.Neon,
		parent = model,
	})

	WorldPrimitives.createPart({
		name = "LeftLeg",
		size = Vector3.new(1.1, 1.6, 1.2),
		position = basePos + Vector3.new(-0.7, -2.2, 0),
		color = accentColor,
		parent = model,
	})

	WorldPrimitives.createPart({
		name = "RightLeg",
		size = Vector3.new(1.1, 1.6, 1.2),
		position = basePos + Vector3.new(0.7, -2.2, 0),
		color = accentColor,
		parent = model,
	})

	model.PrimaryPart = torso
	model:SetAttribute("NpcName", spec.name or "Friend")

	local lines = if type(spec.lines) == "table" and #spec.lines > 0
		then table.concat(spec.lines, "||")
		else "Hi! Welcome to our game!"
	model:SetAttribute("NpcLines", lines)

	WorldPrimitives.addLabel(head, spec.name or "Friend", Color3.fromRGB(255, 255, 255), 3)
	model.Parent = parent
	CollectionService:AddTag(model, Tags.NpcGreeter)

	return model
end

return WorldPrimitives
