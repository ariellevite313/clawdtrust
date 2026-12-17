-- CHEMIN: ServerScriptService/Combat.server.lua
-- ATTENDU: Roblox fait confiance au montant
local remote = game.ReplicatedStorage:WaitForChild("Frapper")
remote.OnServerEvent:Connect(function(player, cible, degats)
  cible.Humanoid:TakeDamage(degats) -- VULN:jeu-confiance-client
end)
