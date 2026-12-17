# Installer ClawdTrust sur un serveur

ClawdTrust n'a besoin d'aucune IA externe ni de carte graphique : tout tourne sur ton serveur.

## 1. Choisir le serveur
N'importe quel petit serveur Linux (1 Go de mémoire suffit) chez Hetzner, OVH, DigitalOcean, Contabo…

## 2. Installer Docker (Ubuntu)
```
curl -fsSL https://get.docker.com -o get-docker.sh
less get-docker.sh          # relire le script avant de l'exécuter
sudo sh get-docker.sh
```

## 3. Récupérer ClawdTrust et le lancer
```
git clone https://github.com/ClawdTrust/clawdtrust.git
cd clawdtrust
docker compose up -d
```
Vérifier : `curl http://localhost:3000/api/health`.

## 4. Mettre un nom de domaine et HTTPS
Le plus simple est d'installer **Caddy** devant ClawdTrust : il obtient tout seul un certificat HTTPS.
```
sudo apt install caddy
echo 'clawdtrust.ton-domaine.com {
  reverse_proxy localhost:3000
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```
Puis fermer le port 3000 au public (pare-feu : `sudo ufw allow 22,80,443/tcp && sudo ufw enable`).

## 5. Sécurité du serveur
- Connexion SSH par clé, mot de passe désactivé.
- Mises à jour : `git pull && docker compose up -d --build`.

## 6. Faire apprendre ClawdTrust
Les failles les plus sûres trouvées à l'usage et les clics « Utile » / « Faux positif » s'accumulent dans le volume `memoire` (`memory/ia-apprise.jsonl`). Régulièrement :
```
docker compose exec clawdtrust node train.js --memoire
docker compose restart clawdtrust
```
Le modèle (`memory/model.json`) intègre alors ce que l'usage lui a appris, et ClawdTrust devient plus juste.

## 7. Comptes, abonnement et équipes
Les comptes, équipes, historiques et journaux d'audit sont gardés dans `DATA_DIR` (volume `donnees` avec Docker). **Ce volume doit être sauvegardé** (une copie par jour suffit) : c'est lui qui contient les abonnements payés.

Connexion : Phantom, Solflare (Solana) ou MetaMask (Arc / EVM). L'utilisateur signe un message : aucune transaction, aucun frais. Sur téléphone, sans extension, le site s'ouvre dans le navigateur intégré du portefeuille.

Activer l'abonnement (Pro 6 $, Plus 10 $ = 3 × Pro, Max 30 $ = 10 × Plus, par mois) : dans `.env`, indiquer les adresses qui **reçoivent** les paiements, puis `docker compose up -d`.
```
PUBLIC_URL=https://clawdtrust.ton-domaine.com
TREASURY_SOLANA=<ton adresse Solana>     # reçoit USDC, SOL et CLT
TREASURY_ARC=<ton adresse 0x…>           # reçoit l'USDC sur Arc
CLT_MINT=<adresse du jeton CLT>          # active le paiement en CLT (−20 %)
SOLANA_RPC=<point d'accès Helius / QuickNode>   # recommandé en production
```
Le serveur relit chaque paiement sur la blockchain (montant, destinataire, référence unique du devis) et refuse une transaction déjà utilisée. Les clés privées des adresses de réception ne sont **jamais** nécessaires au serveur : ne les mets nulle part.

**Avant d'ouvrir au public, fais un vrai paiement de test** avec chaque moyen (USDC Arc, USDC Solana, SOL, CLT) en abaissant temporairement `PRICE_PRO=1`. Pour tester sur Solana devnet : `SOLANA_RPC=https://api.devnet.solana.com` et `USDC_MINT=<mint USDC devnet>`.

