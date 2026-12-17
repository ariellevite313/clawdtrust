# Fonctions de l'installateur de ClawdTrust, pour qu'il marche sur tout type de serveur Linux :
# Ubuntu, Debian, Rocky, AlmaLinux, RHEL, CentOS Stream, Fedora, Amazon Linux, openSUSE, Alpine, Arch ;
# processeurs Intel/AMD (x86_64) et ARM (aarch64) ; systemd ou OpenRC ; ufw, firewalld ou pas de pare-feu.
# Chargé par scripts/installer.sh (aussi testé tout seul par test.js).

# --- Quel système ?
detect_system() {
  OS_ID=unknown; OS_LIKE=""; OS_NAME="Linux"
  if [ -r "${OS_RELEASE:-/etc/os-release}" ]; then
    # shellcheck disable=SC1090
    OS_ID=$(. "${OS_RELEASE:-/etc/os-release}"; echo "${ID:-unknown}")
    OS_LIKE=$(. "${OS_RELEASE:-/etc/os-release}"; echo "${ID_LIKE:-}")
    OS_NAME=$(. "${OS_RELEASE:-/etc/os-release}"; echo "${PRETTY_NAME:-$ID}")
  fi
  case " $OS_ID $OS_LIKE " in
    *" debian "*|*" ubuntu "*|*" raspbian "*) FAMILY=debian; PKG=apt ;;
    *" fedora "*|*" rhel "*|*" centos "*|*" rocky "*|*" almalinux "*|*" amzn "*|*" ol "*) FAMILY=rhel; PKG=dnf; command -v dnf >/dev/null 2>&1 || PKG=yum ;;
    *" suse "*|*" opensuse "*|*" sles "*|*" opensuse-leap "*|*" opensuse-tumbleweed "*) FAMILY=suse; PKG=zypper ;;
    *" alpine "*) FAMILY=alpine; PKG=apk ;;
    *" arch "*|*" manjaro "*|*" endeavouros "*) FAMILY=arch; PKG=pacman ;;
    *) FAMILY=other; PKG=none
       for p in apt-get dnf yum zypper apk pacman; do if command -v $p >/dev/null 2>&1; then PKG=${p%-get}; break; fi; done ;;
  esac
  case "$(uname -m)" in x86_64|amd64) ARCH=x86_64; NODE_ARCH=x64 ;; aarch64|arm64) ARCH=aarch64; NODE_ARCH=arm64 ;; *) ARCH=$(uname -m); NODE_ARCH="" ;; esac
  if [ -d /run/systemd/system ]; then INIT=systemd; elif command -v rc-service >/dev/null 2>&1; then INIT=openrc; else INIT=none; fi
}

