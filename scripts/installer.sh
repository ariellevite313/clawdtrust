#!/usr/bin/env bash
# Installe ClawdTrust sur un serveur Linux, en une commande, depuis le dossier de ClawdTrust :
#   sudo bash scripts/installer.sh               (avec Docker, conseillé)
#   sudo bash scripts/installer.sh --sans-docker (Node.js directement, quand Docker n'est pas possible)
# Marche sur Ubuntu, Debian, Rocky, AlmaLinux, RHEL, CentOS Stream, Fedora, Amazon Linux, openSUSE, Alpine et Arch,
# avec un processeur Intel/AMD ou ARM. Il pose les questions, installe ce qu'il faut, active le HTTPS (ou prépare
# la configuration de ton serveur web s'il y en a déjà un), ferme les ports inutiles sans couper ton accès SSH,
# lance ClawdTrust et programme une sauvegarde chaque nuit. Tu peux le relancer sans risque pour changer un réglage.
set -euo pipefail
MODE=docker; [ "${1:-}" = "--sans-docker" ] && MODE=node
cd "$(dirname "$0")/.."
DIR="$(pwd)"
bleu() { printf '\n== %s\n' "$*"; }
[ "$(id -u)" -eq 0 ] || { echo "Lance-le en administrateur : sudo bash scripts/installer.sh"; exit 1; }
[ -f docker-compose.yml ] || { echo "Lance ce script depuis le dossier ClawdTrust."; exit 1; }
# shellcheck source=install-lib.sh
. scripts/install-lib.sh
detect_system
echo "Système : $OS_NAME · processeur $ARCH · démarrage $INIT"
[ "$PKG" != none ] || { echo "Je ne reconnais pas l'installeur de paquets de ce système. Utilise Docker à la main (voir MISE-EN-LIGNE.md)."; exit 1; }
[ -n "$NODE_ARCH" ] || echo "Attention : processeur $ARCH peu courant. ClawdTrust est prévu pour x86_64 et aarch64."
pkg_install base || true
command -v curl >/dev/null && command -v openssl >/dev/null || { echo "Il manque curl ou openssl, et je n'arrive pas à les installer."; exit 1; }
RAM0=$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo)
[ "$RAM0" -ge 900 ] || { echo "Il faut au moins 1 Go de mémoire (ce serveur : $RAM0 Mo)."; exit 1; }
FREE_GB=$(df -Pk "$DIR" | awk 'NR==2 {printf "%d", $4/1048576}')
[ "$FREE_GB" -ge 4 ] || echo "Attention : seulement $FREE_GB Go libres sur le disque (5 Go conseillés)."

bleu "Réglages (Entrée pour garder la valeur entre crochets)"
old() { [ -f .env ] && grep -E "^$1=" .env | head -1 | cut -d= -f2- || true; }
ask() { local v d; d="$(old "$1")"; d="${d:-${3:-}}"; read -r -p "$2 [$d]: " v; v="${v:-$d}"; printf '%s' "$v"; }
DOMAIN=$(ask DOMAIN "Ton nom de domaine, déjà dirigé vers ce serveur" clawdtrust.si)
[ -n "$DOMAIN" ] || { echo "Il faut un nom de domaine : Claude et ChatGPT refusent une adresse sans HTTPS."; exit 1; }
EMAIL=$(ask EMAIL "Ton e-mail (pour le certificat HTTPS)")
TREASURY_SOLANA=$(ask TREASURY_SOLANA "Adresse Solana qui reçoit les paiements (adresse publique, jamais la clé privée)" FyczEAgsApWTQak5MDVyiedxcVgk57yEp7u2bdEGKXkh)
ADMIN_WALLETS=$(ask ADMIN_WALLETS "Portefeuille administrateur du site (adresse publique)" "${TREASURY_SOLANA:-FyczEAgsApWTQak5MDVyiedxcVgk57yEp7u2bdEGKXkh}")
TREASURY_ARC=$(ask TREASURY_ARC "Adresse 0x… qui reçoit l'USDC sur Arc (facultatif)")
SOLANA_RPC=$(ask SOLANA_RPC "Point d'accès Solana (Helius, QuickNode…), facultatif")
ALERT_WEBHOOK=$(ask ALERT_WEBHOOK "Lien Discord ou Slack pour les alertes de sécurité (facultatif)")
RAM_MB=$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo)
echo "Mémoire de ce serveur : $((RAM_MB / 1024)) Go environ."
AV=$(ask ANTIVIRUS "Antivirus ClamAV sur chaque fichier reçu ? oui/non (1,5 Go de mémoire en plus)")
case "$AV" in o*|O*|y*|Y*) AV=oui ;; *) AV=non ;; esac
IMG=$(ask IMAGES "Création d'images (offres payantes) ? oui/non (4 Go de mémoire et 5 Go de disque en plus)")
case "$IMG" in o*|O*|y*|Y*) IMG=oui ;; *) IMG=non ;; esac
# Les deux ensemble demandent environ 8 Go : en dessous, on en garde un seul.
if [ "$AV" = oui ] && [ "$IMG" = oui ] && [ "$RAM_MB" -lt 7600 ]; then
  echo "Antivirus et création d'images ensemble demandent 8 Go de mémoire. Ce serveur en a moins : choisis-en un pour commencer."
  read -r -p "Garder 1) l'antivirus  2) la création d'images [1] : " KEEP </dev/tty || KEEP=1
  if [ "${KEEP:-1}" = 2 ]; then AV=non; else IMG=non; fi
