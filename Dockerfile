# ClawdTrust : image légère, sans dépendance npm. Le serveur tourne sans les droits root (voir scripts/entrypoint.sh).

# Moteur de création d'images (facultatif) : compilé seulement si WITH_IMAGES=1, à une version fixée.
FROM debian:bookworm-slim AS images
ARG WITH_IMAGES=0
ARG SD_CPP_REF=b8bdffc19962be7e5a84bfefeb2e31bd885b571a
COPY scripts/image-engine.sh /tmp/image-engine.sh
RUN mkdir -p /out && if [ "$WITH_IMAGES" = "1" ]; then \
      apt-get update && apt-get install -y --no-install-recommends git cmake build-essential ca-certificates binutils \
      && SD_CPP_REF=$SD_CPP_REF bash /tmp/image-engine.sh build /out; fi

FROM node:22.12-bookworm-slim
WORKDIR /app
# Lecture du texte dans les images (OCR) : Tesseract avec le français et l'anglais ; lecture des PDF : Poppler
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-fra tesseract-ocr-eng poppler-utils wget ca-certificates libgomp1 \
  && rm -rf /var/lib/apt/lists/*
# Voix off des vidéos : moteur libre Piper et voix FR/EN, installés dans l'image (rien n'est envoyé ailleurs)
COPY tools/install-voices.sh /tmp/install-voices.sh
# si le téléchargement des voix échoue (réseau, processeur rare), l'installation continue : seule la voix off manque
RUN (sh /tmp/install-voices.sh /opt/piper /app/voices || echo "Voix off non installées : le reste de ClawdTrust marche.") && rm -f /tmp/install-voices.sh && mkdir -p /app/voices
COPY --from=images /out/ /opt/sd/
COPY --chown=node:node . .
RUN mkdir -p /app/data && chown node:node /app/data && chmod +x /app/scripts/entrypoint.sh
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data PIPER_BIN=/opt/piper/piper VOICES_DIR=/app/voices SD_CPP_BIN=/opt/sd/sd-cli
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
# Démarre en root juste le temps de préparer le dossier des données, puis passe à l'utilisateur node
ENTRYPOINT ["/app/scripts/entrypoint.sh"]
