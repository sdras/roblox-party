--!strict
--[[
	HudController (Client)
	Builds a friendly, colorful HUD in code so no manual Roblox Studio GUI setup is needed:
	- Top bar with Game Title, Currency Counter, and Shop Button
	- Live Party Minigame Banner
	- Shop Drawer (Buy / Equip trails, boosts, and floating pets)
	- NPC Dialog Card
	- Cheerful Toast notifications
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local localPlayer = Players.LocalPlayer
local playerGui = localPlayer:WaitForChild("PlayerGui")

local PartyKit = ReplicatedStorage:WaitForChild("PartyKit")
local GameConfig = require(PartyKit:WaitForChild("GameConfig"))
local ColorUtils = require(PartyKit:WaitForChild("ColorUtils"))
local Remotes = require(PartyKit:WaitForChild("Remotes"))

local currencyName = (GameConfig.currency and GameConfig.currency.name) or "Stars"
local currencyEmoji = (GameConfig.currency and GameConfig.currency.emoji) or "⭐"
local gameTitle = (GameConfig.game and GameConfig.game.title) or "Emily's Party Plaza"
local theme = ColorUtils.getTheme(GameConfig.game and GameConfig.game.theme)
local accentColor = ColorUtils.fromHex(theme.accent, Color3.fromRGB(255, 107, 214))

local function addCorner(parent: Instance, radius: number)
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius)
	corner.Parent = parent
end

local function addStroke(parent: Instance, color: Color3, thickness: number?)
	local stroke = Instance.new("UIStroke")
	stroke.Color = color
	stroke.Thickness = thickness or 2
	stroke.Parent = parent
end

local screenGui = Instance.new("ScreenGui")
screenGui.Name = "PartyHud"
screenGui.ResetOnSpawn = false
screenGui.IgnoreGuiInset = false
screenGui.Parent = playerGui

-- Top-left Game Title & Currency Pill
local topBar = Instance.new("Frame")
topBar.Name = "TopBar"
topBar.Size = UDim2.new(0, 340, 0, 52)
topBar.Position = UDim2.new(0, 16, 0, 14)
topBar.BackgroundColor3 = Color3.fromRGB(28, 22, 48)
topBar.BackgroundTransparency = 0.1
topBar.Parent = screenGui
addCorner(topBar, 14)
addStroke(topBar, accentColor, 2)

local titleLabel = Instance.new("TextLabel")
titleLabel.Size = UDim2.new(0.58, -12, 1, 0)
titleLabel.Position = UDim2.new(0, 12, 0, 0)
titleLabel.BackgroundTransparency = 1
titleLabel.Text = gameTitle
titleLabel.TextColor3 = Color3.fromRGB(255, 255, 255)
titleLabel.Font = Enum.Font.FredokaOne
titleLabel.TextSize = 18
titleLabel.TextXAlignment = Enum.TextXAlignment.Left
titleLabel.TextTruncate = Enum.TextTruncate.AtEnd
titleLabel.Parent = topBar

local currencyLabel = Instance.new("TextLabel")
currencyLabel.Size = UDim2.new(0.4, -12, 1, 0)
currencyLabel.Position = UDim2.new(0.58, 4, 0, 0)
currencyLabel.BackgroundTransparency = 1
currencyLabel.Text = string.format("%s 0 %s", currencyEmoji, currencyName)
currencyLabel.TextColor3 = Color3.fromRGB(255, 224, 102)
currencyLabel.Font = Enum.Font.FredokaOne
currencyLabel.TextSize = 18
currencyLabel.TextXAlignment = Enum.TextXAlignment.Right
currencyLabel.Parent = topBar

-- Bottom-right Shop Button (avoids overlapping Roblox's top-right PlayerList)
local shopButton = Instance.new("TextButton")
shopButton.Name = "ShopButton"
shopButton.Size = UDim2.new(0, 136, 0, 50)
shopButton.Position = UDim2.new(1, -152, 1, -68)
shopButton.BackgroundColor3 = accentColor
shopButton.Text = "🛍️ Shop"
shopButton.TextColor3 = Color3.fromRGB(255, 255, 255)
shopButton.Font = Enum.Font.FredokaOne
shopButton.TextSize = 20
shopButton.Parent = screenGui
addCorner(shopButton, 14)
addStroke(shopButton, Color3.fromRGB(255, 255, 255), 2)

-- Top-center Minigame Banner (positioned below TopBar so it never overlaps on narrow Studio viewports)
local banner = Instance.new("TextLabel")
banner.Name = "MinigameBanner"
banner.Size = UDim2.new(0, 440, 0, 44)
banner.Position = UDim2.new(0.5, -220, 0, 76)
banner.BackgroundColor3 = Color3.fromRGB(36, 26, 66)
banner.BackgroundTransparency = 0.1
banner.Text = "🎉 Have fun exploring!"
banner.TextColor3 = Color3.fromRGB(255, 255, 255)
banner.Font = Enum.Font.FredokaOne
banner.TextSize = 18
banner.Visible = false
banner.Parent = screenGui
addCorner(banner, 22)
addStroke(banner, Color3.fromRGB(255, 224, 102), 2)

-- Bottom-center Toast Banner
local toast = Instance.new("TextLabel")
toast.Name = "ToastLabel"
toast.Size = UDim2.new(0, 420, 0, 44)
toast.Position = UDim2.new(0.5, -210, 1, -76)
toast.BackgroundColor3 = Color3.fromRGB(30, 24, 52)
toast.BackgroundTransparency = 0.08
toast.Text = ""
toast.TextColor3 = Color3.fromRGB(255, 255, 255)
toast.Font = Enum.Font.FredokaOne
toast.TextSize = 18
toast.Visible = false
toast.Parent = screenGui
addCorner(toast, 14)
addStroke(toast, accentColor, 2)

local toastToken = 0
local function showToast(message: string)
	toastToken += 1
	local myToken = toastToken
	toast.Text = message
	toast.Visible = true
	task.delay(3.2, function()
		if toastToken == myToken then
			toast.Visible = false
		end
	end)
end

-- Shop Modal
local shopFrame = Instance.new("Frame")
shopFrame.Name = "ShopModal"
shopFrame.Size = UDim2.new(0, 460, 0, 380)
shopFrame.Position = UDim2.new(0.5, -230, 0.5, -190)
shopFrame.BackgroundColor3 = Color3.fromRGB(28, 22, 48)
shopFrame.Visible = false
shopFrame.Parent = screenGui
addCorner(shopFrame, 18)
addStroke(shopFrame, accentColor, 3)

local shopHeader = Instance.new("TextLabel")
shopHeader.Size = UDim2.new(1, -60, 0, 46)
shopHeader.Position = UDim2.new(0, 18, 0, 8)
shopHeader.BackgroundTransparency = 1
shopHeader.Text = "🛍️ Party Shop"
shopHeader.TextColor3 = Color3.fromRGB(255, 255, 255)
shopHeader.Font = Enum.Font.FredokaOne
shopHeader.TextSize = 24
shopHeader.TextXAlignment = Enum.TextXAlignment.Left
shopHeader.Parent = shopFrame

local shopClose = Instance.new("TextButton")
shopClose.Size = UDim2.new(0, 36, 0, 36)
shopClose.Position = UDim2.new(1, -46, 0, 12)
shopClose.BackgroundColor3 = Color3.fromRGB(64, 48, 96)
shopClose.Text = "✕"
shopClose.TextColor3 = Color3.fromRGB(255, 255, 255)
shopClose.Font = Enum.Font.FredokaOne
shopClose.TextSize = 18
shopClose.Parent = shopFrame
addCorner(shopClose, 10)

local shopList = Instance.new("ScrollingFrame")
shopList.Size = UDim2.new(1, -28, 1, -68)
shopList.Position = UDim2.new(0, 14, 0, 56)
shopList.BackgroundTransparency = 1
shopList.ScrollBarThickness = 6
shopList.AutomaticCanvasSize = Enum.AutomaticSize.Y
shopList.CanvasSize = UDim2.new(0, 0, 0, 0)
shopList.Parent = shopFrame

local shopLayout = Instance.new("UIListLayout")
shopLayout.Padding = UDim.new(0, 10)
shopLayout.Parent = shopList

local buyEvent = Remotes.getEvent("BuyItem")
local equipEvent = Remotes.getEvent("EquipItem")
local getShopStateFn = Remotes.getFunction("GetShopState")

local function renderShop(state: { [string]: any })
	for _, child in ipairs(shopList:GetChildren()) do
		if child:IsA("Frame") then
			child:Destroy()
		end
	end

	local owned = state.owned or {}
	local equipped = state.equipped or {}

	for _, item in ipairs(state.catalog or {}) do
		local row = Instance.new("Frame")
		row.Size = UDim2.new(1, -8, 0, 72)
		row.BackgroundColor3 = Color3.fromRGB(42, 33, 72)
		row.Parent = shopList
		addCorner(row, 12)

		local swatch = Instance.new("Frame")
		swatch.Size = UDim2.new(0, 14, 1, -16)
		swatch.Position = UDim2.new(0, 10, 0, 8)
		swatch.BackgroundColor3 = ColorUtils.fromHex(item.color, accentColor)
		swatch.Parent = row
		addCorner(swatch, 6)

		local nameLbl = Instance.new("TextLabel")
		nameLbl.Size = UDim2.new(0.62, -26, 0, 26)
		nameLbl.Position = UDim2.new(0, 34, 0, 8)
		nameLbl.BackgroundTransparency = 1
		nameLbl.Text = tostring(item.name)
		nameLbl.TextColor3 = Color3.fromRGB(255, 255, 255)
		nameLbl.Font = Enum.Font.FredokaOne
		nameLbl.TextSize = 18
		nameLbl.TextXAlignment = Enum.TextXAlignment.Left
		nameLbl.Parent = row

		local descLbl = Instance.new("TextLabel")
		descLbl.Size = UDim2.new(0.62, -26, 0, 30)
		descLbl.Position = UDim2.new(0, 34, 0, 34)
		descLbl.BackgroundTransparency = 1
		descLbl.Text = tostring(item.description or "")
		descLbl.TextColor3 = Color3.fromRGB(210, 200, 235)
		descLbl.Font = Enum.Font.Gotham
		descLbl.TextSize = 13
		descLbl.TextWrapped = true
		descLbl.TextXAlignment = Enum.TextXAlignment.Left
		descLbl.Parent = row

		local isOwned = owned[item.id] == true
		local isEquipped = equipped[item.type] == item.id

		local actionBtn = Instance.new("TextButton")
		actionBtn.Size = UDim2.new(0, 118, 0, 42)
		actionBtn.Position = UDim2.new(1, -130, 0.5, -21)
		actionBtn.Font = Enum.Font.FredokaOne
		actionBtn.TextSize = 16
		actionBtn.TextColor3 = Color3.fromRGB(255, 255, 255)
		actionBtn.Parent = row
		addCorner(actionBtn, 10)

		if isEquipped then
			actionBtn.Text = "✓ Equipped"
			actionBtn.BackgroundColor3 = Color3.fromRGB(69, 204, 130)
		elseif isOwned then
			actionBtn.Text = "Equip"
			actionBtn.BackgroundColor3 = Color3.fromRGB(115, 96, 235)
		else
			actionBtn.Text = string.format("%s %d", currencyEmoji, tonumber(item.price) or 0)
			actionBtn.BackgroundColor3 = accentColor
		end

		actionBtn.MouseButton1Click:Connect(function()
			if isOwned then
				equipEvent:FireServer(item.id)
			else
				buyEvent:FireServer(item.id)
			end
		end)
	end
end

shopButton.MouseButton1Click:Connect(function()
	shopFrame.Visible = not shopFrame.Visible
	if shopFrame.Visible then
		local ok, state = pcall(function()
			return getShopStateFn:InvokeServer()
		end)
		if ok and type(state) == "table" then
			renderShop(state)
		end
	end
end)

shopClose.MouseButton1Click:Connect(function()
	shopFrame.Visible = false
end)

-- NPC Dialog Card
local dialogFrame = Instance.new("Frame")
dialogFrame.Name = "NpcDialog"
dialogFrame.Size = UDim2.new(0, 500, 0, 146)
dialogFrame.Position = UDim2.new(0.5, -250, 1, -184)
dialogFrame.BackgroundColor3 = Color3.fromRGB(28, 22, 48)
dialogFrame.Visible = false
dialogFrame.Parent = screenGui
addCorner(dialogFrame, 16)
addStroke(dialogFrame, Color3.fromRGB(255, 224, 102), 3)

local speakerLabel = Instance.new("TextLabel")
speakerLabel.Size = UDim2.new(1, -24, 0, 30)
speakerLabel.Position = UDim2.new(0, 16, 0, 10)
speakerLabel.BackgroundTransparency = 1
speakerLabel.Text = "Friend"
speakerLabel.TextColor3 = Color3.fromRGB(255, 224, 102)
speakerLabel.Font = Enum.Font.FredokaOne
speakerLabel.TextSize = 20
speakerLabel.TextXAlignment = Enum.TextXAlignment.Left
speakerLabel.Parent = dialogFrame

local dialogText = Instance.new("TextLabel")
dialogText.Size = UDim2.new(1, -32, 0, 60)
dialogText.Position = UDim2.new(0, 16, 0, 42)
dialogText.BackgroundTransparency = 1
dialogText.Text = ""
dialogText.TextColor3 = Color3.fromRGB(255, 255, 255)
dialogText.Font = Enum.Font.GothamMedium
dialogText.TextSize = 16
dialogText.TextWrapped = true
dialogText.TextXAlignment = Enum.TextXAlignment.Left
dialogText.TextYAlignment = Enum.TextYAlignment.Top
dialogText.Parent = dialogFrame

local nextBtn = Instance.new("TextButton")
nextBtn.Size = UDim2.new(0, 110, 0, 34)
nextBtn.Position = UDim2.new(1, -126, 1, -44)
nextBtn.BackgroundColor3 = accentColor
nextBtn.Text = "Next ▶"
nextBtn.TextColor3 = Color3.fromRGB(255, 255, 255)
nextBtn.Font = Enum.Font.FredokaOne
nextBtn.TextSize = 16
nextBtn.Parent = dialogFrame
addCorner(nextBtn, 10)

local dialogLines: { string } = {}
local dialogIndex = 1

local function updateDialogView()
	if dialogIndex > #dialogLines then
		dialogFrame.Visible = false
		return
	end
	dialogText.Text = dialogLines[dialogIndex]
	nextBtn.Text = if dialogIndex == #dialogLines then "Done ✓" else "Next ▶"
	dialogFrame.Visible = true
end

nextBtn.MouseButton1Click:Connect(function()
	dialogIndex += 1
	updateDialogView()
end)

-- Connect remote events
Remotes.getEvent("ShowBanner").OnClientEvent:Connect(function(text: unknown)
	if type(text) == "string" and text ~= "" then
		banner.Text = text
		banner.Visible = true
	else
		banner.Visible = false
	end
end)

Remotes.getEvent("ShowToast").OnClientEvent:Connect(function(text: unknown)
	if type(text) == "string" then
		showToast(text)
	end
end)

Remotes.getEvent("ShopStateUpdated").OnClientEvent:Connect(function(state: unknown)
	if type(state) == "table" then
		renderShop(state)
	end
end)

Remotes.getEvent("NpcTalk").OnClientEvent:Connect(function(name: unknown, lines: unknown)
	speakerLabel.Text = tostring(name or "Friend")
	if type(lines) == "table" and #lines > 0 then
		dialogLines = lines
	else
		dialogLines = { "Hi! Have fun playing!" }
	end
	dialogIndex = 1
	updateDialogView()
end)

-- Watch leaderstats currency live
task.spawn(function()
	local leaderstats = localPlayer:WaitForChild("leaderstats")
	local stat = leaderstats:WaitForChild(currencyName)
	if stat:IsA("IntValue") then
		local function refresh()
			currencyLabel.Text = string.format("%s %d %s", currencyEmoji, stat.Value, currencyName)
		end
		refresh()
		stat.Changed:Connect(refresh)
	end
end)