fi
if [ "$IMG" = oui ] && [ "$RAM_MB" -lt 3800 ]; then echo "Moins de 4 Go de mémoire : la création d'images est désactivée."; IMG=non; fi
if [ "$AV" = oui ]; then if [ "$MODE" = docker ]; then CLAMAV_HOST=clamav; else CLAMAV_HOST=127.0.0.1; fi; else CLAMAV_HOST=; fi
# Mémoire donnée à ClawdTrust : on laisse environ 1 Go au système (et 1,5 Go à l'antivirus s'il est là).
SPARE=1024; [ "$AV" = oui ] && SPARE=$((SPARE + 1536))
if [ "$IMG" = oui ]; then WITH_IMAGES=1; M=$(( (RAM_MB - SPARE) / 1024 )); [ "$M" -gt 5 ] && M=5; [ "$M" -lt 3 ] && M=3; MEM_LIMIT=${M}g
else WITH_IMAGES=0; M=$(( (RAM_MB - SPARE) / 1024 )); [ "$M" -gt 2 ] && M=2; [ "$M" -lt 1 ] && M=1; MEM_LIMIT=${M}g; fi
echo "Réglage choisi : antivirus=$AV, création d'images=$IMG, mémoire pour ClawdTrust=$MEM_LIMIT."
SESSION_SECRET=$(old SESSION_SECRET); [ -n "$SESSION_SECRET" ] || SESSION_SECRET=$(openssl rand -hex 32)
CLAWDTRUST_SALT=$(old CLAWDTRUST_SALT); [ -n "$CLAWDTRUST_SALT" ] || CLAWDTRUST_SALT=$(openssl rand -hex 16)

umask 077
cat > .env <<EOF
DOMAIN=$DOMAIN
EMAIL=$EMAIL
PUBLIC_URL=https://$DOMAIN
SESSION_SECRET=$SESSION_SECRET
CLAWDTRUST_SALT=$CLAWDTRUST_SALT
TREASURY_SOLANA=$TREASURY_SOLANA
ADMIN_WALLETS=$ADMIN_WALLETS
TREASURY_ARC=$TREASURY_ARC
SOLANA_RPC=$SOLANA_RPC
ALERT_WEBHOOK=$ALERT_WEBHOOK
ANTIVIRUS=$AV
CLAMAV_HOST=$CLAMAV_HOST
IMAGES=$IMG
WITH_IMAGES=$WITH_IMAGES
MEM_LIMIT=$MEM_LIMIT
TRUST_PROXY=1
NEW_ACCOUNTS_PER_IP=3
PRICE_PRO=6
PRICE_PLUS=10
PRICE_MAX=30
EOF
umask 022
echo "Réglages écrits dans .env (lisible seulement par root)."

# Mémoire de secours sur le disque (évite un arrêt brutal si la mémoire est pleine un instant)
if [ "$(awk '/SwapTotal/ {print $2}' /proc/meminfo)" -eq 0 ] && [ "$RAM_MB" -lt 8192 ]; then
  bleu "Mémoire de secours de 4 Go sur le disque"
  if { fallocate -l 4G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=4096 status=none; } \
     && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; then
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  else echo "Mémoire de secours impossible à créer, on continue sans."; rm -f /swapfile; fi
  sysctl -q vm.swappiness=10; grep -q '^vm.swappiness' /etc/sysctl.conf || echo 'vm.swappiness=10' >> /etc/sysctl.conf
fi

# Docker : installé et vérifié ; s'il ne peut pas tourner ici (certains VPS), on passe sans Docker
if [ "$MODE" = docker ]; then
  bleu "Docker"
  if ! install_docker; then
    echo "Docker ne peut pas tourner sur ce serveur. On installe ClawdTrust sans Docker (Node.js directement)."
    MODE=node
    [ "$AV" = oui ] && CLAMAV_HOST=127.0.0.1 && sed -i 's/^CLAMAV_HOST=.*/CLAMAV_HOST=127.0.0.1/' .env
  fi
