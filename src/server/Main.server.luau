--!strict
--[[
	Main Server Boot
	Starts all PartyKit systems in clean order from src/shared/GameConfig.json.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local GameConfig = require(PartyKit:WaitForChild("GameConfig"))
local Remotes = require(PartyKit:WaitForChild("Remotes"))

local PlayerManager = require(script.Parent:WaitForChild("PlayerManager"))
local TagBehaviors = require(script.Parent:WaitForChild("TagBehaviors"))
local WorldBuilder = require(script.Parent:WaitForChild("WorldBuilder"))
local ShopSystem = require(script.Parent:WaitForChild("ShopSystem"))
local MinigameManager = require(script.Parent:WaitForChild("MinigameManager"))

local title = if GameConfig.game and GameConfig.game.title then GameConfig.game.title else "Roblox Party"
print("🎉 Starting " .. tostring(title) .. " with PartyKit!")

Remotes.initServer()
PlayerManager.init(GameConfig)
TagBehaviors.init()
WorldBuilder.build(GameConfig)
ShopSystem.init(GameConfig)
MinigameManager.init(GameConfig)

print("✅ " .. tostring(title) .. " is ready to play!")
