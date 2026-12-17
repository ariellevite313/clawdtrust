# ClawdTrust

Scanner de sécurité pour le code, les API et les sites web des entreprises.
Chaque problème trouvé est expliqué simplement, avec la solution à proposer au créateur du projet.

## Confidentialité et apprentissage continu
ClawdTrust accepte les fichiers jusqu'à **100 Mo** (`MAX_UPLOAD_MB`). Le fichier analysé **n'est jamais conservé** : il est oublié après l'analyse. Ce que ClawdTrust garde, ce sont de **courtes lignes déjà masquées** (secrets remplacés par •) issues des failles les plus sûres (flux source → sink prouvé), avec leur catégorie. Ces enseignements nourrissent son modèle (`node train.js --memoire`) : **plus il est utilisé, plus il devient juste**. Jamais de secret, jamais le contenu complet d'un fichier.

## Trois façons de l'utiliser

**1. Le site web** : on envoie un projet (.zip, .apk, lien GitHub), une API ou un site, et on lit le rapport. Mise en ligne : voir **DEPLOIEMENT.md** ou `sh scripts/installer-serveur.sh`.

**2. La ligne de commande**, sans serveur :
```
node cli.js mon-projet                      # rapport lisible
node cli.js mon-projet --format sarif --sortie resultats.sarif
node cli.js mon-projet --echec-si crit      # code de sortie 1 s'il y a une faille critique
node cli.js mon-projet --modifies-depuis origin/main   # seulement les fichiers modifiés
```
Formats : `texte`, `json`, `sarif` (standard des outils de sécurité, lu par GitHub et GitLab), `markdown`.

**3. L'action GitHub** : ClawdTrust analyse chaque pull request, commente un résumé, envoie les alertes dans l'onglet **Security** du dépôt, et bloque la fusion en cas de faille grave. Il suffit de copier `exemples/workflow-clawdtrust.yml` dans `.github/workflows/` du projet à protéger. Sur une pull request, seuls les fichiers modifiés sont signalés. ClawdTrust s'analyse lui-même de cette façon (`.github/workflows/clawdtrust.yml`).

## Ce que ClawdTrust analyse

| Onglet | Ce qui est vérifié |
|---|---|
| **Code** | Archive .zip / .tar.gz envoyée, lien d'un dépôt GitHub public, ou code collé. **Secrets** : clés privées, clés d'API (cloud, paiement, IA, email), mots de passe de base de données, clés de signature JWT, fichiers .env publiés, et secrets supprimés mais encore présents dans l'**historique Git**. **Failles classiques** : injection SQL et de commande, HTTPS désactivé, désérialisation dangereuse, XSS, CORS ouvert, mode debug, hasard faible, chiffrement obsolète. **Chaîne d'approvisionnement** : **dépendances vulnérables** (base OSV.dev : npm, PyPI, crates.io, Go, Packagist, RubyGems), scripts d'installation npm, fichiers compilés, Docker (secrets, images sans version, `curl \| sh`), **GitHub Actions** dangereuses. |
| **API** | CORS (y compris la recopie d'origine avec cookies), erreurs qui révèlent des détails internes, limite de débit, HSTS, version du serveur, méthode TRACE. **Documentation OpenAPI/Swagger**, trouvée automatiquement ou collée : routes sans authentification, clés dans l'URL, Basic, OAuth « implicit », serveurs en http, routes d'administration exposées, routes à identifiant (OWASP API1). GraphQL : introspection ouverte. Pour le propriétaire : test des routes protégées sans jeton, en lecture seule. |
| **Site web** | HTTPS, certificat, TLS 1.3, en-têtes de sécurité, cookies, CORS, **protection des emails du domaine (SPF, DMARC, CAA)**, **bibliothèques JavaScript obsolètes** (jQuery, Bootstrap, AngularJS, Lodash, Moment, Vue 2), **code source exposé** (.map), contenu mixte, scripts tiers sans intégrité, secrets dans les scripts, security.txt, échange de clés post-quantique. Pour le propriétaire : .git, .env, sauvegardes, phpinfo, server-status, .DS_Store, .svn. |
| **Crypto** (en pause) | Adresses Solana, Bitcoin, Ethereum et jetons Solana. |

Le code des dépôts est **lu, jamais exécuté**. Les sites et API sont analysés de façon **passive** : aucune attaque n'est tentée et aucune donnée n'est modifiée. Les vérifications plus poussées (fichiers sensibles, routes sans jeton) ne se lancent que si l'utilisateur coche « m'appartient ».

**Côté légal** : n'analyse que ce que tu as le droit d'analyser. Pour une offre commerciale, ajoute des conditions d'utilisation qui l'imposent, et pense à demander une preuve de propriété (fichier ou enregistrement DNS à poser) avant les tests réservés au propriétaire.

## Intelligence, agents et mémoire (100 % local, aucune API externe)

ClawdTrust n'appelle aucun service d'IA externe. Son intelligence vient de ce qu'il a appris, et elle est stockée dans le dossier `memory/`.

### Envoyer un projet complet
Dans l'onglet Code, on peut **déposer un .zip, un .tar.gz, une application .apk ou un fichier de code**. L'archive est lue en mémoire : rien n'est écrit sur le disque, rien n'est exécuté. Protections : bombes zip, chemins piégés (`../`), fichiers chiffrés et binaires écartés. Les dossiers lourds (node_modules, Library et Temp d'Unity, Intermediate et Binaries d'Unreal, .godot…) sont ignorés, et les fichiers liés à la sécurité sont lus en premier. Taille maximale : 4,4 Mo sur Vercel (limite de la plateforme), 50 Mo ou plus sur Render ou un serveur perso (`MAX_UPLOAD_MB`).

### Analyse en profondeur : le suivi des données, d'un fichier à l'autre
Une règle simple voit « une requête SQL ». ClawdTrust **suit la donnée envoyée par l'utilisateur** (req.query, request.args, $_GET, @RequestParam, arguments d'un RemoteEvent Roblox…) à travers les variables, jusqu'à une fonction dangereuse : SQL, commande système, exécution de code, chemin de fichier, SSRF, redirection, XSS, désérialisation. Il s'arrête si la donnée est nettoyée en route (parseInt, échappement, basename…). Le rapport montre **le chemin complet**, ligne par ligne. Langages : JavaScript/TypeScript, Python, PHP, Java, C#, Go, Lua.

