--!strict
--[[
	TagBehaviors
	Brings every PartyKit CollectionService tag to life!
	Any part tagged in code OR tagged manually in Roblox Studio works automatically.
]]

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local Remotes = require(PartyKit:WaitForChild("Remotes"))
local Tags = require(PartyKit:WaitForChild("Tags"))
local PlayerManager = require(script.Parent:WaitForChild("PlayerManager"))

local TagBehaviors = {}

local function getPlayerFromHit(hit: BasePart): (Player?, Model?, BasePart?)
	local character = hit.Parent
	if not character or not character:IsA("Model") then
		return nil, nil, nil
	end
	local player = Players:GetPlayerFromCharacter(character)
	if not player then
		return nil, nil, nil
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if not root or not root:IsA("BasePart") then
		return nil, nil, nil
	end
	return player, character, root
end

local function setupBouncePad(instance: Instance)
	if not instance:IsA("BasePart") then
		return
	end
	local cooldowns: { [Player]: number } = {}

	instance.Touched:Connect(function(hit)
		local player, _, root = getPlayerFromHit(hit)
		if not player or not root then
			return
		end
		local now = os.clock()
		if cooldowns[player] and now - cooldowns[player] < 0.35 then
			return
		end
		cooldowns[player] = now

		local power = tonumber(instance:GetAttribute("BouncePower")) or 105
		local vel = root.AssemblyLinearVelocity
		root.AssemblyLinearVelocity = Vector3.new(vel.X, power, vel.Z)
	end)
end

local function setupSpeedPad(instance: Instance)
	if not instance:IsA("BasePart") then
		return
	end
	local cooldowns: { [Player]: number } = {}

	instance.Touched:Connect(function(hit)
		local player = getPlayerFromHit(hit)
		if not player then
			return
		end
		local now = os.clock()
		if cooldowns[player] and now - cooldowns[player] < 2.0 then
			return
		end
		cooldowns[player] = now

		local boostSpeed = tonumber(instance:GetAttribute("BoostSpeed")) or 40
		local duration = tonumber(instance:GetAttribute("BoostDuration")) or 5
		PlayerManager.setTempSpeedBoost(player, boostSpeed, duration)
	end)
end

local function setupHazard(instance: Instance)
	if not instance:IsA("BasePart") then
		return
	end
	local cooldowns: { [Player]: number } = {}

	instance.Touched:Connect(function(hit)
		local player = getPlayerFromHit(hit)
		if not player then
			return
		end
		local now = os.clock()
		if cooldowns[player] and now - cooldowns[player] < 1.0 then
			return
		end
		cooldowns[player] = now

		local toastEvent = Remotes.getEvent("ShowToast")
		toastEvent:FireClient(player, "Oops! Back to your last checkpoint!")
		PlayerManager.respawnAtCheckpoint(player)
	end)
end

local function setupCollectible(instance: Instance)
	if not instance:IsA("BasePart") then
		return
	end
	local collected = false

	instance.Touched:Connect(function(hit)
		if collected then
			return
		end
		local player = getPlayerFromHit(hit)
		if not player then
			return
		end

		collected = true
		local value = tonumber(instance:GetAttribute("Value")) or 5
		local respawnSeconds = tonumber(instance:GetAttribute("RespawnSeconds")) or 10
		local destroyOnCollect = instance:GetAttribute("DestroyOnCollect") == true

		PlayerManager.addCurrency(player, value)

		if destroyOnCollect then
			instance:Destroy()
			return
		end

		instance.Transparency = 1
		instance.CanTouch = false

		task.delay(respawnSeconds, function()
			if instance.Parent then
				instance.Transparency = 0
				instance.CanTouch = true
				collected = false
			end
		end)
	end)
end

local function setupCheckpoint(instance: Instance)
	if not instance:IsA("BasePart") then
		return
	end
	local touchedBy: { [Player]: boolean } = {}

	instance.Touched:Connect(function(hit)
		local player = getPlayerFromHit(hit)
		if not player or touchedBy[player] then
			return
		end
		touchedBy[player] = true

		local order = tonumber(instance:GetAttribute("CheckpointOrder")) or 1
		local name = tostring(instance:GetAttribute("CheckpointName") or instance.Name)
		PlayerManager.setCheckpoint(player, instance.Position, name, order)
	end)