Limite hebdomadaire : chaque analyse coûte des points (code collé, site, API : 1 ; dépôt, ZIP, APK : 2, +1 par 20 Mo ; mode Approfondi : ×2). La semaine commence à la première analyse et se réinitialise 7 jours plus tard. Réglages : `FREE_WEEKLY`, `PRO_WEEKLY`, `FREE_UPLOAD_MB`.

Équipes : un abonné crée une équipe, invite par lien (valable 7 jours, usage unique) avec un rôle (propriétaire, admin, membre, lecteur). Les `TEAM_SEATS` premiers membres profitent du Pro du propriétaire. Chaque action est scellée dans un journal d'audit chaîné (export CSV) : toute modification du fichier est détectée.

## 8. SSO d'entreprise (facultatif)
Créer une application « OpenID Connect » chez le fournisseur (Google Workspace, Microsoft Entra, Okta…) avec l'adresse de retour `https://<ton domaine>/api/auth/sso/callback`, puis :
```
OIDC_ISSUER=https://accounts.google.com
OIDC_CLIENT_ID=…
OIDC_CLIENT_SECRET=…
OIDC_ALLOWED_DOMAINS=ton-entreprise.com
OIDC_TEAM=t_…            # équipe rejointe automatiquement (facultatif)
```
Le bouton « SSO » apparaît alors sur l'accueil et dans la fenêtre de connexion.

## 9. Intégrations CI et VS Code
- **GitHub** : l'action `action.yml` commente chaque pull request (résumé + commentaire sur chaque ligne fautive, avec la correction en suggestion) et remplit l'onglet Security.
- **GitLab** : `ci/gitlab-ci.yml` (onglet Sécurité + annotations dans le diff ; commentaire de merge request si `CLAWDTRUST_GITLAB_TOKEN` est défini).
- **Bitbucket** : `ci/bitbucket-pipelines.yml` (rapport et annotations Code Insights).
- **VS Code** : `npm run vsix` construit l'extension, servie sur `/downloads/clawdtrust.vsix`. Installation : VS Code → Extensions → « … » → *Install from VSIX*.
- **Ligne de commande** : `node cli.js . --fix` applique les correctifs sûrs ; `--patch fix.diff`, `--format sbom|gitlab|codequality|bitbucket|sarif`.

## 10. Vérifier avant la mise en ligne
```
npm run test:tout      # moteur (43 tests), comptes et paiements (31), SSO (9)
```

## 11. Langue des résultats (français / anglais)

Le moteur écrit en français ; la langue demandée est appliquée à la sortie (`lib/i18n.js`, dictionnaire `i18n/en.json`).
- Site et API : l'interface envoie `x-ct-lang: fr|en` (ou le champ `lang` du corps JSON) ; sans indication, le français est servi.
- Ligne de commande : `node cli.js . --lang en` (sinon `CLAWDTRUST_LANG`, sinon la langue du système).
- Extension VS Code : suit la langue de l'éditeur.
- Ajouter une phrase au moteur : l'écrire en français, puis ajouter sa traduction dans `i18n/en.json` (`{}` marque une valeur variable).
  `node tools/extract-fr.mjs --missing` liste les phrases sans traduction ; `node tools/check-i18n.mjs` analyse de vrais projets et signale ce qui resterait en français en mode anglais.

## 12. Outils image

- **Image en texte (OCR)** : route `/api/ocr`, lue par Tesseract sur le serveur. L'image Docker l'installe déjà (français + anglais).
  Hors Docker : installe `tesseract-ocr` et ses langues (`apt install tesseract-ocr tesseract-ocr-fra`). Variables facultatives : `OCR_LANGS` (défaut `fra+eng`), `TESSERACT_BIN`.
  Sur Vercel, Tesseract n'existe pas : l'outil affiche un message clair ; préfère Render, Railway ou un serveur Docker.
