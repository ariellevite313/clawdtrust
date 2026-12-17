// CHEMIN: Source/Net/PacketHandler.cpp
// ATTENDU: Fonction C/C++ dangereuse
// ATTENDU: Chaîne de format contrôlable
#include <cstdio>
#include <cstring>
void HandleChat(const char* packet) {
  char name[32];
  strcpy(name, packet); // VULN:memoire
  printf(packet); // VULN:memoire
}
