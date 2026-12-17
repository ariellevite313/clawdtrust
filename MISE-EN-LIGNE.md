# Mettre ClawdTrust en ligne (pas à pas, pour débutant)

## Pourquoi Netlify affichait « Page not found »
Netlify Drop ne sert que des pages fixes, et la page d'accueil doit être tout en haut du dossier envoyé.
Le ZIP du site contient un dossier `clawdtrust/` : Netlify ne trouvait donc pas `index.html`.
Surtout, ClawdTrust a un vrai serveur (analyses, comptes, paiements, connexion de Claude et ChatGPT) : Netlify ne peut pas le faire tourner.

Ton adresse : **https://clawdtrust.si**

## ClawdTrust marche sur n'importe quel serveur
Il n'a aucune dépendance à installer : seulement **Node.js 20 ou plus**, ou **Docker**. Ses données (comptes, abonnements, historiques) vont dans un dossier : il faut juste un disque qui les garde.

| Hébergement | Comment | Fichier fourni |
|---|---|---|
| Ton propre serveur Linux (Hetzner, OVH, Contabo, DigitalOcean, Raspberry Pi…) | `sudo bash scripts/installer.sh` | `scripts/installer.sh`, `docker-compose.yml` |
| Le même, sans Docker | `sudo bash scripts/installer.sh --sans-docker` | service systemd créé tout seul |
| Render | New > Blueprint | `render.yaml` |
| Railway | New Project > dépôt GitHub, ajouter un volume sur `/app/data` | `railway.json`, `Dockerfile` |
| Fly.io | `fly launch`, puis un volume `donnees` | `fly.toml` |
| Heroku, Scalingo, Clever Cloud, Dokku | dépôt Git, le `Procfile` suffit (avec un disque persistant) | `Procfile` |
| cPanel ou Plesk avec Node.js | fichier de démarrage `server.js`, réglages dans `.env` | `.env.example` |
| Windows ou Mac | `node server.js` dans le dossier | rien de plus |

Les réglages se mettent soit dans les variables de l'hébergeur, soit dans un fichier `.env` à côté de `server.js` (copie `.env.example`).

**Ce qui ne marche pas** : les hébergeurs de pages fixes (Netlify Drop, GitHub Pages) et les fonctions sans disque (Vercel, Netlify Functions) : ils ne gardent pas les comptes ni les paiements.

## A. Render (le plus simple, tout se fait sur leur site, environ 7,25 $ par mois)
1. Mets le contenu du dossier `clawdtrust` dans un dépôt GitHub **privé** (je peux le faire pour toi si tu me donnes le nom du dépôt).
2. Sur render.com : **New > Blueprint**, choisis ce dépôt. Render lit `render.yaml` : serveur, disque pour les comptes, secrets générés tout seuls.
3. Remplis `PUBLIC_URL` (`https://clawdtrust.si`), `TREASURY_SOLANA` (l'adresse qui reçoit les paiements) et, si tu veux, `ALERT_WEBHOOK`.
4. **Settings > Custom Domains** : ajoute `clawdtrust.si` et `www.clawdtrust.si`, puis copie chez ton registraire les enregistrements DNS que Render affiche. Le HTTPS est automatique.
5. À chaque nouvelle version poussée sur GitHub, Render remet le site à jour tout seul.

Le plan gratuit de Render s'endort et efface le disque : il ne convient pas à de vrais clients.

## B. Ton propre serveur (VPS, environ 5 € par mois, 30 minutes)
1. **Louer un serveur** Ubuntu 24.04, 2 Go de mémoire (Hetzner CX22, DigitalOcean, Contabo… environ 5 € par mois).
2. **Nom de domaine** : chez ton registraire, crée un enregistrement **A** pour `clawdtrust.si` vers l'adresse IP du serveur, et un autre pour `www.clawdtrust.si`.
3. **Envoyer le ZIP** sur le serveur. Depuis un ordinateur :
   `scp ClawdTrust-site.zip root@IP_DU_SERVEUR:/root/`
   Depuis un téléphone : l'app Termius (SFTP) fait la même chose.
4. **Se connecter au serveur** : `ssh root@IP_DU_SERVEUR`
5. **Installer** :
   ```
   apt-get update && apt-get install -y unzip
   unzip ClawdTrust-site.zip && cd clawdtrust
   sudo bash scripts/installer.sh
   ```
   Le script pose ses questions (domaine, e-mail, adresses qui reçoivent les paiements), installe tout, active le HTTPS, ferme les ports inutiles, lance ClawdTrust et programme une sauvegarde chaque nuit.
6. Le script te demande le domaine : réponds `clawdtrust.si`. Ensuite, ouvre `https://clawdtrust.si`. C'est en ligne.

**Mettre à jour plus tard** : envoie le nouveau ZIP, décompresse-le au même endroit, puis relance `sudo bash scripts/installer.sh` (tes réglages et tes comptes sont gardés).

## Ne jamais faire
- Mettre une clé privée de portefeuille sur le serveur : il n'en a pas besoin, seulement les adresses qui reçoivent.
- Envoyer le fichier `.env` ou le dossier `data/` à quelqu'un.
- Ouvrir le port 3000 au public.

Pour aller plus loin (SSO, voix off, MCP, bannir une adresse) : voir `DEPLOIEMENT.md`.

## Serveur de 6 Go de mémoire (pour commencer)

- Choisis **Ubuntu 24.04**, au moins **2 processeurs** et **40 Go de disque**.
- À l'installation, réponds **oui** à l'antivirus et **non** à la création d'images. Le bouton « Créer une image » reste grisé : il s'allume tout seul le jour où tu relances l'installateur avec **oui** (prévois alors 8 Go si tu veux garder l'antivirus).
- L'installateur règle tout seul la mémoire donnée à ClawdTrust (2 Go), laisse 1,5 Go à l'antivirus et ajoute 4 Go de mémoire de secours sur le disque.

## Tout type de serveur

L'installateur (`sudo bash scripts/installer.sh`) s'adapte tout seul :

- **Systèmes** : Ubuntu, Debian, Rocky Linux, AlmaLinux, RHEL, CentOS Stream, Fedora, Amazon Linux, openSUSE, Alpine, Arch.
- **Processeurs** : Intel/AMD (x86_64) et ARM (aarch64, par exemple les serveurs Ampere ou Graviton).
- **Mémoire** : il règle ClawdTrust selon la mémoire du serveur (1 Go minimum) et ajoute une mémoire de secours sur le disque.
- **HTTPS** : si les ports 80 et 443 sont libres, Caddy fait le certificat tout seul. Si un serveur web est déjà là (nginx, Apache, un panneau d'hébergement), il n'y touche pas et prépare `deploy/nginx-clawdtrust.conf` et `deploy/apache-clawdtrust.conf`.
- **Pare-feu** : ufw ou firewalld, en gardant ton port SSH même s'il n'est pas 22. Pense aussi au pare-feu de l'hébergeur (ports 80 et 443 ouverts).
- **Docker impossible** (certains VPS) : il bascule tout seul sans Docker, avec Node.js.
- **Hébergeurs sans serveur à gérer** : Render (`render.yaml`), Fly.io (`fly.toml`), Railway (`railway.json`), ou tout service qui lance un `Procfile`.
