--!strict
--[[
	PartyKit Remotes
	Central registry for RemoteEvents and RemoteFunctions so server and client
	always agree on every event name.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local FOLDER_NAME = "PartyRemotes"

local EVENT_NAMES = {
	"BuyItem",
	"EquipItem",
	"NpcTalk",
	"ShowBanner",
	"ShowToast",
	"ShopStateUpdated",
}

local FUNCTION_NAMES = {
	"GetShopState",
}

local Remotes = {}

function Remotes.initServer(): Folder
	local existing = ReplicatedStorage:FindFirstChild(FOLDER_NAME)
	local folder: Folder
	if existing and existing:IsA("Folder") then
		folder = existing
	else
		folder = Instance.new("Folder")
		folder.Name = FOLDER_NAME
		folder.Parent = ReplicatedStorage
	end

	for _, eventName in ipairs(EVENT_NAMES) do
		if not folder:FindFirstChild(eventName) then
			local remote = Instance.new("RemoteEvent")
			remote.Name = eventName
			remote.Parent = folder
		end
	end

	for _, fnName in ipairs(FUNCTION_NAMES) do
		if not folder:FindFirstChild(fnName) then
			local remote = Instance.new("RemoteFunction")
			remote.Name = fnName
			remote.Parent = folder
		end
	end

	return folder
end

function Remotes.getFolder(): Folder
	return ReplicatedStorage:WaitForChild(FOLDER_NAME) :: Folder
end

function Remotes.getEvent(name: string): RemoteEvent
	return Remotes.getFolder():WaitForChild(name) :: RemoteEvent
end

function Remotes.getFunction(name: string): RemoteFunction
	return Remotes.getFolder():WaitForChild(name) :: RemoteFunction
end

return Remotes