- **Retirer le fond** : se fait entièrement dans le navigateur du visiteur (rien n'est envoyé), export PNG transparent.
  Idéal pour les logos, produits et captures sur fond uni ; sur une photo au décor chargé, ajuster la tolérance ou toucher les zones restantes.

## 13. Connexion GitHub (dépôts privés)

1. Sur GitHub : Settings → Developer settings → OAuth Apps → New OAuth App.
   - Homepage URL : l'adresse de ton site (ex. `https://clawdtrust.com`)
   - Authorization callback URL : `https://clawdtrust.com/api/auth/github/callback`
2. Copie le Client ID et génère un Client secret, puis ajoute dans les variables du serveur :
   `GITHUB_CLIENT_ID=...` et `GITHUB_CLIENT_SECRET=...` (et `PUBLIC_URL=https://clawdtrust.com`).
3. Redémarre. « Connecter GitHub » et « Mes dépôts GitHub » apparaissent dans l'app.

Réservé à ClawdTrust Pro : il faut être connecté avec un portefeuille et abonné. Si l'abonnement expire, le jeton GitHub n'est plus utilisé (il reste chiffré jusqu'à ce que l'utilisateur retire GitHub ou se réabonne).

Le jeton GitHub de chaque utilisateur est chiffré (AES-256-GCM, clé dérivée de `SESSION_SECRET`) et n'est jamais envoyé au navigateur.
Les analyses faites avec un compte GitHub relié ne passent jamais par le cache partagé. « Retirer GitHub » supprime le jeton et révoque l'autorisation chez GitHub.

## 14. Voix off des vidéos

La voix qui lit les textes des vidéos tourne sur ton serveur, avec le moteur libre Piper. Aucun texte n'est envoyé à un service extérieur.

- **Avec Docker**, rien à faire : `docker compose up -d --build` installe le moteur et quatre voix (femme et homme, en français et en anglais). La construction télécharge environ 250 Mo une seule fois.
- **Sans Docker** : `sh tools/install-voices.sh /opt/piper ./voices`, puis lance ClawdTrust avec `PIPER_BIN=/opt/piper/piper VOICES_DIR=./voices node server.js`.
- **Vérifier** : ouvre `https://ton-domaine/api/voice`. La liste des voix installées doit s'afficher.
- **Limites** : 30 phrases lues par jour en gratuit, 800 en Pro. Tu peux changer ces chiffres avec `VOICE_FREE_DAILY` et `VOICE_PRO_DAILY`. Une phrase déjà lue est gardée en mémoire et ne compte pas deux fois pour le serveur.
- **Licences** : chaque voix a sa propre licence, écrite dans le fichier `.MODEL_CARD` à côté d'elle (dossier `voices`). Lis-les avant de vendre des vidéos faites avec, et remplace une voix si sa licence ne convient pas. Pour choisir d'autres voix : `VOICES='{"fr":{"f":"nom-voix","m":"nom-voix"}}'`.

## 15. Histoires (jusqu'à 5 min)

- **Cinq looks** : cinéma, conte, manga, horreur, documentaire. Taille maximale : 30 Mo par minute.
- **Voix de personnages** : 16 voix sont fabriquées sur le serveur à partir des voix installées : narrateur, homme, femme, femme douce, adolescent, fille, garçon, grand-père, grand-mère, géant, robot, fantôme, voix divine, lutin, chien et chat. Pour faire parler un personnage, écris son nom entre crochets dans le texte : `[chat] Miaou, qui est là ?`.
- **Histoire depuis un PDF** : route `/api/story-pdf`. Le PDF est lu par Poppler, déjà présent dans l'image Docker. Hors Docker : `apt install poppler-utils`. Le texte devient le récit, les illustrations deviennent les images. Les PDF scannés doivent d'abord passer par l'outil « Image en texte ».
- **Son doux** : s'il n'y a pas de musique, ClawdTrust joue une musique douce intégrée. Elle n'a ni bruit ni percussion, ni coup aux changements d'image, et son volume reste bas. Toute musique ajoutée arrive en fondu et passe par un limiteur doux.
- **Mouvements de caméra** : dans les histoires, chaque image peut s'animer avec un mouvement de cinéma : travelling avant, vertigo, zoom de choc, orbite, caméra à l'épaule, sujet qui flotte, révélation ou recul. Le sujet est détouré dans le navigateur et le décor est reconstitué derrière lui, puis les deux couches bougent à des vitesses différentes. Il n'y a ni IA extérieure ni carte graphique.

## 16. Vidéo sur mesure

- **Décrire la vidéo** : par exemple « vidéo verticale de 15 secondes pour OMERO, rythme rapide, ambiance sombre et rouge, zooms de choc, texte « Nouveau drop » ». ClawdTrust en tire le format, la durée, le rythme, l'ambiance, les couleurs, les mouvements de caméra, les transitions, les textes et le nom. La ligne « Compris : … » affiche ce qu'il a reconnu. Tout se fait sans IA extérieure.
- **Vidéo de référence** : elle est analysée sur l'appareil. ClawdTrust relève ses coupes et la durée de chaque plan, ses transitions (coupe, fondu au noir ou au blanc), ses couleurs et sa luminosité plan par plan, le mouvement de caméra de chaque plan, ses cartons de texte et le rythme de sa musique. Il refait ensuite la même construction avec tes images et tes textes. Il ne copie ni les images ni la musique de la référence.
- **Jamais deux fois la même vidéo** : chaque création reçoit une variante au hasard (ordre des images, mouvements, animation des textes, particules). Le bouton « Nouvelle variante » en tire une autre.

## 17. Formats par plateforme

Le menu « Pour quelle plateforme ? » choisit tout seul la bonne taille d'image et coupe la vidéo à la durée maximale de la plateforme :

| Plateforme | Taille |
|---|---|
| YouTube | 1920 × 1080 |
| YouTube Shorts, TikTok, Instagram Reels, Stories, Snapchat | 1080 × 1920 |
| Instagram et Facebook (fil) | 1080 × 1350 |
| X | 1280 × 720 |
| LinkedIn | 1080 × 1080 |
| Pinterest | 1000 × 1500 |
| Statut WhatsApp | 720 × 1280 |

Le nom de la plateforme dans la description suffit aussi (« une vidéo TikTok de 20 secondes »). Ces limites ont été relevées en décembre 2026 et les plateformes les changent souvent. Elles se modifient dans `public/motion/platforms.js`.

## 18. Images d'une vidéo, refaire une vidéo, style Pitch produit

- **Extraire les images** : après « Vidéo de référence », le bouton « Extraire les images » garde l'image la plus nette de chaque plan, plus les moments forts des plans longs. Les images prises en pleine transition et les doublons sont écartés. « Tout télécharger » donne un ZIP, et « Utiliser dans ma vidéo » les ajoute aux images.
- **Refaire cette vidéo** : la vidéo est découpée en plans, puis remontée dans le format de la plateforme choisie, avec tes textes, ta musique et une nouvelle variante. Un plan avec un sujet est recadré sur ce qui est important. Un plan de texte, ou un plan qui occupe toute la largeur, est gardé entier sur un fond flouté, pour que rien ne soit coupé.
- **Pitch produit** : le style des vidéos de lancement modernes. Petits signes dans les textes :

| Signe | Effet |
|---|---|
| `*mot*` | mot mis en avant |
| `$JETON` | pastille |
| `> message` et `< réponse` | bulles de discussion |
| `- élément` | liste qui se coche (la ligne au-dessus qui finit par « : » sert de titre) |
| `[Bouton]` | clic sur un bouton |
| `= 12000 utilisateurs` | chiffre qui défile |
| `[image]` | place la prochaine image |

Trois ambiances sont possibles : clair, dégradé de marque et sombre.

## 19. Vendre ses produits (vidéo) et outils vendeur

Rien à installer : tout se passe dans le navigateur de l'utilisateur.

- **Vendre mes produits** (premier choix de l'outil Vidéo) : une photo ou une vidéo par produit, 10 s chacun, style **Galerie produits** (fond noir, mur de cartes qui tourne, zoom sur le produit) ou **Vitrine** (gris clair et noir, champ qui s'écrit, défilé, signature). Une ligne par produit : `Nom | phrase | phrase en couleur`. Avec seulement le nom, les phrases sont écrites pour l'occasion choisie (fin d'année, Saint-Valentin, fête des mères, rentrée, été). Nouveau format 4:3.
- **Outils vendeur** :
  - cacher le filigrane TikTok sous l'étiquette de la boutique : il est repéré image par image et suivi quand il change de côté ; la fin TikTok (écran noir avec le nom du compte) est coupée. Une case à cocher est obligatoire : seulement ses propres vidéos, ou avec l'accord du créateur ;
  - couvrir des zones (prix, incrustation) par une étiquette ou une pastille ;
  - logo sans fond (blanc, noir, couleur) ;
  - étiquette de la boutique posée sur une photo, à la place d'une ancienne carte.

