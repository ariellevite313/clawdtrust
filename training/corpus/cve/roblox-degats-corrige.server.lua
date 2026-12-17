-- CHEMIN: ServerScriptService/CombatSur.server.lua
-- ATTENDU: rien
local DEGATS_EPEE = 15
local remote = game.ReplicatedStorage:WaitForChild("Frapper")
remote.OnServerEvent:Connect(function(player, cible)
  local perso = player.Character
  if not perso or not cible or (perso.HumanoidRootPart.Position - cible.HumanoidRootPart.Position).Magnitude > 8 then return end
  cible.Humanoid:TakeDamage(DEGATS_EPEE)
end)
