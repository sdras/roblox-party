--!strict
--[[
	PartyKit ColorUtils
	Converts simple hex strings like "#FF6BD6" into Roblox Color3 values
	and stores Emily's curated world themes.
]]

export type ThemePalette = {
	name: string,
	ambient: string,
	outdoorAmbient: string,
	fogColor: string,
	brightness: number,
	accent: string,
	secondary: string,
	floorTint: string,
}

local ColorUtils = {}

ColorUtils.Themes = {
	candy = {
		name = "Candy Party",
		ambient = "#FFD6F2",
		outdoorAmbient = "#FFF0FA",
		fogColor = "#FFE8F8",
		brightness = 2.2,
		accent = "#FF6BD6",
		secondary = "#5CE1E6",
		floorTint = "#FFF0FA",
	},
	space = {
		name = "Cosmic Space",
		ambient = "#2B2252",
		outdoorAmbient = "#4B3B8F",
		fogColor = "#1B1438",
		brightness = 1.6,
		accent = "#9B72FF",
		secondary = "#5CE1E6",
		floorTint = "#261E4A",
	},
	forest = {
		name = "Enchanted Forest",
		ambient = "#CBEFD4",
		outdoorAmbient = "#E2F9E6",
		fogColor = "#D8F6DE",
		brightness = 2.0,
		accent = "#45D483",
		secondary = "#FFE066",
		floorTint = "#E6FAEA",
	},
	sunset = {
		name = "Sunset Beach",
		ambient = "#FFD0A8",
		outdoorAmbient = "#FFE0C2",
		fogColor = "#FFD8B8",
		brightness = 2.1,
		accent = "#FF7E5F",
		secondary = "#FEB47B",
		floorTint = "#FFF3E4",
	},
	neon = {
		name = "Neon Arcade",
		ambient = "#1E1B3A",
		outdoorAmbient = "#362B6B",
		fogColor = "#120F26",
		brightness = 1.8,
		accent = "#FF4FD8",
		secondary = "#00F5D4",
		floorTint = "#1F1A3B",
	},
}

function ColorUtils.fromHex(hex: string?, fallback: Color3?): Color3
	local defaultColor = fallback or Color3.fromRGB(255, 107, 214)
	if type(hex) ~= "string" then
		return defaultColor
	end

	local cleaned = string.gsub(hex, "^#", "")
	if #cleaned ~= 6 then
		return defaultColor
	end

	local r = tonumber(string.sub(cleaned, 1, 2), 16)
	local g = tonumber(string.sub(cleaned, 3, 4), 16)
	local b = tonumber(string.sub(cleaned, 5, 6), 16)

	if not r or not g or not b then
		return defaultColor
	end

	return Color3.fromRGB(r, g, b)
end

function ColorUtils.getTheme(themeName: string?): ThemePalette
	if type(themeName) == "string" and ColorUtils.Themes[themeName] then
		return ColorUtils.Themes[themeName]
	end
	return ColorUtils.Themes.candy
end

return ColorUtils
