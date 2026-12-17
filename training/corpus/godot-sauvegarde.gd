# CHEMIN: scripts/sauvegarde.gd
# ATTENDU: Godot : désérialisation avec objets autorisés
extends Node
func charger(octets):
	var donnees = bytes_to_var(octets, true) # VULN:deser
	return donnees