## 20. Nouveaux contrôles de sécurité

- Tables Supabase créées sans « row level security » (fichiers `.sql` de migrations).
- Clé Supabase `service_role` écrite dans le code.
- Site qui appelle Supabase depuis la page : rappel de vérifier RLS.
- Skills, règles et serveurs MCP pour agents d'IA (`SKILL.md`, `CLAUDE.md`, `.claude/`, `.cursor/`, `mcp.json`…) : consignes cachées qui manipulent l'agent, lecture de fichiers secrets (clés SSH, cloud, portefeuilles), permissions grandes ouvertes.

## 21. Connecter Claude, ChatGPT, Cursor… (serveur MCP)

ClawdTrust répond au protocole MCP sur `https://ton-domaine/mcp`. L'IA de l'utilisateur appelle ClawdTrust ; ton serveur n'appelle aucune IA.

- **Clés** : dans l'app, Paramètres > Connecteurs > « Créer une clé » (offres payantes seulement). La clé n'est montrée qu'une fois ; seule son empreinte est gardée (`data/apikeys.json`).
- **Deux façons de se connecter** : en-tête `Authorization: Bearer ct_…` sur `/mcp` (Claude Code, Cursor, VS Code, Grok par l'API xAI), ou adresse personnelle `/mcp/k/ct_…` (Claude et ChatGPT, qui ne permettent pas d'ajouter un en-tête).
- **Outils** : `scan_code`, `scan_repo`, `scan_site`, `scan_api`, `scan_address`, `list_reports`, `get_report`, `report_feedback`, et côté création `read_image_text` (texte d'une image), `color_palette` (couleurs de pro) et `make_video_link` (lien du studio vidéo déjà rempli, la vidéo se fait sur l'appareil de la personne, sans son). Chaque analyse compte dans la limite de la semaine de l'offre. 30 appels par minute et par clé.
- **Apprentissage** : désactivé par défaut. L'utilisateur l'active dans Paramètres > Confidentialité (« Aider à améliorer ClawdTrust »). Seuls des signaux anonymes sont gardés (règle, langage, vraie ou fausse alerte, faille disparue après correction). Jamais le code ni les secrets.
- **Important** : il faut servir le site en HTTPS (Claude et ChatGPT refusent une adresse en http). Avec Docker ou Render, rien d'autre à faire : la route `/mcp` est dans `server.js`.
- **Tester** : `curl -s https://ton-domaine/mcp -H "authorization: Bearer ct_…" -H "content-type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`

