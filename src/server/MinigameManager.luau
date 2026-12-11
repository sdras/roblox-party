--!strict
--[[
	MinigameManager
	Runs the friendly party minigame loop using modules in src/server/Minigames/.
	Adding a new minigame is as easy as dropping a module in Minigames/ and
	adding its name to GameConfig.json -> minigames.rotation!
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local Remotes = require(PartyKit:WaitForChild("Remotes"))
local PlayerManager = require(script.Parent:WaitForChild("PlayerManager"))

local MinigameManager = {}

local ARENA_FOLDER_NAME = "PartyMinigameArena"

local function getOrResetArena(): Folder
	local existing = Workspace:FindFirstChild(ARENA_FOLDER_NAME)
	if existing then
		existing:Destroy()
	end
	local folder = Instance.new("Folder")
	folder.Name = ARENA_FOLDER_NAME
	folder.Parent = Workspace
	return folder
end

local function loadMinigames(rotation: { string }): { { [string]: any } }
	local folder = script.Parent:FindFirstChild("Minigames")
	if not folder then
		return {}
	end

	local loaded = {}
	for _, minigameName in ipairs(rotation) do
		local mod = folder:FindFirstChild(minigameName)
		if mod and mod:IsA("ModuleScript") then
			local ok, result = pcall(require, mod)
			if ok and type(result) == "table" and type(result.run) == "function" then
				table.insert(loaded, result)
			else
				warn("[PartyKit] Could not load minigame:", minigameName, result)
			end
		else
			warn("[PartyKit] Minigame module not found:", minigameName)
		end
	end
	return loaded
end

function MinigameManager.init(config: { [string]: any })
	local mgConfig = config.minigames
	if not mgConfig or mgConfig.enabled ~= true then
		return
	end

	local rotation = mgConfig.rotation or { "StarShower", "ColorDrop" }
	local games = loadMinigames(rotation)
	if #games == 0 then
		return
	end

	local bannerEvent = Remotes.getEvent("ShowBanner")
	local toastEvent = Remotes.getEvent("ShowToast")

	local function broadcastBanner(text: string)
		bannerEvent:FireAllClients(text)
	end

	local function broadcastToast(text: string)
		toastEvent:FireAllClients(text)
	end

	local function rewardPlayer(player: Player, amount: number, reason: string?)
		PlayerManager.addCurrency(player, amount, reason)
	end

	task.spawn(function()
		local index = 1
		local intermission = tonumber(mgConfig.intermissionSeconds) or 18
		local roundSeconds = tonumber(mgConfig.roundSeconds) or 25

		while true do
			local nextGame = games[index]
			for sec = intermission, 1, -1 do
				broadcastBanner(
					string.format("🎈 Next Party Game: %s in %ds", nextGame.displayName or nextGame.id, sec)
				)
				task.wait(1)
			end

			local arena = getOrResetArena()
			local ok, err = pcall(nextGame.run, {
				config = config,
				arenaFolder = arena,
				roundSeconds = roundSeconds,
				winReward = mgConfig.winReward or 20,
				participationReward = mgConfig.participationReward or 5,
				broadcastBanner = broadcastBanner,
				broadcastToast = broadcastToast,
				rewardPlayer = rewardPlayer,
			})

			if not ok then
				warn("[PartyKit] Minigame error:", err)
			end

			if arena.Parent then
				arena:Destroy()
			end

			index = (index % #games) + 1
			task.wait(3)
		end
	end)
end

return MinigameManager
