--!strict
--[[
	ShopSystem
	Handles unlocking & equipping fun rewards (trails, speed boots, moon jump,
	and floating pet buddies) defined in GameConfig.json.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local ColorUtils = require(PartyKit:WaitForChild("ColorUtils"))
local Remotes = require(PartyKit:WaitForChild("Remotes"))
local PlayerManager = require(script.Parent:WaitForChild("PlayerManager"))

local ShopSystem = {}

type Inventory = {
	owned: { [string]: boolean },
	equippedByType: { [string]: string },
}

local inventories: { [Player]: Inventory } = {}
local activePets: { [Player]: Part } = {}
local itemById: { [string]: { [string]: any } } = {}
local catalog: { { [string]: any } } = {}
local defaultTrailEnabled = false
local defaultTrailColor: string? = nil

local function getInventory(player: Player): Inventory
	if not inventories[player] then
		inventories[player] = {
			owned = {},
			equippedByType = {},
		}
	end
	return inventories[player]
end

local function removePet(player: Player)
	local existing = activePets[player]
	if existing then
		existing:Destroy()
		activePets[player] = nil
	end
end

local function spawnPet(player: Player, item: { [string]: any })
	removePet(player)

	local pet = Instance.new("Part")
	pet.Name = "FloatingPet_" .. player.Name
	pet.Size = Vector3.new(2.2, 2.2, 2.2)
	pet.Shape = Enum.PartType.Ball
	pet.Color = ColorUtils.fromHex(item.color, Color3.fromRGB(255, 224, 102))
	pet.Material = Enum.Material.Neon
	pet.Anchored = true
	pet.CanCollide = false

	local light = Instance.new("PointLight")
	light.Color = pet.Color
	light.Range = 10
	light.Brightness = 1.4
	light.Parent = pet

	local sparkles = Instance.new("Sparkles")
	sparkles.SparkleColor = pet.Color
	sparkles.Parent = pet

	local character = player.Character
	if character and character.PrimaryPart then
		pet.Position = character.PrimaryPart.Position + Vector3.new(3, 3, 0)
	else
		pet.Position = Vector3.new(0, 8, 0)
	end

	pet.Parent = Workspace
	activePets[player] = pet
end

local function applyEquippedEffects(player: Player)
	local inv = getInventory(player)

	local speedBonus = 0
	local jumpBonus = 0

	local speedId = inv.equippedByType["speed"]
	if speedId and itemById[speedId] then
		speedBonus = tonumber(itemById[speedId].bonus) or 12
	end

	local jumpId = inv.equippedByType["jump"]
	if jumpId and itemById[jumpId] then
		jumpBonus = tonumber(itemById[jumpId].bonus) or 22
	end

	PlayerManager.setBonusStats(player, speedBonus, jumpBonus)

	local trailId = inv.equippedByType["trail"]
	if trailId and itemById[trailId] then
		local item = itemById[trailId]
		PlayerManager.applyTrail(player, item.color, item.secondaryColor)
	else
		PlayerManager.applyTrail(player, if defaultTrailEnabled then defaultTrailColor else nil, nil)
	end

	local petId = inv.equippedByType["pet"]
	if petId and itemById[petId] then
		spawnPet(player, itemById[petId])
	else
		removePet(player)
	end
end

local function serializeState(player: Player): { [string]: any }
	local inv = getInventory(player)
	return {
		catalog = catalog,
		owned = inv.owned,
		equipped = inv.equippedByType,
	}
end

local function pushState(player: Player)
	local updatedEvent = Remotes.getEvent("ShopStateUpdated")
	updatedEvent:FireClient(player, serializeState(player))
end

local function handleBuyItem(player: Player, itemId: unknown)
	if type(itemId) ~= "string" then
		return
	end
	local item = itemById[itemId]
	if not item then
		return
	end

	local inv = getInventory(player)
	local toastEvent = Remotes.getEvent("ShowToast")

	if inv.owned[itemId] then
		inv.equippedByType[item.type] = itemId
		applyEquippedEffects(player)
		pushState(player)
		toastEvent:FireClient(player, "✨ Equipped " .. tostring(item.name) .. "!")
		return
	end

	local price = tonumber(item.price) or 0
	if not PlayerManager.spendCurrency(player, price) then
		toastEvent:FireClient(player, "Collect a few more to unlock " .. tostring(item.name) .. "!")
		return
	end

	inv.owned[itemId] = true
	inv.equippedByType[item.type] = itemId
	applyEquippedEffects(player)
	pushState(player)
	toastEvent:FireClient(player, "🎉 Unlocked " .. tostring(item.name) .. "!")
end

local function handleEquipItem(player: Player, itemId: unknown)
	if type(itemId) ~= "string" then
		return
	end
	local item = itemById[itemId]
	if not item then
		return
	end

	local inv = getInventory(player)
	if not inv.owned[itemId] then
		return
	end

	if inv.equippedByType[item.type] == itemId then
		inv.equippedByType[item.type] = nil
	else
		inv.equippedByType[item.type] = itemId
	end

	applyEquippedEffects(player)
	pushState(player)
end

function ShopSystem.init(config: { [string]: any })
	catalog = config.shop or {}
	defaultTrailEnabled = config.player ~= nil and config.player.trailEnabled == true
	defaultTrailColor = if config.player then config.player.trailColor else nil
	table.clear(itemById)
	for _, item in ipairs(catalog) do
		if type(item.id) == "string" then
			itemById[item.id] = item
		end
	end

	local buyEvent = Remotes.getEvent("BuyItem")
	local equipEvent = Remotes.getEvent("EquipItem")
	local getStateFn = Remotes.getFunction("GetShopState")

	buyEvent.OnServerEvent:Connect(handleBuyItem)
	equipEvent.OnServerEvent:Connect(handleEquipItem)
	getStateFn.OnServerInvoke = function(player)
		return serializeState(player)
	end

	local function hookPlayer(player: Player)
		player.CharacterAdded:Connect(function()
			task.delay(0.2, function()
				applyEquippedEffects(player)
			end)
		end)
	end

	Players.PlayerAdded:Connect(hookPlayer)
	for _, player in ipairs(Players:GetPlayers()) do
		hookPlayer(player)
	end

	Players.PlayerRemoving:Connect(function(player)
		removePet(player)
		inventories[player] = nil
	end)

	-- Smooth bobbing motion for all active Floating Pet Buddies
	local elapsed = 0
	RunService.Heartbeat:Connect(function(dt)
		elapsed += dt
		for player, pet in pairs(activePets) do
			local character = player.Character
			local root = if character then character:FindFirstChild("HumanoidRootPart") else nil
			if root and root:IsA("BasePart") and pet.Parent then
				local bobY = math.sin(elapsed * 3.5) * 0.6
				local targetPos = (root.CFrame * CFrame.new(2.8, 2.2 + bobY, 1.5)).Position
				pet.Position = pet.Position:Lerp(targetPos, math.min(1, dt * 8))
			end
		end
	end)
end

return ShopSystem