Le suivi **traverse les fonctions et les fichiers**. ClawdTrust cartographie d'abord toutes les fonctions du projet (`lib/parse.js` : nom, paramètres, début, fin, imports). Il calcule ensuite, pour chacune, quels paramètres finissent dans une fonction dangereuse. Il suit aussi les chaînes d'appels (A appelle B qui appelle C, jusqu'à 3 niveaux) et les fonctions qui *renvoient* une donnée utilisateur. Exemple de rapport :

```
routes.js:3   const f = getFiltre(req);          ← la donnée entre
routes.js:4   res.json(passeur(f));
→ helpers.js:4  passeur(f)  →  return lireRapport(f);
→ db.js:2       lireRapport(filtre)  →  pool.query(sql)   ← elle arrive dans la base
```

### Les agents d'analyse
| Agent | Ce qu'il cherche |
|---|---|
| **Agent Injections** | les flux dangereux décrits ci-dessus |
| **Agent Accès** | routes sensibles sans authentification, objets lus par identifiant sans vérifier le propriétaire (IDOR, faille n° 1 des API) |
| **Agent Logique** | prix, montant, rôle ou droits fournis par le client, quantités sans contrôle de signe |
| **Agent Jeu** | triche : valeurs du joueur appliquées par le serveur (position, vie, pièces) dans Unity Mirror/Netcode, Unreal, Godot ; RemoteEvent Roblox qui créditent un montant choisi par le joueur ; achats intégrés sans vérification du reçu ; monnaie stockée sur l'appareil |
| **Agent Mémoire** | le modèle appris repère les lignes qui ressemblent à des failles connues, même sans règle précise (signalées comme « pistes à vérifier ») |

| **Agent Contrats** | réentrance en Solidity (argent envoyé avant la mise à jour du solde, sans nonReentrant) |
| **Agent Qualité** | lignes inutiles, code mort, restes de debug, doublons (voir plus bas) |

S'y ajoutent les règles propres aux jeux et au code natif : Firebase ouvert, clés secrètes PlayFab ou Steam, RPC sans contrôle de propriété, Json.NET avec types dynamiques, désérialisation Godot, loadstring Lua, strcpy, sprintf et printf dangereux en C/C++, RPC Unreal sans validation.

### Infrastructure, mobile, contrats, licences
- **Terraform** : buckets publics, bases accessibles depuis Internet, ports ouverts à 0.0.0.0/0, stockage non chiffré, secrets en clair.
- **Kubernetes / Docker Compose** : conteneurs privilégiés ou en root, bases de données exposées, secrets en clair, `kind: Secret` versionné, images sans version.
- **Android (projet source)** : mode debug, trafic http autorisé, certificats utilisateur acceptés, sauvegarde autorisée, composants exportés, WebView avec pont JavaScript, journaux sensibles.
- **Applications Android compilées (.apk)** : ClawdTrust décode le manifeste binaire, extrait les chaînes du code compilé (DEX, Unity IL2CPP, Flutter) pour y chercher des clés et des adresses http, analyse le JavaScript embarqué (React Native, Cordova, Capacitor), et repère une application **signée avec la clé de debug**. Les permissions sensibles et une version minimale d'Android trop ancienne sont aussi signalées. *Le décodeur a été testé sur des APK fabriqués pour les tests. Il faudra le valider sur de vraies applications.*
- **Solidity / Anchor** : réentrance, hasard prévisible, retours d'appel non vérifiés, compilateur non figé, appels inter-programmes à vérifier.
- **Licences** : code sous GPL / AGPL / SSPL embarqué dans le projet (risque pour un produit commercial fermé).

### Exceptions en ligne
Un commentaire `clawdtrust-ignore` sur une ligne, ou `clawdtrust-ignore-next-line` sur la ligne précédente, fait ignorer cette ligne par les règles. Ces exceptions sont **toujours comptées et listées** dans le rapport : un auteur ne peut pas cacher une faille en silence.

### Tout reste sur ton serveur
ClawdTrust n'utilise **aucune IA externe** et n'en a pas besoin : règles, suivi de la donnée, modèle appris (`memory/model.json`) et discussion à propos du rapport tournent sur ton serveur ou dans le navigateur. Il apprend de l'usage : les failles les plus sûres et les clics « Utile » / « Faux positif » deviennent des exemples (`memory/ia-apprise.jsonl`, plus Redis si configuré), que `node train.js --memoire` fait entrer dans son modèle.

Installation sur serveur : voir **DEPLOIEMENT.md** (Docker Compose prêt à l'emploi, HTTPS avec Caddy).

### Agent Qualité : les lignes inutiles
En plus de la sécurité, ClawdTrust repère ce qui alourdit le code, **sans toucher au score de sécurité** (section « Qualité du code » à part) :
- imports jamais utilisés, fonctions jamais appelées dans tout le projet (en tenant compte des fonctions appelées par les moteurs de jeu : Update, _ready, BeginPlay…) ;
- restes de debug : console.log, print, Debug.Log (coûteux dans un Update de jeu), debugger, var_dump ;
- code inatteignable après return/throw, conditions toujours vraies ou fausses, **erreurs avalées en silence** (catch vide, except: pass) ;
- blocs de code mis en commentaire (les en-têtes de licence et la documentation ne sont pas confondus avec du code) ;
- code dupliqué entre fichiers, fichiers trop longs, imbrication trop profonde, TODO/FIXME accumulés.

Pour les suppressions sans risque (imports inutilisés, debug, code commenté), ClawdTrust prépare un **correctif de nettoyage** au format `.diff` : « Copier le correctif », puis `git apply nettoyage.diff`, puis relire avant de valider.

### La mémoire de ClawdTrust (`memory/`)
- `model.json` : le **modèle appris**, un classifieur bayésien naïf. Il connaît plus de 160 000 lignes de code sain (Python et JavaScript) et les lignes vulnérables du corpus, classées par catégorie. Il donne un indice de « ressemblance avec les failles apprises » pour chaque alerte.
- `sain.json` : la mémoire du code sain. Elle s'accumule d'un entraînement à l'autre.
- `learned-rules.json` : les règles proposées par l'Agent Coach. Elles ne s'appliquent qu'une fois **approuvées**.
- `insights.json` : les indices que le modèle juge les plus révélateurs pour chaque type de faille. C'est ce qu'il a appris, en clair.

### Failles célèbres (base locale, sans internet)
`lib/knowncves.js` contient les failles les plus exploitées, avec des versions vérifiées sur NVD et les avis des éditeurs : **Log4Shell** (log4j-core < 2.17.1), **Spring4Shell** (spring-webmvc < 5.2.20 et 5.3.0 à 5.3.17), **Equifax / Struts** (CVE-2017-5638), **node-serialize** (CVE-2017-5941, aucune version corrigée), **lodash** < 4.17.21, **minimist** < 1.2.6, **jsonwebtoken** < 9.0.0, **axios** 0.8.1 à 1.5.1, **express** < 4.20.0, **path-to-regexp** 0.1.x < 0.1.12, **ws** 8.x < 8.17.1, **PyYAML** < 5.4, **requests** < 2.31.0. Elle fonctionne même si OSV.dev est injoignable. Les projets **Maven (pom.xml)** et **Gradle** sont lus.

Les **motifs de code** de ces failles sont aussi détectés : journalisation Log4j d'une saisie (Log4Shell, y compris dans le chat d'un serveur Minecraft), fusion d'objets et pollution de prototype, injection NoSQL MongoDB (contournement de connexion), **SSTI** (type Uber 2016), **affectation de masse** (type GitHub/Rails 2012), **Zip Slip** (2018), extraction **tarfile** (CVE-2007-4559), **XXE**, ReDoS, comparaison de secret non constante, identifiants codés en dur (porte dérobée). Côté jeux : dégâts ou soins envoyés par le joueur (Roblox, Photon [PunRPC], Godot @rpc any_peer), score de classement fourni par le client. Côté contrats : réentrance (The DAO, 2016) et fonction de propriétaire non protégée (Parity, 2017).

### Le corpus d'entraînement
- `training/corpus/` : des exemples écrits à la main (web, API, jeux, natif, config, qualité).
- `training/corpus/java-servlets/` : 23 servlets Java dans les 11 catégories du Benchmark, avec leurs pièges (écrits pour ClawdTrust).
- `training/corpus/cve/` : **39 exemples tirés de failles réelles et célèbres**, chacun accompagné de sa **version corrigée**. Ce ne sont pas des exploits : c'est le code vulnérable et son correctif, pour apprendre à reconnaître la faille.
- `training/corpus/genere/` : **102 exemples générés** par `node training/generate.js`, dans 4 langages et avec 3 niveaux de détour (directement, via une variable, via deux variables). Chaque faille a son jumeau sain (requête paramétrée, valeur nettoyée…), et le dossier contient aussi des projets à **plusieurs fichiers**. `--graine N` produit une autre série. Un dossier `nom.projet/` contenant un `ATTENDU.txt` forme un exemple à plusieurs fichiers.

### L'entraînement : `node train.js`
Trois agents d'entraînement travaillent sur le corpus de `training/corpus/` (web, API, Unity, Roblox, Godot, Unreal, C++, Firebase, GitHub Actions, avec des exemples vulnérables et des exemples sains) :
- **Agent Attaquant** : il fabrique des variantes de chaque faille (variables renommées, autres guillemets, autres sources, espaces, gabarits) pour vérifier que la détection ne dépend pas d'une manière d'écrire.
- **Agent Juge** : il mesure le **rappel** (failles trouvées), la **robustesse** (variantes trouvées) et les **fausses alertes** sur le code sain.
- **Agent Coach** : il réentraîne `model.json`. Pour chaque faille manquée, il **propose une nouvelle règle**, qu'il vérifie automatiquement : elle doit attraper la faille, ne rien déclencher sur le code sain et résister aux blocages (ReDoS).

```
node train.js                     # entraîner + tableau de bord
node train.js --sain ../un-projet # apprendre ce qu'est du code normal à partir d'un dossier sain
node train.js --memoire           # ajouter les exemples laissés par les utilisateurs (avec Upstash Redis)
node train.js --approuver R1234   # activer une règle proposée
node train.js --ci                # échoue si la détection régresse (lancé automatiquement par GitHub Actions)
```

**Pour l'enseigner** : ajoute un fichier dans `training/corpus/`. En haut, indique `CHEMIN:` (le chemin simulé) et une ligne `ATTENDU:` par alerte attendue (ou `ATTENDU: rien` pour du code sain). Marque chaque ligne vulnérable d'un commentaire `VULN:catégorie` en fin de ligne. Puis lance `node train.js`.

**La boucle d'apprentissage** : les utilisateurs cliquent sur « Utile » ou « Faux positif ». ClawdTrust ajuste la fiabilité de chaque règle en direct, et garde la ligne concernée (secrets masqués) comme exemple. Avec `node train.js --memoire`, ces exemples entrent dans le modèle. Tu publies le nouveau `memory/` sur GitHub, Vercel redéploie, et ClawdTrust est plus fin.

### Le score officiel : OWASP Benchmark
L'**OWASP Benchmark** est la référence pour mesurer un outil d'analyse : environ 2 700 servlets Java, chacune contenant soit une vraie faille, soit un piège (fausse faille), dans 11 catégories (SQL, commandes, chemins, XSS, LDAP, XPath, cryptographie, hachage, hasard, cookies, session). Son score se calcule par catégorie : **taux de vrais positifs − taux de faux positifs** (0 % = hasard, 100 % = parfait).
```
git clone https://github.com/OWASP-Benchmark/BenchmarkJava ../BenchmarkJava
node tools/owasp-benchmark.js ../BenchmarkJava            # tableau des scores
node tools/owasp-benchmark.js ../BenchmarkJava --erreurs  # + les cas ratés, pour progresser
```
ClawdTrust a été préparé pour ces cas : sources des servlets (getHeader, getParameterMap, cookies…), dictionnaires (seule la bonne clé transmet la donnée), conditions constantes et fonctions d'aide qui renvoient une constante (les pièges du Benchmark), LDAP, XPath, session, cryptographie et hachage faibles, hasard prévisible, cookies non sécurisés. **Le score réel n'a pas encore été mesuré** : l'environnement où ClawdTrust a été construit n'avait pas accès à internet. Lance la commande et le résultat sera enregistré dans `memory/benchmark-owasp.json`. Le code du Benchmark (licence GPL) est lu, jamais copié dans ClawdTrust.

**Ce que ça vaut aujourd'hui, honnêtement**
- Sur le corpus (185 projets, dont 73 sains) : 100 % de détection, 100 % de robustesse sur 171 variantes, 0 fausse alerte. Attention, ce chiffre est flatteur : le moteur et le corpus ont été écrits ensemble. Il prouve que rien ne régresse, pas que tout est détecté dans la vraie vie.
- La vraie mesure est le **banc d'essai sur du code réel** : sur **400 paquets npm réels (8 854 fichiers)**, ClawdTrust ne lève **aucune alerte critique ou élevée**, en 36 secondes. Lance-le sur tes propres projets avec `node tools/bench.js <dossier>`.
- ClawdTrust s'analyse lui-même : voir son `.clawdtrustignore` (ses fichiers de règles contiennent forcément les motifs qu'il cherche).
- Pour progresser : ajouter de **vraies failles publiées** (CVE, rapports de bug bounty, exploits de jeux connus) au corpus. Un outil automatique ne remplace pas un audit humain pour un projet qui gère beaucoup d'argent.

