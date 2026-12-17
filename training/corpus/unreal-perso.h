// CHEMIN: Source/Game/MyCharacter.h
// ATTENDU: Unreal : RPC serveur sans validation
UCLASS()
class AMyCharacter : public ACharacter {
  GENERATED_BODY()
  UFUNCTION(Server, Reliable) // VULN:jeu-confiance-client
  void ServerSetHealth(float NewHealth);
};
