# CHEMIN: scripts/economie.gd
# ATTENDU: valeur envoyée par le joueur
extends Node
var gold = 0
@rpc("any_peer")
func ajouter_or(montant):
	gold += montant # VULN:jeu-confiance-client