fi

if [ "$MODE" = node ]; then
  bleu "Node.js 22, lecture des images (Tesseract) et des PDF"
  install_node || { echo "Impossible d'installer Node.js 20 ou plus récent."; exit 1; }
  pkg_install ocr || echo "Lecture des images non installée : le reste marche."
  if [ "$AV" = oui ]; then
    pkg_install antivirus || true
    CONF=$(ls /etc/clamav/clamd.conf /etc/clamd.d/scan.conf /etc/clamd.conf 2>/dev/null | head -1 || true)
    if [ -n "$CONF" ]; then
      sed -i 's/^Example/#Example/' "$CONF"
      grep -q '^TCPSocket' "$CONF" || printf 'TCPSocket 3310\nTCPAddr 127.0.0.1\n' >> "$CONF"
      # la mise à jour des signatures ne double plus la mémoire de l'antivirus (important sous 8 Go)
      grep -q '^ConcurrentDatabaseReload' "$CONF" || echo 'ConcurrentDatabaseReload no' >> "$CONF"
      freshclam >/dev/null 2>&1 || true
      for s in clamav-freshclam clamav-daemon clamd@scan clamd freshclam; do svc_enable "$s" 2>/dev/null || true; done
    else echo "Antivirus non installé sur ce système : les fichiers restent vérifiés par les règles de ClawdTrust."; fi
  fi
  if [ "$IMG" = oui ]; then
    bleu "Moteur d'images (compilation, quelques minutes)"
    pkg_install build || true
    [ -x /usr/local/bin/sd-cli ] || bash scripts/image-engine.sh build /usr/local/bin
  fi
  id clawdtrust >/dev/null 2>&1 || useradd --system --home "$DIR" --shell /usr/sbin/nologin clawdtrust 2>/dev/null || adduser -S -H -h "$DIR" clawdtrust
  mkdir -p "$DIR/data" "$DIR/memory" && chown -R clawdtrust "$DIR/data" "$DIR/memory"
  chmod 600 .env && chown clawdtrust .env
fi

# HTTPS : Caddy (certificat automatique), sauf si un serveur web occupe déjà les ports 80/443
bleu "HTTPS"
OWNER=$(web_ports_owner)
HOST_CADDY=no; if command -v caddy >/dev/null 2>&1 && { [ "$INIT" != systemd ] || systemctl is-active --quiet caddy; }; then HOST_CADDY=yes; fi
if [ -n "$OWNER" ] && [ "$OWNER" != caddy ]; then
  HTTPS=existing; write_proxy_examples
  echo "Les ports web sont déjà utilisés par : $OWNER. Je n'y touche pas."
  echo "Configuration prête pour ton serveur web : deploy/nginx-clawdtrust.conf ou deploy/apache-clawdtrust.conf"
elif [ "$MODE" = docker ] && [ "$HOST_CADDY" = no ]; then
  HTTPS=docker; write_caddyfile clawdtrust:3000 deploy/Caddyfile
  echo "Caddy tourne dans Docker : certificat HTTPS automatique pour $DOMAIN."
else
  HTTPS=host; install_caddy_host || { echo "Impossible d'installer Caddy."; exit 1; }
  write_caddyfile 127.0.0.1:3000 /etc/caddy/Caddyfile
  svc_enable caddy || true
  { systemctl reload caddy 2>/dev/null || rc-service caddy reload 2>/dev/null || caddy reload --config /etc/caddy/Caddyfile 2>/dev/null; } || true
  echo "Caddy installé sur la machine : certificat HTTPS automatique pour $DOMAIN."
fi

bleu "Pare-feu"
open_firewall
echo "$FIREWALL. ClawdTrust (3000) n'écoute que sur la machine elle-même."

if [ "$IMG" = oui ]; then
  bleu "Modèle d'images (téléchargement d'environ 4 Go)"
  bash scripts/image-engine.sh model "$DIR/models"
fi