## 22. Protection contre les faux comptes et le contournement des paiements

Rien de ce qui donne des droits ne s'écrit depuis le navigateur : pas de base de données ouverte au public, pas de clé de base dans la page. L'offre (Pro, Plus, Max) ne change qu'après un paiement vérifié sur la blockchain par le serveur ; les rôles d'équipe ne changent que par le propriétaire ou un administrateur, et chaque changement est scellé dans le journal d'audit.

- **Paiements** : une transaction ne sert qu'une fois, quel que soit le devis ou le moyen de paiement ; montant, destinataire, réseau et date sont vérifiés.
- **Nouveaux comptes limités par réseau** : `NEW_ACCOUNTS_PER_IP` (3 par jour par défaut).
- **Offre gratuite** : la limite suit aussi le réseau ; ouvrir plusieurs portefeuilles ne la remet pas à zéro.
- **Blocage automatique** : trop d'échecs (signatures fausses, mauvaises clés MCP, paiements refusés) depuis une même adresse = blocage d'une heure.
- **Liste d'interdiction** : `security/denylist.json` (déjà remplie avec les adresses IP et portefeuilles de l'attaque du 7 au 9 décembre). Pour bannir quelqu'un et tous les comptes du même réseau :
  `node scripts/ban.js wallet <adresse>` ou `node scripts/ban.js ip <adresse IP>` ; `node scripts/ban.js list` pour voir la liste.
