#!/bin/sh
# Installe la voix off (moteur libre Piper) et les voix françaises et anglaises, sur le serveur.
# Usage : sh tools/install-voices.sh [dossier du moteur] [dossier des voix]
# Aucun service extérieur ensuite : tout est lu sur le serveur.
set -e
BIN_DIR="${1:-/opt/piper}"; VOICES="${2:-./voices}"
REL="https://github.com/rhasspy/piper/releases/download/2023.11.14-2"
HF="https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0"
case "$(uname -m)" in x86_64|amd64) ARCH=x86_64 ;; aarch64|arm64) ARCH=aarch64 ;; *) echo "Processeur non pris en charge : $(uname -m)"; exit 1 ;; esac
mkdir -p "$BIN_DIR" "$VOICES"
echo "Moteur de voix ($ARCH)..."
wget -qO- "$REL/piper_linux_$ARCH.tar.gz" | tar -xz -C "$BIN_DIR" --strip-components=1
# voix : femme et homme, en français et en anglais (on continue si l'une manque)
for v in fr/fr_FR/siwis/medium/fr_FR-siwis-medium fr/fr_FR/tom/medium/fr_FR-tom-medium en/en_US/lessac/medium/en_US-lessac-medium en/en_US/ryan/medium/en_US-ryan-medium; do
  n=$(basename "$v"); echo "Voix $n..."
  wget -q -O "$VOICES/$n.onnx" "$HF/$v.onnx?download=true" && wget -q -O "$VOICES/$n.onnx.json" "$HF/$v.onnx.json?download=true" && wget -q -O "$VOICES/$n.MODEL_CARD" "$HF/$(dirname "$v")/MODEL_CARD?download=true" || { echo "  absente, ignorée"; rm -f "$VOICES/$n".*; }
done
echo "Essai :"; echo "Bonjour, la voix off est prête." | "$BIN_DIR/piper" --model "$VOICES/fr_FR-siwis-medium.onnx" --output_raw > /dev/null && echo "  voix off prête."
