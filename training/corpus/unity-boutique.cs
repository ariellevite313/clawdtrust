// CHEMIN: Assets/Scripts/Shop/ShopManager.cs
// ATTENDU: Achat intégré accordé sans vérification
// ATTENDU: Monnaie ou achats stockés sur l'appareil
// ATTENDU: Json.NET avec types dynamiques
using UnityEngine;
using UnityEngine.Purchasing;
using Newtonsoft.Json;
public class ShopManager : MonoBehaviour, IStoreListener {
  public PurchaseProcessingResult ProcessPurchase(PurchaseEventArgs e) {
    PlayerPrefs.SetInt("gems", PlayerPrefs.GetInt("gems") + 500); // VULN:jeu-confiance-client
    return PurchaseProcessingResult.Complete;
  }
  SaveData Load(string json) {
    return JsonConvert.DeserializeObject<SaveData>(json, new JsonSerializerSettings { TypeNameHandling = TypeNameHandling.All }); // VULN:deser
  }
}