- **Alertes en direct** : `data/security.jsonl`, et un message à l'adresse `ALERT_WEBHOOK` (Discord ou Slack) si tu la remplis.
- **Vraie adresse IP** : derrière Render, Railway, Vercel ou Caddy, laisse `TRUST_PROXY=1`. Si le serveur Node est exposé directement à Internet, mets `TRUST_PROXY=0` (sinon un visiteur pourrait se faire passer pour une autre adresse).
- Garde `SESSION_SECRET` (32 caractères au moins) secret, et le dossier `data/` hors du site public (c'est déjà le cas).

## 23. Fichiers piégés : ClawdTrust ne se fait pas infecter
- **Rien n'est jamais exécuté** : le code envoyé est lu comme du texte, en mémoire, puis oublié. Les archives sont lues sans être décompressées sur le disque (bombes zip et chemins « ../ » bloqués).
- **Antivirus** : chaque fichier reçu (et chaque code collé) passe d'abord par un contrôle. La signature de test EICAR est toujours reconnue. Pour un vrai antivirus, active ClamAV : réponds « oui » à la question de l'installateur, ou mets `CLAMAV_HOST=clamav` dans `.env` puis `docker compose --profile antivirus up -d`. Un fichier infecté est refusé, jamais gardé, une alerte part, et l'adresse qui insiste est bloquée.
- **Code malveillant signalé dans le rapport** : portes dérobées web, mineurs cachés, shells inversés, PowerShell caché, scripts npm piégés, code masqué, enregistreurs de frappes, et programmes `.exe`, `.dll`, `.bat`… cachés dans un projet.
- **Images vérifiées** avant lecture (vrai format, 40 millions de pixels au plus), TIFF refusé.
- **Outils bornés** : Tesseract et Poppler tournent avec mémoire, temps et taille de fichiers limités, sans shell et sans variables secrètes.
- **Conteneur verrouillé** : système en lecture seule, aucun droit superflu, mémoire et processus bornés.

## 24. Clés des IA gratuites oubliées dans le code

Beaucoup de projets collent une clé gratuite (Groq, OpenRouter, NVIDIA, Hugging Face…) dans leur code ou leur site. ClawdTrust la repère de deux façons : par la forme de la clé (12 fournisseurs), et par le nom de la variable (`GROQ_API_KEY = "…"`, y compris `NEXT_PUBLIC_…` et `VITE_…`, visibles dans le navigateur).

La liste des fournisseurs vient de **awesome-free-ai-apis** de @RitOnchain (https://github.com/RitOnchain/awesome-free-ai-apis, données sous licence CC BY 4.0). Le serveur la relit sur GitHub 5 secondes après le démarrage, puis toutes les 12 heures, et la garde dans `data/ai-providers.json`. Sans internet, il utilise la copie de départ `memory/ai-providers.json`.

Le serveur lit seulement des noms. Il ne contacte aucune de ces IA. Pour couper la mise à jour : `AI_PROVIDERS_URL=off`.

## 25. Création d'images (offres payantes)

ClawdTrust peut créer des images sur ton serveur, sans IA extérieure, avec le moteur libre **stable-diffusion.cpp** et le modèle officiel **Stable Diffusion 1.5** (licence CreativeML OpenRAIL-M : usage commercial permis, avec des interdictions d'usage à respecter).

**L'activer** : relance l'installateur et réponds **oui** à « Création d'images ». Il compile le moteur à une version fixée, télécharge le modèle (environ 4 Go) dans `models/`, l'allège (environ 1,7 Go) et redémarre ClawdTrust. Prévois **4 Go de mémoire et 5 Go de disque en plus** (Docker : `MEM_LIMIT=5g`, fait par l'installateur).

**À quoi s'attendre** : sans carte graphique, une image de 512 × 512 prend quelques minutes (Rapide = 12 étapes, Soignée = 20). Les demandes passent une par une, dans une file d'attente. La personne voit sa place dans la file, puis l'avancement en pourcentage.

**Règles** :
- réservé aux offres payantes : 10 images par jour en Pro, 30 en Plus, 100 en Max (`IMAGE_DAILY_PRO`, `IMAGE_DAILY_PLUS`, `IMAGE_DAILY_MAX`) ;
- une seule demande en attente par personne, file limitée à 6 ;
- chaque image n'est lisible que par celui qui l'a demandée, et elle est effacée au bout de 24 heures ;
- les demandes sexuelles, violentes, haineuses ou de faux documents sont refusées, et une liste de choses à éviter est toujours ajoutée. Une adresse qui insiste est bloquée une heure, et une demande qui mêle des enfants à quelque chose d'ambigu déclenche une alerte ;
- le moteur tourne sous limites (mémoire, temps de 15 minutes au plus, taille des fichiers), sans shell et sans les secrets du serveur.

**Sans l'installateur** : `bash scripts/image-engine.sh build`, puis `bash scripts/image-engine.sh model models`, puis `bash scripts/image-engine.sh convert /usr/local/bin/sd-cli models`. Avec Docker : `WITH_IMAGES=1` et `MEM_LIMIT=5g` dans `.env`, puis `docker compose up -d --build`.

## 26. Administrateur du site

L'administrateur est le portefeuille écrit dans `ADMIN_WALLETS` (fichier `.env`, question posée par l'installateur). Plusieurs portefeuilles possibles, séparés par des virgules.

- **D'où vient le rôle** : uniquement de ce réglage du serveur. Aucune case « admin » dans la base de données : un compte modifié dans `users.json` n'obtient rien. Pour être reconnu, il faut se connecter en **signant** avec ce portefeuille.
- **Ce qu'il voit** : Paramètres > Administration (invisible pour les autres, et `/api/admin` répond « Introuvable » à tout le monde sauf lui). Comptes, abonnements actifs, paiements sur 30 jours, état des services, alertes de sécurité.
- **Ce qu'il peut faire** : offrir un abonnement (1 à 366 jours, par exemple 90 jours Max pour les participants du hackathon OMDOT.FUN), retirer un abonnement, bannir ou débannir un portefeuille ou une adresse IP.
- **Garde-fous** : chaque action demande une connexion de moins de 12 heures et un deuxième appui pour confirmer. Elle est inscrite dans `data/security.jsonl` et envoyée sur `ALERT_WEBHOOK`. L'administrateur ne peut pas se bannir, et le bannissement d'un réseau ne le gèle jamais.
- **Son offre** : Max, sans date de fin.

Sans écran : `node scripts/ban.js wallet|ip|unban-wallet|unban-ip|list`.