end

local function setupPortal(instance: Instance)
	if not instance:IsA("BasePart") then
		return
	end
	local cooldowns: { [Player]: number } = {}

	instance.Touched:Connect(function(hit)
		local player, character = getPlayerFromHit(hit)
		if not player or not character then
			return
		end
		local now = os.clock()
		if cooldowns[player] and now - cooldowns[player] < 1.5 then
			return
		end
		cooldowns[player] = now

		local target = instance:GetAttribute("TargetPosition")
		if typeof(target) == "Vector3" then
			character:PivotTo(CFrame.new(target))
			local toastEvent = Remotes.getEvent("ShowToast")
			toastEvent:FireClient(player, "✨ Whoosh! Teleported!")
		end
	end)
end

local function setupNpcGreeter(instance: Instance)
	local targetPart: BasePart? = nil
	if instance:IsA("Model") then
		targetPart = instance.PrimaryPart or instance:FindFirstChildWhichIsA("BasePart")
	elseif instance:IsA("BasePart") then
		targetPart = instance
	end
	if not targetPart then
		return
	end

	if targetPart:FindFirstChild("PartyTalkPrompt") then
		return
	end

	local npcName = tostring(instance:GetAttribute("NpcName") or instance.Name)
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "PartyTalkPrompt"
	prompt.ActionText = "Talk"
	prompt.ObjectText = npcName
	prompt.HoldDuration = 0
	prompt.MaxActivationDistance = 12
	prompt.Parent = targetPart

	prompt.Triggered:Connect(function(player)
		local rawLines = tostring(instance:GetAttribute("NpcLines") or "Hi! Welcome to our game!")
		local lines = string.split(rawLines, "||")
		local talkEvent = Remotes.getEvent("NpcTalk")
		talkEvent:FireClient(player, npcName, lines)
	end)
end

local function registerTag(tagName: string, handler: (Instance) -> ())
	for _, instance in ipairs(CollectionService:GetTagged(tagName)) do
		handler(instance)
	end
	CollectionService:GetInstanceAddedSignal(tagName):Connect(handler)
end

local function startMotionLoop()
	local originMap: { [BasePart]: CFrame } = {}
	local elapsed = 0

	RunService.Heartbeat:Connect(function(dt)
		elapsed += dt

		for _, inst in ipairs(CollectionService:GetTagged(Tags.MovingPlatform)) do
			if inst:IsA("BasePart") and inst.Parent then
				if not originMap[inst] then
					originMap[inst] = inst.CFrame
				end
				local offset = inst:GetAttribute("MoveOffset")
				local speed = tonumber(inst:GetAttribute("MoveSpeed")) or 1.5
				if typeof(offset) == "Vector3" then
					local prevPos = inst.Position
					local alpha = math.sin(elapsed * speed)
					local nextCFrame = originMap[inst] + (offset * alpha)
					inst.CFrame = nextCFrame
					-- Transfer platform velocity so players standing on it ride smoothly
					if dt > 0 then
						inst.AssemblyLinearVelocity = (nextCFrame.Position - prevPos) / dt
					end
				end
			end
		end

		for _, inst in ipairs(CollectionService:GetTagged(Tags.SpinningPart)) do
			if inst:IsA("BasePart") and inst.Parent then
				local speed = tonumber(inst:GetAttribute("SpinSpeed")) or 1.2
				inst.CFrame = inst.CFrame * CFrame.Angles(0, dt * speed, 0)
			end
		end
	end)

	CollectionService:GetInstanceRemovedSignal(Tags.MovingPlatform):Connect(function(inst)
		if inst:IsA("BasePart") then
			originMap[inst] = nil
		end
	end)
end

function TagBehaviors.init()
	registerTag(Tags.BouncePad, setupBouncePad)
	registerTag(Tags.SpeedPad, setupSpeedPad)
	registerTag(Tags.Hazard, setupHazard)
	registerTag(Tags.Collectible, setupCollectible)
	registerTag(Tags.Checkpoint, setupCheckpoint)
	registerTag(Tags.Portal, setupPortal)
	registerTag(Tags.NpcGreeter, setupNpcGreeter)
	startMotionLoop()
end

return TagBehaviors
