-- CHEMIN: ServerScriptService/BoutiqueSure.server.lua
-- ATTENDU: rien
local PRIX = { epee = 100, bouclier = 80 }
local remote = game.ReplicatedStorage:WaitForChild("Acheter")
remote.OnServerEvent:Connect(function(player, item)
  local prixReel = PRIX[item]
  if typeof(item) ~= "string" or not prixReel then return end
  local stats = player:WaitForChild("leaderstats")
  if stats.Coins.Value < prixReel then return end
  stats.Coins.Value = stats.Coins.Value - prixReel
end)
