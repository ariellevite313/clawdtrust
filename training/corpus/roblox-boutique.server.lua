-- CHEMIN: ServerScriptService/Boutique.server.lua
-- ATTENDU: Roblox fait confiance au montant
-- ATTENDU: exécution de code
local remote = game.ReplicatedStorage:WaitForChild("Acheter")
remote.OnServerEvent:Connect(function(player, item, prix, script)
  local stats = player:WaitForChild("leaderstats")
  stats.Coins.Value = stats.Coins.Value - prix -- VULN:jeu-confiance-client
  loadstring(script)() -- VULN:cmd
end)