# --- Installer des paquets (noms génériques traduits pour chaque système). Ne s'arrête pas si un paquet manque.
pkg_names() { # $1 = nom générique
  case "$PKG:$1" in
    apt:base) echo "curl ca-certificates openssl tar gzip cron" ;;
    dnf:base|yum:base) echo "curl ca-certificates openssl tar gzip cronie" ;;
    zypper:base) echo "curl ca-certificates openssl tar gzip cron" ;;
    apk:base) echo "curl ca-certificates openssl tar gzip bash" ;;
    pacman:base) echo "curl ca-certificates openssl tar gzip cronie" ;;
    apt:ocr) echo "tesseract-ocr tesseract-ocr-fra tesseract-ocr-eng poppler-utils" ;;
    dnf:ocr|yum:ocr) echo "tesseract tesseract-langpack-fra tesseract-langpack-eng poppler-utils" ;;
    zypper:ocr) echo "tesseract-ocr tesseract-ocr-traineddata-french tesseract-ocr-traineddata-english poppler-tools" ;;
    apk:ocr) echo "tesseract-ocr tesseract-ocr-data-fra tesseract-ocr-data-eng poppler-utils" ;;
    pacman:ocr) echo "tesseract tesseract-data-fra tesseract-data-eng poppler" ;;
    apt:antivirus) echo "clamav-daemon clamav-freshclam" ;;
    dnf:antivirus|yum:antivirus) echo "clamav clamd clamav-update" ;;
    zypper:antivirus) echo "clamav" ;;
    apk:antivirus) echo "clamav clamav-daemon freshclam" ;;
    pacman:antivirus) echo "clamav" ;;
    apt:build) echo "git cmake build-essential libgomp1" ;;
    dnf:build|yum:build) echo "git cmake gcc gcc-c++ make libgomp" ;;
    zypper:build) echo "git cmake gcc gcc-c++ make libgomp1" ;;
    apk:build) echo "git cmake build-base libgomp" ;;
    pacman:build) echo "git cmake base-devel" ;;
    *) echo "" ;;
  esac
}
pkg_install() { # $@ = noms génériques
  local names=""; for g in "$@"; do names="$names $(pkg_names "$g")"; done
  [ -n "${names// /}" ] || return 0
  case "$PKG" in
    apt) DEBIAN_FRONTEND=noninteractive apt-get update -y >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y $names >/dev/null 2>&1 ;;
    dnf|yum) # EPEL apporte Tesseract et ClamAV sur Rocky, Alma et RHEL
      case " $OS_ID " in *" fedora "*|*" amzn "*) ;; *) $PKG install -y epel-release >/dev/null 2>&1 || true ;; esac
      $PKG install -y $names >/dev/null 2>&1 || for n in $names; do $PKG install -y "$n" >/dev/null 2>&1 || true; done ;;
    zypper) zypper --non-interactive install $names >/dev/null 2>&1 || true ;;
    apk) apk add --no-cache $names >/dev/null 2>&1 || for n in $names; do apk add --no-cache "$n" >/dev/null 2>&1 || true; done ;;
    pacman) pacman -Sy --noconfirm --needed $names >/dev/null 2>&1 || true ;;
    *) return 1 ;;
  esac
}

# --- Démarrer un service au démarrage du serveur (systemd ou OpenRC)
svc_enable() { # $1 = nom
  if [ "$INIT" = systemd ]; then systemctl enable --now "$1" >/dev/null 2>&1
  elif [ "$INIT" = openrc ]; then rc-update add "$1" default >/dev/null 2>&1; rc-service "$1" start >/dev/null 2>&1
  else return 1; fi
}

# --- Ports SSH réellement utilisés (pour ne jamais te fermer la porte)
ssh_ports() {
  local p=""
  if command -v sshd >/dev/null 2>&1; then p=$(sshd -T 2>/dev/null | awk '$1=="port"{print $2}' | sort -u | tr '\n' ' '); fi
  if [ -z "$p" ] && command -v ss >/dev/null 2>&1; then p=$(ss -ltnpH 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]}' | sort -u | tr '\n' ' '); fi
  [ -n "${p// /}" ] || p=22
  set -- $p; echo "$*"   # sans outil extérieur : marche même sur un système minimal
}
# --- Qui occupe déjà les ports web ? (nginx, apache, un panneau…) ; vide si libres
web_ports_owner() {
  command -v ss >/dev/null 2>&1 || { echo ""; return; }
  ss -ltnpH 2>/dev/null | awk '$4 ~ /:(80|443)$/ {print $0}' | grep -oE '"[^"]+"' | tr -d '"' | grep -v -E '^(caddy|docker-proxy)$' | sort -u | head -3 | tr '\n' ' ' | sed 's/ *$//'
}

# --- Pare-feu : ufw, sinon firewalld, sinon rien (on te le dit)
open_firewall() {
  local ports; ports="$(ssh_ports)"
  if command -v ufw >/dev/null 2>&1 || { [ "$PKG" = apt ] && pkg_install_raw ufw; }; then
    for p in $ports; do ufw allow "$p/tcp" >/dev/null; done
    ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
    ufw --force enable >/dev/null && FIREWALL="ufw (SSH $ports, 80, 443)"
  elif command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
    for p in $ports; do firewall-cmd --permanent --add-port="$p/tcp" >/dev/null; done
    firewall-cmd --permanent --add-service=http >/dev/null; firewall-cmd --permanent --add-service=https >/dev/null; firewall-cmd --permanent --add-port=443/udp >/dev/null
    firewall-cmd --reload >/dev/null && FIREWALL="firewalld (SSH $ports, 80, 443)"
  else
    FIREWALL="aucun pare-feu sur la machine : vérifie que l'hébergeur laisse passer les ports 80 et 443"
  fi
}
pkg_install_raw() { [ "$PKG" = apt ] && DEBIAN_FRONTEND=noninteractive apt-get install -y "$@" >/dev/null 2>&1; }

