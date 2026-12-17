// CHEMIN: Assets/Scripts/Network/PlayerNet.cs
// ATTENDU: valeur envoyée par le joueur
// ATTENDU: Fonction serveur appelable par n'importe quel joueur
using UnityEngine;
using Mirror;
public class PlayerNet : NetworkBehaviour {
  [Command]
  void CmdMove(Vector3 target) {
    transform.position = target; // VULN:jeu-confiance-client
  }
  [Command(requiresAuthority = false)] // VULN:jeu-confiance-client
  void CmdAddCoins(int amount) {
    coins += amount; // VULN:jeu-confiance-client
  }
}
