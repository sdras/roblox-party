--!strict
--[[
	PlayerManager
	Manages leaderstats, movement feel (walkSpeed, jumpPower), sparkle trails,
	checkpoints, and temporary boosts from GameConfig.json.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local ColorUtils = require(PartyKit:WaitForChild("ColorUtils"))
local Remotes = require(PartyKit:WaitForChild("Remotes"))

local PlayerManager = {}

type PlayerState = {
	checkpointPos: Vector3?,
	checkpointOrder: number,
	speedBonus: number,
	jumpBonus: number,
	tempSpeedOverride: number?,
	speedBoostToken: number,
	trailPrimary: string?,
	trailSecondary: string?,
}

local states: { [Player]: PlayerState } = {}
local currentConfig: { [string]: any } = {}
local currencyName = "Stars"
local currencyEmoji = "⭐"

local function getState(player: Player): PlayerState
	if not states[player] then
		states[player] = {
			checkpointPos = nil,
			checkpointOrder = 0,
			speedBonus = 0,
			jumpBonus = 0,
			tempSpeedOverride = nil,
			speedBoostToken = 0,
			trailPrimary = if currentConfig.player and currentConfig.player.trailEnabled
				then currentConfig.player.trailColor
				else nil,
			trailSecondary = nil,
		}
	end
	return states[player]
end

function PlayerManager.getCurrencyStat(player: Player): IntValue?
	local leaderstats = player:FindFirstChild("leaderstats")
	if not leaderstats then
		return nil
	end
	local stat = leaderstats:FindFirstChild(currencyName)
	if stat and stat:IsA("IntValue") then
		return stat
	end
	return nil
end

function PlayerManager.getCurrency(player: Player): number
	local stat = PlayerManager.getCurrencyStat(player)
	return if stat then stat.Value else 0
end

function PlayerManager.addCurrency(player: Player, amount: number, reason: string?)
	local stat = PlayerManager.getCurrencyStat(player)
	if not stat or amount <= 0 then
		return
	end
	stat.Value += math.floor(amount)

	local toastEvent = Remotes.getEvent("ShowToast")
	local message = if reason and reason ~= ""
		then string.format("%s +%d %s — %s", currencyEmoji, math.floor(amount), currencyName, reason)
		else string.format("%s +%d %s!", currencyEmoji, math.floor(amount), currencyName)
	toastEvent:FireClient(player, message)
end

function PlayerManager.spendCurrency(player: Player, amount: number): boolean
	local stat = PlayerManager.getCurrencyStat(player)
	if not stat or amount < 0 or stat.Value < amount then
		return false
	end
	stat.Value -= math.floor(amount)
	return true
end

function PlayerManager.applyMovementStats(player: Player)
	local character = player.Character
	if not character then
		return
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if not humanoid then
		return
	end

	local state = getState(player)
	local baseWalk = (currentConfig.player and currentConfig.player.walkSpeed) or 20
	local baseJump = (currentConfig.player and currentConfig.player.jumpPower) or 55

	humanoid.UseJumpPower = true
	humanoid.WalkSpeed = state.tempSpeedOverride or (baseWalk + state.speedBonus)
	humanoid.JumpPower = baseJump + state.jumpBonus
end

function PlayerManager.applyTrail(player: Player, primaryHex: string?, secondaryHex: string?)
	local state = getState(player)
	state.trailPrimary = primaryHex
	state.trailSecondary = secondaryHex

	local character = player.Character
	if not character then
		return
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if not root or not root:IsA("BasePart") then
		return
	end

	for _, childName in ipairs({ "PartyTrail", "PartyTrailA0", "PartyTrailA1" }) do
		local old = root:FindFirstChild(childName)
		if old then
			old:Destroy()
		end
	end

	if not primaryHex then
		return
	end

	local a0 = Instance.new("Attachment")
	a0.Name = "PartyTrailA0"
	a0.Position = Vector3.new(0, 1, 0)
	a0.Parent = root

	local a1 = Instance.new("Attachment")
	a1.Name = "PartyTrailA1"
	a1.Position = Vector3.new(0, -1, 0)
	a1.Parent = root

	local primaryColor = ColorUtils.fromHex(primaryHex, Color3.fromRGB(255, 107, 214))
	local secondaryColor = if secondaryHex
		then ColorUtils.fromHex(secondaryHex, primaryColor)
		else primaryColor

	local trail = Instance.new("Trail")
	trail.Name = "PartyTrail"
	trail.Attachment0 = a0
	trail.Attachment1 = a1
	trail.Lifetime = 0.55
	trail.MinLength = 0.1
	trail.LightEmission = 0.7
	trail.Color = ColorSequence.new(primaryColor, secondaryColor)
	trail.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.15),
		NumberSequenceKeypoint.new(1, 1),
	})
	trail.Parent = root
