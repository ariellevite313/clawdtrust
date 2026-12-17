// CHEMIN: Assets/Scripts/Network/PlayerSafe.cs
// ATTENDU: rien
using UnityEngine;
using Mirror;
public class PlayerSafe : NetworkBehaviour {
  const float MaxStep = 0.5f;
  [Command]
  void CmdMove(Vector3 target) {
    if (Vector3.Distance(transform.position, target) > MaxStep) return;
    transform.position = Vector3.MoveTowards(transform.position, target, MaxStep);
  }
  [Server]
  void Reward(int enemyLevel) {
    gold += Mathf.Clamp(enemyLevel * 10, 0, 500);
  }
}