### Retours des utilisateurs
- Sous chaque alerte : **Utile** / **Faux positif**. Une règle jugée fausse dans au moins 70 % des cas, sur au moins 10 avis, perd un cran de gravité.
- Un faux positif marqué par quelqu'un n'est masqué **que dans son navigateur**. Sinon, l'auteur d'un projet piégé pourrait cacher ses propres alertes.
- Un même votant ne compte qu'une fois par règle et par jour. Pour une mémoire durable : `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` (Upstash, offre gratuite).
- `.clawdtrustignore` (même syntaxe que `.gitignore`) : chemins exclus par le projet. Les exclusions restent visibles dans le rapport.

## Mettre en ligne (gratuit, sans ligne de commande)

1. **GitHub** : dans ton organisation `ClawdTrust`, crée un dépôt `clawdtrust`. Choisis « uploading an existing file » et glisse tout le contenu de ce dossier (les dossiers `api`, `lib`, `public` et `.github`, ainsi que les fichiers à la racine). Les fichiers qui commencent par un point (`.github`, `.gitignore`) sont parfois masqués sur téléphone : vérifie qu'ils sont bien envoyés. Valide avec « Commit changes ».
2. **Vercel** : va sur vercel.com, connecte-toi avec GitHub, clique sur « Add New… » puis « Project », choisis `clawdtrust` et clique sur « Deploy ». Aucun réglage n'est nécessaire.
3. Dans Vercel, ouvre **Settings → General → Node.js Version** et choisis **24.x** : c'est ce qui permet le test post-quantique des sites.
4. Optionnel, dans **Settings → Environment Variables** :
   - `GITHUB_TOKEN` : un jeton GitHub en lecture seule (Settings → Developer settings → Fine-grained tokens, aucune permission). Il fait passer la limite de 60 à 5000 requêtes par heure et **active la relecture de l'historique Git**. Fortement conseillé.
   - `SOLANA_RPC` : un ou plusieurs points d'accès Solana séparés par des virgules (Helius et QuickNode ont une offre gratuite). Le RPC public sert toujours de secours.