end

function PlayerManager.setBonusStats(player: Player, speedBonus: number, jumpBonus: number)
	local state = getState(player)
	state.speedBonus = speedBonus
	state.jumpBonus = jumpBonus
	PlayerManager.applyMovementStats(player)
end

function PlayerManager.setTempSpeedBoost(player: Player, boostSpeed: number, duration: number)
	local state = getState(player)
	state.speedBoostToken += 1
	local myToken = state.speedBoostToken
	state.tempSpeedOverride = boostSpeed
	PlayerManager.applyMovementStats(player)

	local toastEvent = Remotes.getEvent("ShowToast")
	toastEvent:FireClient(player, "⚡ Turbo speed boost!")

	task.delay(duration, function()
		if states[player] and states[player].speedBoostToken == myToken then
			states[player].tempSpeedOverride = nil
			PlayerManager.applyMovementStats(player)
		end
	end)
end

function PlayerManager.setCheckpoint(player: Player, position: Vector3, name: string, order: number)
	local state = getState(player)
	if order <= state.checkpointOrder and state.checkpointPos ~= nil then
		return
	end
	state.checkpointPos = position + Vector3.new(0, 4, 0)
	state.checkpointOrder = order

	local leaderstats = player:FindFirstChild("leaderstats")
	if leaderstats then
		local stage = leaderstats:FindFirstChild("Stage")
		if stage and stage:IsA("IntValue") then
			stage.Value = order
		end
	end

	local toastEvent = Remotes.getEvent("ShowToast")
	toastEvent:FireClient(player, string.format("🏁 Checkpoint saved: %s!", name))
end

function PlayerManager.respawnAtCheckpoint(player: Player)
	local character = player.Character
	if not character then
		return
	end
	local state = getState(player)
	local target = state.checkpointPos or Vector3.new(0, 6, 0)
	character:PivotTo(CFrame.new(target))
end

local function onCharacterAdded(player: Player, character: Model)
	task.defer(function()
		PlayerManager.applyMovementStats(player)
		local state = getState(player)
		if state.trailPrimary then
			PlayerManager.applyTrail(player, state.trailPrimary, state.trailSecondary)
		end
		if state.checkpointPos then
			task.wait(0.1)
			if character.Parent then
				character:PivotTo(CFrame.new(state.checkpointPos))
			end
		end
	end)
end

local function onPlayerAdded(player: Player)
	local leaderstats = Instance.new("Folder")
	leaderstats.Name = "leaderstats"
	leaderstats.Parent = player

	local money = Instance.new("IntValue")
	money.Name = currencyName
	money.Value = (currentConfig.player and currentConfig.player.starterCurrency) or 25
	money.Parent = leaderstats

	local stage = Instance.new("IntValue")
	stage.Name = "Stage"
	stage.Value = 0
	stage.Parent = leaderstats

	getState(player)

	player.CharacterAdded:Connect(function(character)
		onCharacterAdded(player, character)
	end)
	if player.Character then
		onCharacterAdded(player, player.Character)
	end
end

function PlayerManager.init(config: { [string]: any })
	currentConfig = config
	if config.currency then
		currencyName = config.currency.name or "Stars"
		currencyEmoji = config.currency.emoji or "⭐"
	end

	Players.PlayerAdded:Connect(onPlayerAdded)
	Players.PlayerRemoving:Connect(function(player)
		states[player] = nil
	end)

	for _, player in ipairs(Players:GetPlayers()) do
		onPlayerAdded(player)
	end
end

return PlayerManager