# --- Docker et Docker Compose, sur n'importe quel système
install_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && sh /tmp/get-docker.sh >/dev/null 2>&1 || true
  fi
  if ! command -v docker >/dev/null 2>&1; then # systèmes que le script officiel ne connaît pas
    case "$PKG" in
      dnf|yum) $PKG install -y docker >/dev/null 2>&1 || $PKG install -y moby-engine >/dev/null 2>&1 || true ;;
      apk) apk add --no-cache docker docker-cli-compose >/dev/null 2>&1 || true ;;
      pacman) pacman -Sy --noconfirm --needed docker docker-compose >/dev/null 2>&1 || true ;;
      zypper) zypper --non-interactive install docker docker-compose >/dev/null 2>&1 || true ;;
      apt) pkg_install_raw docker.io docker-compose-v2 || pkg_install_raw docker.io docker-compose || true ;;
    esac
  fi
  command -v docker >/dev/null 2>&1 || return 1
  svc_enable docker || true
  # Compose : « docker compose », sinon l'ancien « docker-compose », sinon on pose le module officiel
  if docker compose version >/dev/null 2>&1; then DC="docker compose"
  elif command -v docker-compose >/dev/null 2>&1; then DC="docker-compose"
  else
    mkdir -p /usr/local/lib/docker/cli-plugins
    curl -fsSL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-$ARCH" -o /usr/local/lib/docker/cli-plugins/docker-compose \
      && chmod +x /usr/local/lib/docker/cli-plugins/docker-compose && docker compose version >/dev/null 2>&1 && DC="docker compose" || return 1
  fi
  # Docker doit vraiment pouvoir lancer un conteneur (pas toujours possible sur certains VPS OpenVZ/LXC)
  timeout 120 docker run --rm hello-world >/dev/null 2>&1
}

# --- Node.js 22 sans Docker : paquets du système si assez récents, sinon la version officielle de nodejs.org
install_node() {
  if command -v node >/dev/null 2>&1 && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]; then return 0; fi
  case "$PKG" in
    apt) curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/ns.sh && bash /tmp/ns.sh >/dev/null 2>&1 && pkg_install_raw nodejs ;;
    dnf|yum) curl -fsSL https://rpm.nodesource.com/setup_22.x -o /tmp/ns.sh && bash /tmp/ns.sh >/dev/null 2>&1 && $PKG install -y nodejs >/dev/null 2>&1 ;;
    apk) apk add --no-cache nodejs >/dev/null 2>&1 ;;
    pacman) pacman -Sy --noconfirm --needed nodejs >/dev/null 2>&1 ;;
    zypper) zypper --non-interactive install nodejs22 >/dev/null 2>&1 ;;
  esac
  if command -v node >/dev/null 2>&1 && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]; then return 0; fi
  [ -n "$NODE_ARCH" ] || return 1
  local v; v=$(curl -fsSL https://nodejs.org/dist/index.json | grep -oE '"version":"v22\.[0-9.]+"' | head -1 | cut -d'"' -f4)
  [ -n "$v" ] || return 1
  curl -fsSL "https://nodejs.org/dist/$v/node-$v-linux-$NODE_ARCH.tar.xz" | tar -xJ -C /usr/local --strip-components=1
  command -v node >/dev/null 2>&1
}

