// CHEMIN: Assets/Scripts/Enemy.cs
// ATTENDU: ligne(s) de debug oubliée(s)
// ATTENDU: Erreur avalée en silence
using UnityEngine;
public class Enemy : MonoBehaviour {
  void Update() {
    Debug.Log("position " + transform.position);
    transform.Translate(Vector3.forward * Time.deltaTime);
  }
  void Charger() {
    try { Load(); } catch (System.Exception e) { }
  }
}
