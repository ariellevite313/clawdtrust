// CHEMIN: Assets/Scripts/Net/Vie.cs
// ATTENDU: valeur envoyée par le joueur
using Photon.Pun;
public class Vie : MonoBehaviourPun {
  public int sante = 100;
  [PunRPC]
  void RPC_Soigner(int quantite) {
    sante += quantite; // VULN:jeu-confiance-client
  }
}
