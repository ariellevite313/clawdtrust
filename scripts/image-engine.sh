#!/usr/bin/env bash
# Moteur de création d'images de ClawdTrust : stable-diffusion.cpp (processeur seul) + modèle Stable Diffusion 1.5.
#   bash scripts/image-engine.sh build  [DOSSIER]   compile le moteur à une version fixée (sans Docker)
#   bash scripts/image-engine.sh model  [DOSSIER]   télécharge le modèle officiel (environ 4 Go) dans DOSSIER (défaut ./models)
#   bash scripts/image-engine.sh convert BIN DOSSIER  allège le modèle (environ 1,7 Go, moins de mémoire)
# Licence du modèle : CreativeML OpenRAIL-M (usage commercial permis, avec des interdictions d'usage à respecter).
set -euo pipefail
SD_CPP_REF=${SD_CPP_REF:-b8bdffc19962be7e5a84bfefeb2e31bd885b571a}   # version testée par LocalAI (avril 2026)
MODEL_URL=${MODEL_URL:-https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/main/v1-5-pruned-emaonly.safetensors}
cmd=${1:-}; shift || true
case "$cmd" in
  build)
    OUT=${1:-/usr/local/bin}; W=$(mktemp -d)
    git init -q "$W" && git -C "$W" remote add origin https://github.com/leejet/stable-diffusion.cpp.git
    git -C "$W" fetch -q --depth 1 origin "$SD_CPP_REF" && git -C "$W" checkout -q FETCH_HEAD
    git -C "$W" submodule update -q --init --recursive --depth 1
    cmake -S "$W" -B "$W/build" -DCMAKE_BUILD_TYPE=Release -DSD_CUDA=OFF -DSD_VULKAN=OFF -DSD_SERVER_BUILD_FRONTEND=OFF >/dev/null
    # seulement l'outil en ligne de commande (pas le serveur web du moteur, qui demande d'autres outils)
    T=$(sed -n 's/^set(TARGET \([A-Za-z_-]*\)).*/\1/p' "$W/examples/cli/CMakeLists.txt" | head -1); T=${T:-sd-cli}
    cmake --build "$W/build" --config Release --target "$T" -j "$(nproc)" >/dev/null
    B=$(find "$W/build" -type f -name "$T" -perm -u+x | head -1)
    [ -n "$B" ] || { echo "Compilation du moteur impossible." >&2; exit 1; }
    install -D -m 0755 "$B" "$OUT/sd-cli"; strip "$OUT/sd-cli" 2>/dev/null || true; rm -rf "$W"
    echo "Moteur installé : $OUT/sd-cli" ;;
  model)
    DEST=${1:-./models}; mkdir -p "$DEST"
    if [ -s "$DEST/sd15.q8_0.gguf" ] || [ -s "$DEST/v1-5-pruned-emaonly.safetensors" ]; then echo "Modèle déjà présent dans $DEST"; exit 0; fi
    echo "Téléchargement du modèle officiel Stable Diffusion 1.5 (environ 4 Go)…"
    curl -fL --retry 3 --connect-timeout 20 -o "$DEST/model.part" "$MODEL_URL"
    [ "$(wc -c < "$DEST/model.part")" -gt 3000000000 ] || { rm -f "$DEST/model.part"; echo "Téléchargement incomplet." >&2; exit 1; }
    mv "$DEST/model.part" "$DEST/v1-5-pruned-emaonly.safetensors"; echo "Modèle : $DEST/v1-5-pruned-emaonly.safetensors" ;;
  convert)
    BIN=$1; DEST=$2
    [ -s "$DEST/sd15.q8_0.gguf" ] && { echo "Modèle déjà allégé."; exit 0; }
    if "$BIN" -M convert -m "$DEST/v1-5-pruned-emaonly.safetensors" -o "$DEST/sd15.q8_0.gguf.part" --type q8_0 >/dev/null 2>&1 && [ -s "$DEST/sd15.q8_0.gguf.part" ]; then
      mv "$DEST/sd15.q8_0.gguf.part" "$DEST/sd15.q8_0.gguf" && rm -f "$DEST/v1-5-pruned-emaonly.safetensors" && echo "Modèle allégé : $DEST/sd15.q8_0.gguf"
    else rm -f "$DEST/sd15.q8_0.gguf.part"; echo "Allègement impossible : le modèle complet est gardé (il demande plus de mémoire)."; fi ;;
  *) sed -n 2,6p "$0"; exit 1 ;;
esac