bleu "Lancement de ClawdTrust (la première fois prend quelques minutes)"
if [ "$MODE" = docker ]; then
  PROFILES=""; [ "$HTTPS" = docker ] && PROFILES="$PROFILES --profile https"
  if [ "$AV" = oui ]; then
    PROFILES="$PROFILES --profile antivirus"
    # réglage de l'antivirus : la mise à jour des signatures ne double plus sa mémoire (important sous 8 Go)
    mkdir -p clamav
    docker run --rm --entrypoint cat clamav/clamav:stable /etc/clamav/clamd.conf > clamav/clamd.conf 2>/dev/null || : > clamav/clamd.conf
    grep -q '^ConcurrentDatabaseReload' clamav/clamd.conf || echo 'ConcurrentDatabaseReload no' >> clamav/clamd.conf
    if grep -q '^TCPSocket' clamav/clamd.conf; then
      printf 'services:\n  clamav:\n    volumes:\n      - ./clamav/clamd.conf:/etc/clamav/clamd.conf:ro\n' > docker-compose.override.yml
    fi
  fi
  $DC $PROFILES up -d --build
  if [ "$IMG" = oui ]; then # modèle allégé avec le moteur de l'image Docker
    $DC run --rm --no-deps -v "$DIR/models:/conv" --entrypoint /opt/sd/sd-cli clawdtrust -M convert -m /conv/v1-5-pruned-emaonly.safetensors -o /conv/sd15.q8_0.gguf --type q8_0 >/dev/null 2>&1 \
      && rm -f "$DIR/models/v1-5-pruned-emaonly.safetensors" && echo "Modèle allégé." || echo "Modèle complet gardé (allègement impossible)."
    $DC restart clawdtrust >/dev/null
  fi
else
  [ "$IMG" = oui ] && bash scripts/image-engine.sh convert /usr/local/bin/sd-cli "$DIR/models" || true
  NODE_BIN=$(command -v node)
  if [ "$INIT" = systemd ]; then
    cat > /etc/systemd/system/clawdtrust.service <<UNIT
[Unit]
Description=ClawdTrust
After=network.target
[Service]
User=clawdtrust
WorkingDirectory=$DIR
Environment=NODE_ENV=production PORT=3000 HOST=127.0.0.1 DATA_DIR=$DIR/data
ExecStart=$NODE_BIN server.js
Restart=always
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true
[Install]
WantedBy=multi-user.target
UNIT
    systemctl daemon-reload && systemctl enable clawdtrust >/dev/null && systemctl restart clawdtrust
  elif [ "$INIT" = openrc ]; then
    cat > /etc/init.d/clawdtrust <<RC
#!/sbin/openrc-run
description="ClawdTrust"
command="$NODE_BIN"
command_args="server.js"
command_user="clawdtrust"
directory="$DIR"
command_background=true
pidfile="/run/clawdtrust.pid"
supervisor=supervise-daemon
export NODE_ENV=production PORT=3000 HOST=127.0.0.1 DATA_DIR=$DIR/data
depend() { need net; }
RC
    chmod +x /etc/init.d/clawdtrust && svc_enable clawdtrust && rc-service clawdtrust restart >/dev/null 2>&1 || true
  else
    echo "Pas de gestionnaire de services : je lance ClawdTrust en arrière-plan (il faudra le relancer après un redémarrage)."
    (cd "$DIR" && NODE_ENV=production PORT=3000 HOST=127.0.0.1 DATA_DIR="$DIR/data" nohup su -s /bin/sh clawdtrust -c "$NODE_BIN server.js" >> "$DIR/data/clawdtrust.log" 2>&1 &)
  fi
fi
for i in $(seq 1 60); do
  if curl -fs http://127.0.0.1:3000/api/health >/dev/null; then ok=1; break; fi; sleep 3
done
if [ "$MODE" = docker ]; then LOGS="$DC logs -f clawdtrust"; elif [ "$INIT" = systemd ]; then LOGS="journalctl -u clawdtrust -f"; else LOGS="tail -f $DIR/data/clawdtrust.log /var/log/messages"; fi
[ "${ok:-}" = 1 ] || { echo "ClawdTrust ne répond pas. Regarde : $LOGS"; exit 1; }

bleu "Sauvegarde automatique chaque nuit (comptes, abonnements, historiques)"
mkdir -p /root/sauvegardes-clawdtrust
if [ "$MODE" = docker ]; then DUMP="$DC exec -T clawdtrust tar czf - -C /app data"; else DUMP="tar czf - -C $DIR data"; fi
add_nightly "cd $DIR && $DUMP > /root/sauvegardes-clawdtrust/data-\$(date +\%F).tgz && find /root/sauvegardes-clawdtrust -name 'data-*.tgz' -mtime +14 -delete"

bleu "C'est en ligne"
echo "Système   : $OS_NAME ($ARCH), mode $MODE"
if [ "$HTTPS" = existing ]; then
  echo "Site      : branche ton serveur web avec deploy/nginx-clawdtrust.conf ou deploy/apache-clawdtrust.conf, puis https://$DOMAIN"
else
  echo "Site      : https://$DOMAIN  (le certificat arrive en moins d'une minute si le domaine pointe bien ici)"
fi
echo "Serveur IA: https://$DOMAIN/mcp  (clés dans Paramètres > Connecteurs)"
echo "Logs      : $LOGS"
echo "Mettre à jour après un nouveau ZIP : relance la même commande (tes réglages sont gardés)"
