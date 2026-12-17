#!/bin/sh
# Démarrage du conteneur : le dossier des données (disque Render, volume Docker) doit appartenir à l'utilisateur node,
# puis ClawdTrust tourne sans les droits root.
set -e
mkdir -p "${DATA_DIR:-/app/data}" /app/memory
chown -R node:node "${DATA_DIR:-/app/data}" /app/memory 2>/dev/null || true
exec setpriv --reuid=node --regid=node --init-groups node server.js
