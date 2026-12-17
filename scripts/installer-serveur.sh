#!/usr/bin/env sh
# Installation de ClawdTrust sur un serveur Linux (Ubuntu/Debian) avec Docker.
#   sh scripts/installer-serveur.sh            → ClawdTrust seul
#   sh scripts/installer-serveur.sh --ollama   → ClawdTrust + IA locale (GPU conseillé)
set -eu
cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker n'est pas installé. Installe-le d'abord (voir DEPLOIEMENT.md, étape 2), puis relance ce script."
  exit 1
fi

if [ ! -f .env ]; then
  SEL=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
  printf 'CLAWDTRUST_SALT=%s\nGITHUB_TOKEN=\n' "$SEL" > .env
  chmod 600 .env
  echo "Fichier .env créé (pense à y mettre un GITHUB_TOKEN en lecture seule)."
fi

if [ "${1:-}" = "--ollama" ]; then
  docker compose up -d --build
  echo "Téléchargement du modèle (plusieurs Go, patience)…"
  docker compose exec ollama ollama pull qwen2.5-coder:7b
else
  docker compose up -d --build clawdtrust --no-deps
fi

sleep 3
echo "Santé du service :"
curl -fsS http://127.0.0.1:3000/api/health || echo "Le service ne répond pas encore : docker compose logs clawdtrust"
echo
echo "Étape suivante : HTTPS avec Caddy (DEPLOIEMENT.md, étape 4)."