# --- Caddy (HTTPS automatique) sur la machine, pour le mode sans Docker
install_caddy_host() {
  command -v caddy >/dev/null 2>&1 && return 0
  case "$PKG" in
    apt) pkg_install_raw debian-keyring debian-archive-keyring apt-transport-https gnupg
         curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
         curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
         apt-get update -y >/dev/null 2>&1; pkg_install_raw caddy ;;
    dnf) dnf install -y 'dnf-command(copr)' >/dev/null 2>&1; dnf copr enable -y @caddy/caddy >/dev/null 2>&1; dnf install -y caddy >/dev/null 2>&1 ;;
    apk) apk add --no-cache caddy >/dev/null 2>&1 ;;
    pacman) pacman -Sy --noconfirm --needed caddy >/dev/null 2>&1 ;;
    zypper) zypper --non-interactive install caddy >/dev/null 2>&1 ;;
  esac
  command -v caddy >/dev/null 2>&1 && return 0
  # dernier recours : le programme officiel de Caddy, avec son service
  local a; case "$ARCH" in x86_64) a=amd64 ;; aarch64) a=arm64 ;; *) return 1 ;; esac
  curl -fsSL "https://caddyserver.com/api/download?os=linux&arch=$a" -o /usr/local/bin/caddy && chmod +x /usr/local/bin/caddy || return 1
  id caddy >/dev/null 2>&1 || useradd --system --home /var/lib/caddy --create-home --shell /usr/sbin/nologin caddy 2>/dev/null || adduser -S -h /var/lib/caddy caddy 2>/dev/null || true
  if [ "$INIT" = systemd ]; then
    cat > /etc/systemd/system/caddy.service <<'UNIT'
[Unit]
Description=Caddy
After=network-online.target
[Service]
User=caddy
ExecStart=/usr/local/bin/caddy run --environ --config /etc/caddy/Caddyfile
ExecReload=/usr/local/bin/caddy reload --config /etc/caddy/Caddyfile --force
AmbientCapabilities=CAP_NET_BIND_SERVICE
Restart=on-failure
[Install]
WantedBy=multi-user.target
UNIT
    systemctl daemon-reload
  fi
}

# --- Fichier Caddy : $1 = adresse de ClawdTrust (127.0.0.1:3000 ou clawdtrust:3000), $2 = fichier
write_caddyfile() {
  mkdir -p "$(dirname "$2")"
  cat > "$2" <<EOF
{
	email $EMAIL
}
$DOMAIN, www.$DOMAIN {
	encode zstd gzip
	request_body {
		max_size 110MB
	}
	reverse_proxy $1
}
EOF
}

# --- Serveur web déjà là (nginx, Apache, panneau) : on ne touche à rien, on prépare sa configuration
write_proxy_examples() {
  mkdir -p deploy
  cat > deploy/nginx-clawdtrust.conf <<EOF
# À mettre dans /etc/nginx/conf.d/ (puis : certbot --nginx -d $DOMAIN -d www.$DOMAIN)
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;
    client_max_body_size 110m;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
    }
}
EOF
  cat > deploy/apache-clawdtrust.conf <<EOF
# Apache (a2enmod proxy proxy_http headers), puis : certbot --apache -d $DOMAIN -d www.$DOMAIN
<VirtualHost *:80>
    ServerName $DOMAIN
    ServerAlias www.$DOMAIN
    LimitRequestBody 115343360
    ProxyPreserveHost On
    ProxyTimeout 300
    ProxyPass / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/
    RequestHeader set X-Forwarded-Proto "http"
</VirtualHost>
EOF
}

# --- Tâche de chaque nuit (cron classique, ou crontab d'Alpine)
add_nightly() { # $1 = commande
  if [ -d /etc/cron.d ]; then printf '# ClawdTrust : sauvegarde chaque nuit à 3 h, gardée 14 jours\n0 3 * * * root %s\n' "$1" > /etc/cron.d/clawdtrust-sauvegarde; chmod 644 /etc/cron.d/clawdtrust-sauvegarde
  else (crontab -l 2>/dev/null | grep -v clawdtrust-sauvegarde; echo "0 3 * * * $1 # clawdtrust-sauvegarde") | crontab -; fi
  svc_enable cron 2>/dev/null || svc_enable crond 2>/dev/null || svc_enable cronie 2>/dev/null || true
}
