--!strict
--[[
	PartyKit Tags
	Single source of truth for CollectionService tags.
	Any Part or Model given one of these tags — whether built by code
	or dragged into Roblox Studio manually — automatically gets its superpower!
]]

local Tags = {
	BouncePad = "BouncePad",
	SpeedPad = "SpeedPad",
	Hazard = "Hazard",
	Collectible = "Collectible",
	Checkpoint = "Checkpoint",
	Portal = "Portal",
	MovingPlatform = "MovingPlatform",
	SpinningPart = "SpinningPart",
	NpcGreeter = "NpcGreeter",
}

return table.freeze(Tags)