Chaque modification envoyée sur GitHub redéploie le site automatiquement.

## Lancer sur ton ordinateur

Il faut Node.js 20 ou plus récent. Aucune dépendance à installer.

```
node server.js     # puis ouvrir http://localhost:3000
node test.js       # tests hors ligne
curl localhost:3000/api/health
```

## Robustesse et sécurité du scanner lui-même

- **Anti-SSRF au moment de la connexion** : chaque adresse IP est vérifiée au moment où le serveur se connecte, à chaque redirection. Le serveur refuse les réseaux internes, les ports inhabituels et les identifiants dans l'URL, et le « DNS rebinding » est bloqué aussi.
- **Résistance aux pannes** : nouvelles tentatives automatiques (erreurs 429 et 5xx), bascule entre plusieurs RPC Solana (`SOLANA_RPC=url1,url2`), délais maximaux partout.
- **Résultats partiels plutôt qu'erreurs** : un gros dépôt ou un site lent s'arrête avant la limite de temps et indique ce qui n'a pas été lu.
- **Cache de 5 minutes** : une même analyse demandée plusieurs fois ne surcharge ni GitHub ni Solana.
- **Erreurs propres** : messages clairs pour l'utilisateur. Les erreurs internes sont masquées et remplacées par un code (`x-request-id`) que tu retrouves dans les journaux Vercel.
- **Validation stricte** des entrées, limites de taille, 20 analyses par minute et par IP.
- **Moins de fausses alertes** : les secrets d'exemple (`your_api_key`, `changeme`, `process.env…`) et les valeurs trop simples sont ignorés grâce au calcul d'entropie. Dans les dossiers de test et de doc, la gravité baisse d'un cran. Pour les jetons, les pools de liquidité et les adresses de destruction sont exclus du calcul de concentration.
- **Règles protégées contre les blocages** (ReDoS) : les lignes géantes ou piégées sont bornées.
- **Tests automatiques** : `node test.js` (43 tests hors ligne, plus `node train.js --ci`). Ils sont relancés à chaque envoi sur GitHub, sous Node 20, 22 et 24 (onglet **Actions**).
- **Santé du service** : `GET /api/health`.
- En-têtes de sécurité stricts (voir `vercel.json`) : ClawdTrust obtient une bonne note à son propre test.
- ClawdTrust ne demande jamais de phrase secrète ni de connexion de portefeuille.

Pense à activer le signalement privé des failles sur GitHub : **Settings → Security → Private vulnerability reporting** (voir `SECURITY.md`).

## Prochaines étapes

- Preuve de propriété (fichier ou DNS) avant les tests réservés au propriétaire.
- Analyse plus profonde du code avec Semgrep (flux de données, et pas seulement des motifs ligne par ligne).
- Enrichir le corpus d'entraînement (objectif : 200 projets), en particulier pour les jeux et les API.
- Analyse syntaxique complète avec tree-sitter (nécessite `npm install`, impossible dans l'environnement où ClawdTrust a été construit).
- Corpus de vraies failles publiées (CVE, bug bounty).
- Rapport PDF partageable.
- Comptes, historique des analyses et surveillance continue (alerte si un nouveau problème apparaît).
- Dépôts privés (application GitHub avec accès en lecture).

## Limites

Une analyse sans alerte ne garantit pas qu'un projet est sûr. Les règles cherchent des motifs connus : elles peuvent rater une faille, ou signaler un faux positif. Pour un projet qui gère des fonds importants, un audit humain reste indispensable.
