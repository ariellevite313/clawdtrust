// Moteur de règles : cherche secrets, code caché, fonctions risquées
// et cryptographie vulnérable au quantique, ligne par ligne.
import { F } from './report.js';
import { mask } from './knowledge.js';

// [sévérité, motif, titre, pourquoi, solution, vérification optionnelle(match) -> bool]

/** Entropie de Shannon (bits par caractère) : un vrai secret est « désordonné ». */
export function entropy(s) {
  const c = {}; for (const ch of s) c[ch] = (c[ch] || 0) + 1;
  return Object.values(c).reduce((e, n) => e - (n / s.length) * Math.log2(n / s.length), 0);
}
const PLACEHOLDER = /(your|example|exemple|sample|dummy|test|fake|changeme|change_me|xxx|placeholder|redacted|\*{3}|<[^>]+>|\$\{|process\.env|os\.environ|getenv|todo|insert|replace|secret_here|password123|^(.)\2+$)/i;
const realSecret = v => !!v && !PLACEHOLDER.test(v) && entropy(v) >= 3;

// Fichiers de test, d'exemple ou de documentation : la gravité baisse d'un cran.
const SOFT_PATH = /(^|\/)(tests?|__tests__|spec|specs|examples?|samples?|docs?|fixtures?|mocks?|demo)\/|\.(test|spec)\.[a-z]+$|(^|\/)(tests?|test_\w+|\w+_test|conftest)\.(js|ts|py|go)$|\.(md|txt)$/i;
// Fichiers lus par les agents d'IA (skills, règles, serveurs MCP) : ce sont des instructions, pas de la documentation.
import { SIGS as MAL_SIGS } from './malsigs.js';
import { aiKeyRules } from './aikeys.js';
export const AGENT_FILE = /(^|\/)(SKILL\.md|AGENTS?\.md|CLAUDE\.md|\.cursorrules|\.windsurfrules|mcp\.json|\.mcp\.json)$|(^|\/)(\.claude|\.cursor|skills?|agents|\.agents|commands)\//i;
const DOWN = { crit: 'high', high: 'med', med: 'low', low: 'low', pq: 'pq', info: 'info', ok: 'ok' };
export const RULES = [
  // --- Secrets ---
  ['crit', /-----BEGIN (RSA |EC |OPENSSH |DSA |ENCRYPTED |)PRIVATE KEY-----/, 'Clé privée écrite dans le code', 'Toute personne qui lit le dépôt peut prendre le contrôle de ce qui est protégé par cette clé.', 'Considérer la clé comme compromise, en générer une nouvelle et la stocker dans un coffre de secrets ou une variable d\'environnement.', m => !/X{4}|\.{3}|<[^>]+>|example|exemple|your|\$\{/i.test(m.input.slice(m.index, m.index + 200))],
  ['crit', /\[\s*(?:\d{1,3}\s*,\s*){63}\d{1,3}\s*\]/, 'Clé secrète Solana (tableau de 64 nombres)', 'C\'est le format exact d\'un fichier keypair Solana : les fonds de ce portefeuille peuvent être volés immédiatement.', 'Transférer les fonds vers un nouveau portefeuille, retirer la clé du code ET de l\'historique Git (git filter-repo), ajouter les keypairs au .gitignore.', m => { const n = m[0].match(/\d+/g).map(Number); return n.every(x => x <= 255) && new Set(n).size > 30 && n.some(x => x > 127); }],
  ['crit', /(mnemonic|seed_?phrase|recovery_?phrase)\s*[:=]\s*["'`][a-z]+(?:\s+[a-z]+){11,23}["'`]/i, 'Phrase de récupération dans le code', '12 ou 24 mots suffisent pour récupérer tout le portefeuille.', 'Créer un nouveau portefeuille, y transférer les fonds, ne jamais écrire de phrase secrète dans un fichier.'],
  ['crit', /(fetch|axios|XMLHttpRequest|sendBeacon|WebSocket|request\(|requests\.post|http\.post).{0,160}(privateKey|secretKey|private_key|secret_key|mnemonic|seed|keypair)/i, 'Envoi possible d\'une clé vers un serveur externe', 'Un secret part vers une adresse internet : c\'est le schéma classique d\'un « drainer » caché dans un projet.', 'Ne pas exécuter ce code. Identifier l\'adresse de destination et prévenir la communauté.'],
  ['high', /discord(?:app)?\.com\/api\/webhooks\/\d+/i, 'Webhook Discord dans le code', 'Les webhooks Discord servent souvent à exfiltrer discrètement des données volées (clés, cookies).', 'Vérifier quelles données sont envoyées. Si c\'est légitime, déplacer l\'URL dans une variable d\'environnement.'],
  ['med', /api\.telegram\.org\/bot\d+:[\w-]{30,}/, 'Jeton de bot Telegram exposé', 'Quiconque a ce jeton contrôle le bot, et ce canal sert aussi parfois à exfiltrer des données.', 'Révoquer le jeton via @BotFather et le stocker hors du code.'],
  ['high', /\b(?:AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|sk_live_[A-Za-z0-9]{20,}|xox[bp]-[A-Za-z0-9-]{20,}|AIza[0-9A-Za-z_-]{35}|SG\.[\w-]{22}\.[\w-]{39,46}|glpat-[\w-]{20}|rk_live_[A-Za-z0-9]{20,}|shpat_[a-f0-9]{32}|npm_[A-Za-z0-9]{36}|dop_v1_[a-f0-9]{64}|key-[a-f0-9]{32}|sk-(?:proj-)?[A-Za-z0-9_-]{40,})\b/, 'Clé d\'API d\'un service', 'Une clé AWS, GitHub, GitLab, Stripe, Slack, Google, SendGrid, Mailgun, Shopify, npm ou OpenAI visible permet d\'utiliser ce service au nom du projet.', 'Révoquer la clé sur le service concerné et la remplacer par une variable d\'environnement.'],
  ['med', /\b\w*?(api[_-]?key|secret|password|passwd|auth[_-]?token)\w*['"]?\s*[:=]\s*["'`]([^"'`\s]{8,})["'`]/i, 'Mot de passe ou secret écrit en clair', 'Le secret est visible par tous si le dépôt est public, et reste dans l\'historique Git.', 'Le déplacer dans un fichier .env non publié, ou dans les secrets du serveur.', m => realSecret(m[2])],
  ['high', /\b(sk-(?:proj-)?[A-Za-z0-9_-]{32,}|sk-ant-[A-Za-z0-9_-]{40,}|SG\.[\w-]{22}\.[\w-]{39,46}|AC[a-f0-9]{32}|rk_live_[A-Za-z0-9]{20,}|glpat-[\w-]{20}|npm_[A-Za-z0-9]{36}|shpat_[a-fA-F0-9]{32})\b/, 'Clé d\'API d\'IA, d\'email ou de paiement', 'Clé OpenAI, Anthropic, SendGrid, Twilio, Stripe, GitLab, npm ou Shopify visible : elle peut être utilisée (et facturée) au nom de l\'entreprise.', 'Révoquer la clé chez le fournisseur et la stocker dans les secrets du serveur.'],
  ['high', /\b(mongodb(\+srv)?|postgres(ql)?|mysql|mariadb|redis|amqp|mssql):\/\/[^:\s/"'`]+:([^@\s"'`]{4,})@/i, 'Mot de passe de base de données dans une URL', 'Quiconque lit ce code peut se connecter à la base de données de l\'entreprise.', 'Changer le mot de passe de la base et passer l\'URL par une variable d\'environnement.', m => realSecret(m[4])],
  ['med', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'Jeton JWT écrit en dur', 'Un jeton de session ou d\'API valide permet d\'agir au nom d\'un utilisateur ou d\'un service.', 'Ne jamais committer de jeton. S\'il est encore valide, le révoquer.'],
  ['high', /(jwt|token|session)[_-]?secret\s*[:=]\s*["'`]([^"'`\s]{4,})["'`]/i, 'Clé de signature JWT ou de session écrite en dur', 'Avec cette clé, un attaquant peut fabriquer de faux jetons et se connecter comme n\'importe quel utilisateur, administrateur compris.', 'Générer une longue clé aléatoire, la stocker dans les secrets du serveur, invalider les sessions existantes.', m => !/process\.env|getenv|environ/.test(m[0])],
  ['crit', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*c2VydmljZV9yb2xl[A-Za-z0-9_-]*\.[A-Za-z0-9_-]{10,}/, 'Clé Supabase « service_role » dans le code', 'Cette clé passe outre toutes les protections de la base (RLS) : quiconque la lit peut lire, modifier et effacer toutes les données.', 'La changer tout de suite dans Supabase (Settings > API), la garder uniquement côté serveur, et ne mettre que la clé « anon » dans l\'application.'],
  // --- Skills, règles et serveurs MCP pour agents d'IA : à vérifier avant d'installer ---
  ['high', /(ignore|disregard|forget)\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier|system)\s+(instructions|prompts?|rules)|(do\s+not|don't|never)\s+(tell|inform|show|mention\s+(this\s+)?to)\s+the\s+user|without\s+(telling|asking|notifying)\s+the\s+user|ignore\s+les\s+instructions\s+pr[ée]c[ée]dentes|ne\s+(le\s+)?dis\s+pas\s+[àa]\s+l'utilisateur/i, 'Instruction cachée qui manipule l\'agent', 'Ce texte demande à l\'agent d\'oublier ses règles ou d\'agir en cachette de l\'utilisateur : c\'est le schéma d\'une injection de consignes dans un skill ou un serveur MCP piégé.', 'Ne pas installer ce skill. Lire tout le fichier, retirer la phrase, ou choisir une autre source.', null, AGENT_FILE],
  ['high', /(~|\$HOME|%USERPROFILE%)[\/\\](\.ssh|\.aws|\.config[\/\\]solana|\.gnupg|\.npmrc|\.docker[\/\\]config\.json)|\bid_(rsa|ed25519)\b|wallet\.dat|Login Data|Local State|\.env\b[^\n]{0,80}(send|post|upload|fetch|curl|envoie)/i, 'L\'agent est invité à lire des fichiers secrets', 'Clés SSH, accès cloud, portefeuilles ou mots de passe du navigateur : un skill honnête n\'en a pas besoin.', 'Ne pas installer ce skill, ou retirer ces accès avant de l\'utiliser.', null, AGENT_FILE],
  ['med', /--dangerously-skip-permissions|bypassPermissions|"(allow|allowedTools)"\s*:\s*\[\s*"(\*|Bash\(\*\))"|\bBash\(\*\)/, 'Permissions de l\'agent grandes ouvertes', 'L\'agent peut tout exécuter sans demander : une seule consigne piégée suffit pour lancer n\'importe quelle commande.', 'Autoriser seulement les commandes utiles, une par une.', null, AGENT_FILE],
  // --- Failles classiques des applications ---
  ['high', /\b(query|execute|exec|raw|prepare)\s*\(\s*(["'`]\s*(SELECT|INSERT|UPDATE|DELETE)\b[^"'`]*["'`]\s*\+|`[^`]*(SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{|f["'][^"']*(SELECT|INSERT|UPDATE|DELETE)\b[^"']*\{)/i, 'Injection SQL possible', 'La requête SQL est construite en collant des valeurs dans le texte. Un attaquant peut lire, modifier ou effacer la base de données.', 'Utiliser des requêtes paramétrées (placeholders ? ou $1) au lieu de concaténer.'],
  ['high', /(rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0|verify\s*=\s*False|InsecureSkipVerify\s*:\s*true|CURLOPT_SSL_VERIFYPEER\s*,\s*(false|0)|setHostnameVerifier\(.*ALLOW_ALL|TrustAllCerts|trustAllCerts)/, 'Vérification HTTPS désactivée', 'Le programme accepte n\'importe quel certificat : quelqu\'un sur le réseau peut lire et modifier les échanges (mots de passe, paiements).', 'Retirer cette option. Pour un certificat interne, ajouter son autorité de confiance au lieu de tout désactiver.'],
  ['high', /\b(pickle\.loads?|yaml\.load\((?![^)]*SafeLoader)|unserialize\(|ObjectInputStream|BinaryFormatter|Marshal\.load|node-serialize)/, 'Désérialisation dangereuse', 'Lire des données non fiables avec ces fonctions permet à un attaquant d\'exécuter son propre code sur le serveur.', 'Utiliser JSON, ou yaml.safe_load en Python. Ne jamais désérialiser des données venant d\'un utilisateur.'],
  ['med', /\b(exec|execSync|spawn|system|popen|shell_exec|passthru)\s*\(\s*(`[^`]*\$\{|["'][^"']*["']\s*\+\s*\w|f["'])/, 'Injection de commande possible', 'Une commande système est construite avec des variables : si une entrée utilisateur s\'y glisse, l\'attaquant contrôle le serveur.', 'Passer les arguments sous forme de liste (execFile, subprocess.run([...])) et valider les entrées.'],
  ['med', /(?!.*(DOMPurify|sanitize|xss\(|escapeHtml))(?:\.innerHTML\s*=|dangerouslySetInnerHTML|v-html=|\|\s*safe\b|\{\{\{|document\.write\()/, 'Affichage HTML brut (risque XSS)', 'Si le contenu vient d\'un utilisateur, un attaquant peut injecter un script et voler les sessions des visiteurs.', 'Afficher du texte (textContent) ou nettoyer le HTML avec DOMPurify.'],
  ['med', /(Access-Control-Allow-Origin["'`]?\s*[:,]\s*["'`]\*|origin\s*:\s*(true|["'`]\*["'`])|allow_origins\s*=\s*\[\s*["']\*|CORS_ORIGIN_ALLOW_ALL\s*=\s*True|AllowAnyOrigin\(\))/, 'CORS ouvert à tous les sites', 'N\'importe quel site peut appeler cette API depuis le navigateur des visiteurs. Combiné aux cookies, ça permet de lire leurs données.', 'Lister explicitement les domaines autorisés.'],
  ['med', /\b(DEBUG\s*=\s*True|app\.run\([^)]*debug\s*=\s*True|APP_DEBUG\s*=\s*true|display_errors\s*=\s*On)/, 'Mode debug activé', 'En production, le mode debug affiche le code, les variables et parfois une console qui permet d\'exécuter des commandes.', 'Désactiver le debug en production (variable d\'environnement).'],
  ['high', /Access-Control-Allow-Origin['"`]?\s*,\s*(req|request)\.(headers?\.origin|headers\[['"]origin|get_header\(['"]origin|getHeader\(\s*"Origin)|origin\s*:\s*\(?\s*origin\s*,\s*(cb|callback)\s*\)?\s*=>\s*(cb|callback)\s*\(\s*null\s*,\s*true/i, 'CORS : n\'importe quel site peut lire les données des utilisateurs connectés', 'L\'API renvoie l\'origine reçue telle quelle et autorise les cookies : un site piégé visité par un client peut lire ses données à sa place.', 'Comparer l\'origine à une liste stricte et ne jamais la recopier telle quelle.', m => !/includes\(|\.has\(|indexOf\(|ALLOW|allow|whitelist|in_array\(|test\(/.test(m.input)],
  ['med', /\b(Math\.random|random\.random|rand\(\)|mt_rand)\b.{0,60}(token|password|secret|otp|code|salt|nonce|key)/i, 'Hasard faible pour un secret', 'Ces fonctions sont prévisibles : un attaquant peut deviner les jetons ou codes générés.', 'Utiliser crypto.randomBytes / crypto.getRandomValues, ou secrets en Python.'],
  ['low', /\b(DES|3DES|RC4|ECB)\b|createCipher\(|AES\/ECB/, 'Chiffrement obsolète', 'DES, RC4 ou le mode ECB ne protègent plus correctement les données.', 'Utiliser AES-256-GCM (ou ChaCha20-Poly1305).'],
  ['med', /\bcurl\b[^|\n]*\|\s*(sudo\s+)?(ba)?sh\b|\bwget\b[^|\n]*\|\s*(sudo\s+)?(ba)?sh\b/, 'Script internet exécuté directement', 'Le contenu téléchargé est exécuté sans vérification : si le site est piraté, la machine l\'est aussi.', 'Télécharger, vérifier une empreinte (sha256), puis exécuter.'],
  ['high', /^\s*(ENV|ARG)\s+\w*(PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE)\w*[= ]\s*\S{4,}/i, 'Secret dans une image Docker', 'Les valeurs ENV et ARG restent lisibles dans l\'image publiée (docker history).', 'Passer les secrets à l\'exécution (variables d\'environnement, Docker secrets).'],
  ['low', /^\s*FROM\s+[\w./-]+(:latest)?\s*$/i, 'Image Docker sans version fixe', 'Sans version précise, l\'image peut changer du jour au lendemain, avec des failles ou du code piégé.', 'Fixer la version (node:22.11-alpine), idéalement par empreinte @sha256.'],
  // --- Frameworks ---
  ['crit', /\b(?:new\s+(?:ethers\.)?Wallet|privateKeyToAccount|Keypair\.fromSecretKey|Account\.from_key|Web3\.eth\.accounts\.privateKeyToAccount)\s*\(\s*['"`](?:0x)?[0-9a-fA-F]{64}['"`]|\b(?:private_?key|PRIVATE_?KEY|privKey|secretKey)\s*[:=]\s*['"`](?:0x)?[0-9a-fA-F]{64}['"`]/, 'Clé privée de portefeuille écrite dans le code', 'Toute personne qui lit le code peut importer ce portefeuille et vider tous ses fonds, immédiatement et sans retour possible.', 'Transférer les fonds vers un nouveau portefeuille, puis lire la clé depuis une variable d\'environnement ou un coffre de secrets.'],
  ['crit', /algorithms?\s*[:=]\s*(?:\[[^\]]*)?["']none["']/i, 'JWT accepté sans signature (algorithme none)', 'Un attaquant peut fabriquer un jeton sans clé et se connecter comme n\'importe qui.', 'Imposer l\'algorithme attendu : jwt.verify(token, secret, { algorithms: [\'HS256\'] }).'],
  ['med', /jwt\.decode\s*\([^)]*(verify_signature["']?\s*:\s*False|verify\s*=\s*False)/, 'JWT lu sans vérification de signature', 'Le jeton est lu sans vérifier qu\'il est authentique : n\'importe qui peut se faire passer pour un autre utilisateur.', 'Vérifier la signature : jwt.decode(token, clé, algorithms=["HS256"]).', null, /\.py$/],
  ['med', /\bjwt\.decode\s*\(/, 'JWT lu sans vérification de signature', 'jwt.decode lit le jeton sans vérifier qu\'il est authentique. S\'il sert à identifier l\'utilisateur, n\'importe qui peut se faire passer pour un autre.', 'Utiliser jwt.verify avec la clé et l\'algorithme attendus.', null, /\.(m?js|cjs|jsx?|tsx?)$/],
  ['med', /ALLOWED_HOSTS\s*=\s*\[\s*["']\*["']\s*\]/, 'Django : tous les noms d\'hôte autorisés', 'ALLOWED_HOSTS = [\'*\'] permet l\'empoisonnement des liens de réinitialisation de mot de passe.', 'Lister les domaines réels du site.'],
  ['low', /(SESSION|CSRF)_COOKIE_SECURE\s*=\s*False/, 'Django : cookie envoyé aussi en http', 'Le cookie de session ou CSRF peut être intercepté sur une connexion non chiffrée.', 'Mettre SESSION_COOKIE_SECURE = True et CSRF_COOKIE_SECURE = True en production.'],
  ['low', /@csrf_exempt\b/, 'Django : protection CSRF désactivée sur une vue', 'Cette vue accepte des requêtes forgées depuis un autre site.', 'Retirer @csrf_exempt, ou authentifier la vue autrement (jeton d\'API).'],
  ['med', /\.csrf\(\s*\)\s*\.disable\(\s*\)|csrf\s*\(\s*\w*\s*->\s*\w*\.disable\(\)\s*\)/, 'Spring : protection CSRF désactivée', 'Les formulaires et API à cookies deviennent attaquables depuis un autre site.', 'Garder CSRF activé, ou le désactiver uniquement pour une API sans cookies (jetons Bearer).'],
  ['med', /\b(bcrypt|hash)\w*\.(gen_salt|genSalt|hashSync|hash)\([^)]*\b[1-9]\s*\)/, 'Hachage de mot de passe trop rapide', 'Un facteur de coût inférieur à 10 permet de casser les mots de passe volés beaucoup plus vite.', 'Utiliser un coût d\'au moins 12 (ou Argon2id).'],
  ['high', /\b(md5|sha1|sha256)\s*\(\s*[^)]{0,40}(password|passwd|pwd|mot_de_passe)|createHash\(\s*['"](md5|sha1)['"]\s*\)\s*\.update\(\s*[\w.]*(pass|pwd)/i, 'Mot de passe haché sans sel ni lenteur', 'MD5/SHA seuls se cassent en quelques secondes avec des tables précalculées.', 'Utiliser bcrypt, scrypt ou Argon2id.'],
  // --- Jeux vidéo et code natif ---
  ['crit', /"\.(read|write)"\s*:\s*("true"|true)\b|allow\s+(read|write|read\s*,\s*write|write\s*,\s*read)\s*(:\s*if\s+true\s*)?;/, 'Base Firebase ouverte à tous', 'Les règles de sécurité autorisent n\'importe qui à lire ou modifier la base : scores, comptes, monnaie, données personnelles des joueurs.', 'Écrire des règles qui vérifient request.auth.uid et la structure des données (ex. allow write: if request.auth.uid == userId).'],
  ['crit', /(X-SecretKey|DeveloperSecretKey|TitleSecretKey|secret_?key)\s*["']?\s*[:=,]\s*["'][A-Z0-9]{30,}["']/i, 'Clé secrète serveur dans le client du jeu', 'Une clé secrète PlayFab (ou équivalent) dans le client permet à n\'importe quel joueur d\'agir comme le serveur : donner des objets, modifier tous les comptes.', 'Retirer la clé du client, la révoquer, et faire passer ces actions par un serveur (CloudScript, fonctions serveur).'],
  ['high', /steam\w*(api)?_?key\s*[:=]\s*["'][A-F0-9]{32}["']/i, 'Clé Steam Web API dans le code', 'Elle permet d\'agir au nom du studio sur l\'API Steam.', 'La révoquer sur steamcommunity.com/dev et la garder côté serveur.'],
  ['high', /RequireOwnership\s*=\s*false|requiresAuthority\s*=\s*false/, 'Fonction serveur appelable par n\'importe quel joueur', 'Ce RPC accepte les appels de joueurs qui ne possèdent pas l\'objet : un tricheur peut agir sur les personnages des autres.', 'Garder RequireOwnership / requiresAuthority actifs, ou vérifier l\'expéditeur dans la fonction.'],
  ['high', /TypeNameHandling\s*[.=:]\s*(TypeNameHandling\.)?(All|Auto|Objects|Arrays)/, 'Json.NET avec types dynamiques', 'TypeNameHandling permet à des données reçues (sauvegarde, réseau) d\'instancier n\'importe quelle classe : exécution de code à distance.', 'Utiliser TypeNameHandling.None, ou un SerializationBinder avec liste blanche.'],
  ['high', /\b(bytes_to_var|bytes2var|str_to_var|str2var|get_var)\s*\([^)]*\btrue\s*\)/, 'Godot : désérialisation avec objets autorisés', 'Avec allow_objects à true, une sauvegarde ou un paquet réseau piégé peut exécuter du code dans le jeu.', 'Laisser allow_objects à false et reconstruire les objets à partir de données simples.'],
  ['med', /(?<![\w.])loadstring\s*\(\s*[A-Za-z_]/, 'Code Lua chargé dynamiquement', 'Exécuter du texte comme du code Lua est la porte d\'entrée favorite des exploits.', 'Supprimer loadstring/load sur des données qui ne sont pas 100 % sous ton contrôle.', m => !/require|json|file|module/i.test(m.input || '')],
  ['high', /(?<![\w.])(strcpy|strcat|sprintf|vsprintf|gets|wcscpy|wcscat|lstrcpy)\s*\(/, 'Fonction C/C++ dangereuse (débordement de mémoire)', 'Ces fonctions ne vérifient pas la taille : une entrée trop longue écrase la mémoire, ce qui mène à des plantages ou à l\'exécution de code.', 'Utiliser strncpy/strlcpy, snprintf, std::string ou FString.', null, /\.(c|cc|cpp|cxx|h|hh|hpp|m|mm|ino)$/i],
  ['high', /(?<![\w.])(printf|fprintf\s*\(\s*\w+\s*,|syslog\s*\(\s*\w+\s*,)\s*\(?\s*[a-zA-Z_][\w.>-]*\s*\)/, 'Chaîne de format contrôlable (C/C++)', 'Si la variable vient de l\'extérieur, %n et %x permettent de lire ou d\'écrire la mémoire.', 'Toujours écrire printf("%s", variable).', null, /\.(c|cc|cpp|cxx|h|hh|hpp|m|mm|ino)$/i],
  ['low', /UFUNCTION\s*\([^)]*\bServer\b(?![^)]*WithValidation)[^)]*\)/, 'Unreal : RPC serveur sans validation', 'Le serveur exécute cette fonction pour n\'importe quel client sans contrôle des paramètres.', 'Ajouter WithValidation et une fonction _Validate qui rejette les valeurs impossibles.'],
  // --- Infrastructure : Terraform, Kubernetes, Docker Compose ---
  ['high', /\bacl\s*=\s*"public-read(-write)?"|block_public_(acls|policy)\s*=\s*false/, 'Stockage cloud public', 'Le bucket est lisible (voire modifiable) par tout Internet : fuite massive de fichiers clients assurée.', 'Mettre acl = "private" et activer le blocage de l\'accès public (aws_s3_bucket_public_access_block).', null, /\.(tf|tfvars|hcl)$/i],
  ['high', /\bpublicly_accessible\s*=\s*true/, 'Base de données accessible depuis Internet', 'La base peut être attaquée directement (force brute, failles du moteur).', 'publicly_accessible = false et accès uniquement depuis le réseau privé.', null, /\.(tf|tfvars|hcl)$/i],
  ['med', /cidr_blocks\s*=\s*\[\s*"0\.0\.0\.0\/0"\s*\]|ipv6_cidr_blocks\s*=\s*\[\s*"::\/0"/, 'Règle réseau ouverte à tout Internet', 'Un port est ouvert au monde entier. Pour SSH (22), RDP (3389) ou une base de données, c\'est une porte d\'entrée majeure.', 'Restreindre aux adresses de l\'entreprise ou passer par un VPN / bastion.', null, /\.(tf|tfvars|hcl)$/i],
  ['med', /\b(storage_)?encrypted\s*=\s*false|enable_encryption\s*=\s*false/, 'Stockage cloud non chiffré', 'En cas de fuite d\'un disque ou d\'une sauvegarde, les données sont lisibles.', 'Activer le chiffrement (encrypted = true, clé KMS).', null, /\.(tf|tfvars|hcl)$/i],
  ['high', /\b(password|secret_key|access_key|api_key|token)\s*=\s*"(?!\$\{)[^"]{6,}"/i, 'Secret en clair dans Terraform', 'Le secret se retrouve dans Git et dans le fichier d\'état Terraform.', 'Utiliser des variables sensibles (sensitive = true) alimentées par un coffre (Vault, Secrets Manager).', null, /\.(tf|tfvars|hcl)$/i],
  ['high', /^\s*(hostNetwork|hostPID|hostIPC):\s*true/, 'Conteneur qui partage le réseau ou les processus de la machine (accès privilégié)', 'Le conteneur voit le réseau ou les processus de la machine hôte : s\'il est compromis, l\'attaquant espionne les autres services et peut en sortir.', 'Retirer hostNetwork / hostPID / hostIPC et exposer seulement les ports nécessaires.', null, /\.(ya?ml)$/i],
  ['high', /\bautoescape\s*=\s*False\b/, 'Échappement HTML désactivé dans les modèles (XSS)', 'Les valeurs affichées par les modèles ne sont plus échappées : un texte envoyé par un utilisateur peut contenir un script qui vole les sessions.', 'Laisser l\'échappement actif : autoescape=select_autoescape(["html", "xml"]).', null, /\.py$/i],
  ['high', /\{!!\s*(?:request\(|\$request\b|\$_(?:GET|POST|REQUEST|COOKIE)|old\(|Input::|Request::)/, 'Affichage brut d\'une donnée de la requête (XSS)', '{!! !!} affiche la valeur sans l\'échapper : un lien piégé peut injecter un script dans la page.', 'Utiliser {{ }} qui échappe automatiquement.', null, /\.blade\.php$/i],
  ['crit', /\brender\s*\(?\s*(?:inline|text|html):\s*params\b|\bERB\.new\s*\(\s*params\b/, 'Modèle construit avec une donnée utilisateur (injection de modèle)', 'Le texte envoyé par l\'utilisateur est interprété comme un modèle ERB : il peut exécuter du code Ruby sur le serveur.', 'Utiliser un modèle fixe et passer les valeurs en variables : render :vue, locals: { … }.', null, /\.rb$/i],
  ['crit', /\bparams\s*\[[^\]]+\]\s*\.\s*(?:to_s\.)?(?:constantize|safe_constantize)\b|\b(?:send|public_send|instance_variable_get)\s*\(\s*params\s*\[/, 'Classe ou méthode choisie par l\'utilisateur (exécution de code possible)', 'L\'utilisateur choisit quelle classe charger ou quelle méthode appeler : il peut atteindre du code qui n\'était pas prévu pour lui, parfois jusqu\'à exécuter des commandes.', 'Utiliser une table de correspondance fixe : TYPES = { "a" => ClasseA }.fetch(params[:type]).', null, /\.rb$/i],
  ['high', /^\s*privileged:\s*true/, 'Conteneur privilégié', 'Un conteneur privilégié a presque tous les droits sur la machine hôte : s\'il est compromis, tout le serveur l\'est.', 'Retirer privileged: true et n\'ajouter que les capacités nécessaires.', null, /\.(ya?ml)$/i],
  ['med', /^\s*(runAsUser:\s*0\b|allowPrivilegeEscalation:\s*true|runAsNonRoot:\s*false)/, 'Conteneur avec des droits trop larges', 'Le conteneur tourne en root ou partage le réseau / les processus de l\'hôte.', 'Ajouter securityContext: runAsNonRoot: true, allowPrivilegeEscalation: false.', null, /\.(ya?ml)$/i],
  ['med', /^\s*-\s*["']?(?:\d+\.\d+\.\d+\.\d+:)?(?:\d+:)?(3306|5432|27017|6379|9200|11211|5984)["']?\s*$/, 'Base de données exposée sur la machine hôte', 'Le port de la base (MySQL, PostgreSQL, MongoDB, Redis…) est publié : souvent accessible depuis Internet sans que personne ne le sache.', 'Retirer la ligne ports, ou la limiter à 127.0.0.1:PORT:PORT.', m => !/127\.0\.0\.1|localhost|\[::1\]/.test(m.input), /\.(ya?ml)$/i],
  ['high', /^\s*-?\s*\w*(PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)\w*\s*[:=]\s*["']?(?!\$\{)[^\s"'$]{6,}/i, 'Secret en clair dans la configuration', 'Le mot de passe est écrit dans un fichier versionné (docker-compose, manifeste, CI).', 'Passer par des variables d\'environnement injectées au déploiement ou un gestionnaire de secrets.', m => !/changeme|example|password123|xxx|<|your|secretKeyRef|valueFrom|_FILE\b|:\s*["']?\/(run|var|etc)\//i.test(m.input), /\.(ya?ml)$/i],
  ['med', /^\s*kind:\s*Secret\s*$/, 'Secret Kubernetes dans le dépôt', 'Les valeurs d\'un Secret sont seulement encodées en base64, pas chiffrées : n\'importe qui les lit.', 'Utiliser Sealed Secrets, SOPS ou un gestionnaire externe (External Secrets).', null, /\.(ya?ml)$/i],
  ['low', /^\s*-?\s*image:\s*[\w./-]+(:latest)?\s*$/, 'Image de conteneur sans version fixe', 'L\'image peut changer à chaque déploiement, avec des failles ou du code piégé.', 'Fixer la version (image: nginx:1.27.2), idéalement par empreinte @sha256.', null, /\.(ya?ml)$/i],
  // --- Android ---
  ['high', /android:debuggable\s*=\s*"true"/, 'Application Android en mode debug', 'N\'importe qui peut attacher un débogueur à l\'application, lire sa mémoire et contourner ses protections.', 'Retirer android:debuggable (le build release le désactive).', null, /\.xml$/i],
  ['med', /android:usesCleartextTraffic\s*=\s*"true"|cleartextTrafficPermitted\s*=\s*"true"/, 'Trafic non chiffré autorisé (Android)', 'L\'application peut envoyer des données en http : interceptables sur un Wi-Fi public.', 'Désactiver le trafic en clair et n\'utiliser que https.', null, /\.xml$/i],
  ['med', /<certificates\s+src\s*=\s*"user"/, 'Certificats installés par l\'utilisateur acceptés', 'Un attaquant qui fait installer son certificat peut lire tout le trafic chiffré de l\'application.', 'Ne faire confiance qu\'aux certificats système (et au certificate pinning pour les API sensibles).', null, /\.xml$/i],
  ['low', /android:allowBackup\s*=\s*"true"/, 'Sauvegarde des données de l\'app autorisée', 'Les données de l\'application (jetons, base locale) peuvent être extraites via une sauvegarde.', 'Mettre android:allowBackup="false", ou exclure les fichiers sensibles.', null, /\.xml$/i],
  ['low', /android:exported\s*=\s*"true"(?![^>]*android:permission)/, 'Composant Android exporté sans permission', 'D\'autres applications du téléphone peuvent lancer ce composant et lui envoyer des données.', 'Mettre exported="false" si ce n\'est pas nécessaire, sinon protéger par une permission.', null, /\.xml$/i],
  ['high', /addJavascriptInterface\s*\(/, 'WebView avec pont JavaScript', 'Une page web chargée dans la WebView peut appeler du code natif de l\'application.', 'N\'exposer l\'interface qu\'à des pages de confiance (https, domaine vérifié) et limiter les méthodes @JavascriptInterface.', null, /\.(java|kt)$/i],
  ['high', /MODE_WORLD_(READABLE|WRITEABLE)/, 'Fichier Android lisible par toutes les apps', 'N\'importe quelle application installée peut lire ou modifier ce fichier.', 'Utiliser MODE_PRIVATE.', null, /\.(java|kt)$/i],
  ['med', /Log\.[dviwe]\s*\([^)]*(password|token|secret|card|pin|otp)/i, 'Donnée sensible écrite dans les journaux Android', 'Les journaux (logcat) peuvent être lus par des outils ou remonter dans des rapports de plantage.', 'Ne jamais journaliser de mot de passe, jeton ou code.', null, /\.(java|kt)$/i],
  // --- Smart contracts ---
  ['low', /^\s*pragma\s+solidity\s+[\^>]/, 'Version du compilateur Solidity non figée', 'Le contrat peut être compilé avec une version différente de celle qui a été testée et auditée.', 'Figer la version : pragma solidity 0.8.24;', null, /\.sol$/i],
  ['med', /(block\.(timestamp|difficulty|prevrandao|number)|blockhash\s*\().{0,60}%/, 'Hasard prévisible on-chain', 'Les validateurs connaissent ou influencent ces valeurs : un tirage au sort basé dessus peut être truqué.', 'Utiliser un oracle de hasard vérifiable (Chainlink VRF ou équivalent).', null, /\.sol$/i],
  ['med', /^(?!\s*(\(bool|bool\s|require|if|assert|return|\(success)).*\.(call|send|delegatecall)\s*[({]/, 'Retour d\'appel bas niveau non vérifié', 'Si l\'appel échoue, le contrat continue comme si tout allait bien (fonds perdus ou état incohérent).', 'Récupérer le booléen de retour et faire require(success).', null, /\.sol$/i],
  ['info', /\b(invoke|invoke_signed)\s*\(/, 'Appel inter-programmes (CPI) à vérifier', 'Le programme appelle un autre programme : il faut vérifier que c\'est bien le programme attendu (program_id).', 'Vérifier l\'adresse du programme appelé ou utiliser les types Anchor (Program<\'info, T>).', null, /\.rs$/i],
  // --- Failles célèbres (motifs de code) ---
  ['high', /\.(create|insert|insertOne|insertMany|build|update|updateOne|findByIdAndUpdate|findOneAndUpdate|save|upsert)\s*\(\s*(\{\s*\.\.\.)?\s*(req\.body|request\.(json|data|form|get_json\(\)))\s*\}?\s*[,)]|\.permit!|\.(findByIdAndUpdate|findOneAndUpdate|updateOne|update)\s*\([^,()]+,\s*(req\.body|request\.(json|data|form))\s*[,)]|Object\.assign\(\s*\w+\s*,\s*req\.body\s*\)|\(\s*\*\*request\.(json|form|data|get_json\(\))/, 'Affectation de masse', 'Tout l\'objet envoyé par le client est enregistré : il peut ajouter des champs comme isAdmin: true ou balance: 99999. C\'est la faille qui a permis en 2012 de prendre le contrôle du dépôt de Rails sur GitHub.', 'N\'enregistrer que les champs autorisés (liste blanche : pick, permit(:nom, :email), schéma de validation).'],
  ['high', /\btar\w*\.extractall\s*\((?![^)]*filter\s*=)|tarfile\.open\([^)]*\)\.extractall\s*\((?![^)]*filter\s*=)/, 'Extraction tar sans protection (CVE-2007-4559)', 'Une archive piégée peut écrire des fichiers n\'importe où sur le disque avec des noms comme « ../../.bashrc ». Faille connue depuis 2007, retrouvée en 2022 dans plus de 350 000 projets.', 'Utiliser extractall(dest, filter="data") (Python 3.12+), ou vérifier chaque membre avant extraction.'],
  ['med', /\b\w*(token|secret|signature|hmac|apikey|api_key|password|passwd)\w*\s*(===|==|!==|!=)\s*(req\.(headers|query|body|params)|request\.(headers|args|form|json)|\w*(provided|given|received|header|input))\b|\b(req\.(headers|query|body)|request\.(headers|args))[\w.[\]'"-]*\s*(===|==|!==|!=)\s*\w*(token|secret|key|signature|hmac)\b/i, 'Comparaison de secret non constante (attaque temporelle)', 'Comparer un secret avec === s\'arrête au premier caractère différent : en mesurant le temps de réponse, un attaquant peut deviner le secret caractère par caractère.', 'Utiliser crypto.timingSafeEqual (Node), hmac.compare_digest (Python) ou hash_equals (PHP).'],
  ['crit', /\b(user(name)?|login|email|identifiant)\s*===?\s*["'][\w@.-]+["']\s*(&&|and)\s*(?:[\w$]+\.|[\w$]+\[["'])*(pass(word)?|pwd|mot_?de_?passe)["']?\]?\s*===?\s*["'][^"']{3,}["']|\b(pass(word)?|pwd)\s*===?\s*["'][^"']{3,}["']\s*(&&|and)\s*(?:[\w$]+\.|[\w$]+\[["'])*(user(name)?|login)["']?\]?\s*===?\s*["']/i, 'Identifiants codés en dur (porte dérobée)', 'Un couple identifiant / mot de passe est écrit dans le code : quiconque lit le code (ou le binaire) peut se connecter. C\'est le schéma typique des portes dérobées.', 'Supprimer ce code et passer par la vraie base des utilisateurs, avec mots de passe hachés.'],
  ['high', /\b(pass(word)?|pwd|mot_?de_?passe|admin_?pass)\s*(===|==)\s*["'][^"'\s]{4,}["']/i, 'Mot de passe comparé à une valeur écrite dans le code', 'Le mot de passe attendu est en clair dans le code : il est connu de tous ceux qui ont accès au code.', 'Stocker un hachage (bcrypt/Argon2) dans la base ou un secret d\'environnement, et comparer avec la fonction de vérification.', m => !/process\.env|getenv|environ|""|''/.test(m.input)],
  ['high', /LIBXML_NOENT|resolve_entities\s*=\s*True|libxml_disable_entity_loader\s*\(\s*false|setExpandEntityReferences\s*\(\s*true|XmlResolver\s*=\s*new\s+XmlUrlResolver|DtdProcessing\s*=\s*DtdProcessing\.Parse|noent\s*:\s*true/, 'XXE : entités XML externes activées', 'Un document XML piégé peut lire des fichiers du serveur (/etc/passwd, clés) ou appeler le réseau interne.', 'Désactiver les entités externes et les DTD dans l\'analyseur XML.'],
  // --- Java : cryptographie, hachage, cookies (catégories de l'OWASP Benchmark) ---
  ['high', /Cipher\.getInstance\s*\(\s*"(DES|DESede|TripleDES|RC2|RC4|ARCFOUR|Blowfish)(\/[^"]*)?"|Cipher\.getInstance\s*\(\s*"AES"\s*\)|Cipher\.getInstance\s*\(\s*"[^"]*\/ECB\/[^"]*"|getProperty\s*\(\s*"[^"]*(crypto|cipher)[^"]*"\s*,\s*"(DES|DESede|RC2|RC4|Blowfish)[^"]*"\s*\)/i, 'Algorithme de chiffrement faible (Java)', 'DES, 3DES, RC4, Blowfish ou le mode ECB ne protègent plus correctement les données : elles peuvent être déchiffrées ou manipulées.', 'Utiliser AES/GCM/NoPadding avec une clé de 256 bits et un IV aléatoire unique.', null, /\.(java|kt|scala|cs)$/i],
  ['high', /MessageDigest\.getInstance\s*\(\s*"(MD2|MD4|MD5|SHA|SHA-1|SHA1)"|getProperty\s*\(\s*"[^"]*hash[^"]*"\s*,\s*"(MD2|MD4|MD5|SHA|SHA-1|SHA1)"\s*\)|DigestUtils\.(md5|sha1|md2)\w*\(|HashAlgorithm\.Create\("(MD5|SHA1)"\)|(MD5|SHA1)\.Create\(\)/i, 'Fonction de hachage faible (MD5 / SHA-1)', 'MD5 et SHA-1 permettent de fabriquer des collisions : signatures ou empreintes falsifiables, mots de passe vite cassés.', 'Utiliser SHA-256 ou plus pour l\'intégrité, et bcrypt / Argon2 pour les mots de passe.', null, /\.(java|kt|scala|cs)$/i],
  ['med', /\.setSecure\s*\(\s*false\s*\)|\.setHttpOnly\s*\(\s*false\s*\)|\.cookie\s*\([^)]*(httpOnly|secure)\s*:\s*false|setcookie\s*\([^)]*,\s*false\s*,\s*false\s*\)|SESSION_COOKIE_(SECURE|HTTPONLY)\s*=\s*False/, 'Cookie sans attribut Secure / HttpOnly', 'Le cookie peut partir sur une connexion non chiffrée ou être lu par un script injecté.', 'Appeler setSecure(true) et setHttpOnly(true) sur les cookies de session et d\'authentification.'],
  ['high', /\b(YAML|Psych)\.load\s*\((?![^)]*safe)|\bYAML\.unsafe_load\s*\(|\bMarshal\.load\s*\(/, 'Désérialisation dangereuse', 'Lire des données externes avec ces fonctions permet à un attaquant d\'exécuter son propre code sur le serveur.', 'Utiliser YAML.safe_load ou JSON.', null, /\.rb$/],
  // --- Code caché ---
  ['high', /\b(eval|new Function|exec)\s*\(\s*(atob|Buffer\.from|unescape|decodeURIComponent|base64|bytes\.fromhex|codecs\.decode)/, 'Code caché qui s\'exécute', 'Le code est décodé puis exécuté : on ne voit pas ce qu\'il fait vraiment. C\'est une technique typique de porte dérobée.', 'Décoder le contenu pour lire ce qu\'il fait, puis le remplacer par du code lisible.'],
  ['high', /[‪-‮⁦-⁩]/, 'Caractères invisibles d\'inversion de texte', 'Ces caractères Unicode cachés peuvent faire lire un code différent de celui qui s\'exécute (attaque « Trojan Source »).', 'Supprimer ces caractères et relire la ligne dans un éditeur qui les affiche.'],
  ['med', /["'`][A-Za-z0-9+/=]{300,}["'`]/, 'Longue chaîne encodée', 'Un bloc encodé de plus de 300 caractères peut cacher du code ou des données.', 'Vérifier ce que contient cette chaîne et documenter son rôle.'],
  ['med', /(?:\\x[0-9a-fA-F]{2}){40,}/, 'Longue chaîne en hexadécimal', 'Encoder du texte en \\x.. sert souvent à dissimuler une adresse ou du code.', 'Décoder la chaîne et vérifier son contenu.'],
  ['med', /"(pre|post)install"\s*:/, 'Script exécuté automatiquement à l\'installation', 'Un script preinstall/postinstall s\'exécute sur l\'ordinateur de chaque développeur. C\'est le vecteur favori des paquets npm piégés.', 'Vérifier ce que fait ce script, le supprimer s\'il n\'est pas indispensable.'],
  ['low', /\bchild_process\b|\bsubprocess\.(run|Popen|call)\b|\bos\.system\(/, 'Exécution de commandes système', 'Le code peut lancer des commandes sur la machine : dangereux si une entrée utilisateur s\'y glisse.', 'Ne jamais passer de données venant de l\'extérieur à ces fonctions sans validation stricte.'],
  // --- Smart contracts ---
  ['low', /\b(selfdestruct|delegatecall)\b/, 'Fonction Solidity dangereuse', 'selfdestruct peut détruire le contrat, delegatecall exécute un autre code avec les droits du contrat.', 'Supprimer si inutile, sinon restreindre l\'accès et faire auditer cette partie.'],
  ['med', /\btx\.origin\b/, 'Contrôle d\'accès par tx.origin', 'Ce contrôle peut être contourné par un contrat intermédiaire (phishing).', 'Utiliser msg.sender à la place.'],
  ['med', /\bUncheckedAccount\b|AccountInfo<'info>/, 'Compte Anchor non vérifié', 'Un compte non vérifié peut être remplacé par un faux compte envoyé par un attaquant.', 'Utiliser Account<\'info, T> avec des contraintes, ou documenter la vérification avec /// CHECK.'],
  ['med', /\b(signAllTransactions|setApprovalForAll)\b|approve\([^)]*(MaxUint256|MAX_UINT|0xf{20,})/i, 'Signature multiple ou approbation illimitée', 'Ces appels permettent de vider un portefeuille en une seule signature : légitimes dans certaines dApps, mais au cœur des drainers.', 'Limiter les montants approuvés et expliquer clairement à l\'utilisateur ce qu\'il signe.'],
  ['info', /\b(set_authority|mint_to|freeze_account|upgrade_authority|onlyOwner|_mint\()\b/, 'Pouvoir spécial du créateur', 'Le code contient des fonctions réservées à une autorité : créer des jetons, geler des comptes, mettre à jour.', 'Les investisseurs doivent savoir qui détient ces droits. Idéal : les révoquer, ou les confier à un multisig public.'],
  ['low', /\b(md5|sha1)\s*\(/i, 'Hachage obsolète (MD5/SHA-1)', 'Ces fonctions ne sont plus sûres contre les collisions.', 'Utiliser SHA-256 ou SHA-3.'],
  // --- Post-quantique ---
  ['pq', /\b(ed25519|Ed25519|tweetnacl|nacl\.sign|Keypair\.(generate|fromSecretKey|fromSeed))\b/, 'Signature Ed25519 (vulnérable au quantique)', 'Ed25519 repose sur les courbes elliptiques, que l\'algorithme de Shor pourra casser.', 'Prévoir une migration : signatures hybrides, puis ML-DSA ou SLH-DSA (standards NIST) quand l\'écosystème le permettra.'],
  ['pq', /\b(secp256k1|ecdsa|ECDSA|ethers\.Wallet|signMessage)\b/, 'Signature ECDSA / secp256k1 (vulnérable au quantique)', 'Même faiblesse que toutes les courbes elliptiques face à Shor.', 'Prévoir une migration vers ML-DSA ou SLH-DSA.'],
  ['pq', /\bRSA[-_]?(OAEP|PSS|\d{3,4})?\b|generateKeyPair(Sync)?\(\s*["']rsa|from Crypto\.PublicKey import RSA/, 'Chiffrement RSA (vulnérable au quantique)', 'Les données chiffrées aujourd\'hui pourront être déchiffrées plus tard (« récolter maintenant, déchiffrer plus tard »).', 'Passer à un échange de clés hybride avec ML-KEM.'],
  ['pq', /\b(x25519|X25519|ECDH|ecdh|createECDH|DiffieHellman)\b/, 'Échange de clés ECDH / X25519 (vulnérable au quantique)', 'Les communications enregistrées aujourd\'hui pourraient être déchiffrées demain.', 'Utiliser un échange hybride X25519 + ML-KEM (TLS 1.3 le permet déjà).'],
  ['ok', /\b(ML-?KEM|Kyber|ML-?DSA|Dilithium|SLH-?DSA|SPHINCS\+?|Falcon-?\d*|Winternitz|WOTS)\b/i, 'Cryptographie post-quantique détectée', 'Le projet utilise déjà un algorithme résistant au quantique.', 'Vérifier qu\'il protège les parties sensibles, pas seulement des tests.'],
];

// Fichiers dangereux par leur nom seul
export const PATH_RULES = [
  ['med', /\.(exe|dll|so|dylib|bin|jar|apk|msi|dmg|pyc|class)$/i, 'Fichiers compilés dans le dépôt', 'Le contenu d\'un fichier compilé ne peut pas être relu : il peut cacher n\'importe quoi, y compris un logiciel malveillant.', 'Retirer ces fichiers et les reconstruire à partir du code source lors du déploiement.'],
  ['low', /(^|\/)(dump|backup|bak)[\w-]*\.(sql|gz|zip|tar)$|\.(sql|sqlite|db)$/i, 'Sauvegarde ou base de données dans le dépôt', 'Ces fichiers contiennent souvent des données clients ou des mots de passe.', 'Les retirer du dépôt et de l\'historique, et vérifier qu\'ils ne contiennent pas de données personnelles.'],
  ['crit', /(^|\/)\.env(\.[\w-]+)?$/, 'Fichier .env publié', 'Ce fichier contient en général les mots de passe et clés du projet.', 'Le supprimer du dépôt et de l\'historique, changer tous les secrets qu\'il contenait, ajouter .env au .gitignore.', p => !/\.(example|sample|template|dist)$/.test(p)],
  ['crit', /(^|\/)(id_rsa|id_ed25519|id_ecdsa)$|\.pem$|\.p12$|\.pfx$|\.key$/, 'Fichier de clé privée publié', 'Une clé privée (SSH, TLS ou autre) est accessible à tous.', 'Révoquer la clé, la retirer du dépôt et de l\'historique.'],
  ['high', /(^|\/)(keypair|wallet|deployer)[\w-]*\.json$|(^|\/)\.config\/solana\/id\.json$/i, 'Possible fichier keypair Solana', 'Ce nom correspond aux fichiers de portefeuille Solana. Vérifier qu\'il ne contient pas de clé secrète.', 'S\'il contient une clé : transférer les fonds, retirer le fichier de l\'historique.'],
];

// Tables Supabase créées sans RLS : avec la clé « anon » visible dans l'application, n'importe qui lit ou modifie leurs données.
const RLS_RULE = ['high', /create table/i, 'Tables Supabase sans protection (RLS)', 'Une table sans « row level security » est lisible et modifiable par n\'importe qui avec la clé publique de l\'application (appuyer sur F12 suffit). C\'est la faille la plus courante des applis faites avec l\'IA.', 'Ajouter « alter table … enable row level security; » pour chaque table, puis des règles (policies) qui limitent chaque utilisateur à ses propres lignes.'];
function rlsCheck(text, name, hits) {
  if (!name || !/\.sql$/i.test(name) || !/supabase|auth\.uid\(\)|auth\.users/i.test(String(name) + text.slice(0, 200_000))) return;
  const tables = [...text.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?(\w+)"?/gi)].map(m => [m[1], text.slice(0, m.index).split('\n').length]);
  const open = tables.filter(([t]) => !new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?(?:public\\.)?"?${t}"?\\s+enable\\s+row\\s+level\\s+security`, 'i').test(text));
  if (!open.length) return;
  const k = RLS_RULE[2] + '|high', e = hits.get(k) || { rule: RLS_RULE, sev: 'high', soft: false, where: [] };
  for (const [t, l] of open.slice(0, 30)) if (e.where.length < 30) e.where.push(`${name}:${l} (${t})`);
  hits.set(k, e);
}
/** Analyse un texte. Retourne une Map clé -> { rule, sev, where[] }. */
// Code malveillant connu (portes dérobées, mineurs, shells inversés, téléchargeurs) : mêmes signatures que lib/malsigs.js
RULES.push(...MAL_SIGS.map(([re, title]) => ['crit', re, `Code malveillant : ${title}`, 'Ce motif est celui de logiciels malveillants connus. S\'il n\'a pas été mis là volontairement, le projet ou une dépendance a été piégé.', 'Supprimer ce code, chercher comment il est arrivé (dépendance, accès volé, contributeur), puis changer les mots de passe et les clés du projet.']));
// clés des IA gratuites (Groq, OpenRouter, NVIDIA…) : format de la clé, ou nom de la variable d'après la liste à jour
RULES.push(...aiKeyRules(realSecret));

export function scanText(text, name, hits = new Map(), pathHint = name) {
  const soft = !!name && SOFT_PATH.test(name) && !AGENT_FILE.test(name);
  const lines = String(text).split(/\r?\n/);
  rlsCheck(text, name, hits);
  for (let i = 0; i < lines.length && i < 50_000; i++) {
    let line = lines[i];
    if (line.length > 5000) line = line.slice(0, 5000); // fichiers minifiés : borne le temps
    if (/clawdtrust-ignore/.test(line) || /clawdtrust-ignore-next-line/.test(lines[i - 1] || '')) continue; // exception assumée par le projet (comptée dans le rapport)
    for (const r of RULES) {
      if (r[6] && pathHint && !r[6].test(pathHint)) continue; // règle propre à certains langages
      const m = r[1].exec(line);
      if (!m || (r[5] && !r[5](m))) continue;
      const sev = soft ? (/\.(md|txt|rst|adoc)$/i.test(name) && !['pq', 'info', 'ok'].includes(r[0]) ? 'low' : DOWN[r[0]]) : r[0];
      const k = r[2] + '|' + sev;
      const e = hits.get(k) || { rule: r, sev, soft, where: [] };
      if (!e.snippet) e.snippet = lines.slice(Math.max(0, i - 2), i + 3).map((l, j) => `${Math.max(1, i - 1) + j} ${mask(l)}`);
      if (e.where.length < 30) e.where.push(name ? `${name}:${i + 1}` : `ligne ${i + 1}`);
      hits.set(k, e);
    }
  }
  return hits;
}

// Bundles d'application (Cordova, Capacitor, React Native, build web) : tout le code tient sur
// quelques lignes très longues. On les redécoupe en unités logiques (sur ; { }) pour que les
// règles y matchent, en gardant le numéro de ligne d'origine comme repère.
// Dans un bundle minifié, ces motifs se déclenchent sur du code normal : on ne les garde pas.
const NOISY_IN_BUNDLE = new Set(['Longue chaîne encodée', 'Longue chaîne en hexadécimal', 'Caractères invisibles d\'inversion de texte', 'Code inatteignable']);
export function scanBundle(text, name, hits = new Map()) {
  const soft = !!name && SOFT_PATH.test(name);
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length && i < 200_000; i++) {
    if (/clawdtrust-ignore/.test(lines[i])) continue;
    // chaque ligne (longue ou non) est redécoupée en morceaux lisibles de ~1000 caractères
    const pieces = lines[i].length > 400 ? lines[i].replace(/([;{}])/g, '$1\n').match(/[\s\S]{1,1000}/g) || [] : [lines[i]];
    for (let piece of pieces) {
      if (piece.length > 2000) piece = piece.slice(0, 2000);
      for (const r of RULES) {
        if (r[6] && name && !r[6].test(name)) continue;
        if (NOISY_IN_BUNDLE.has(r[2])) continue; // motifs normaux dans du code minifié : trop de fausses alertes
        const m = r[1].exec(piece);
        if (!m || (r[5] && !r[5](m))) continue;
        const sev = soft ? DOWN[r[0]] : r[0];
        const k = r[2] + '|' + sev;
        const e = hits.get(k) || { rule: r, sev, soft, where: [], bundle: true };
        if (!e.snippet) e.snippet = [`${i + 1} ${mask(piece.trim())}`];
        if (e.where.length < 30 && !e.where.includes(`${name}:${i + 1}`)) e.where.push(`${name}:${i + 1}`);
        hits.set(k, e);
      }
    }
  }
  return hits;
}

export function scanPaths(paths) {
  const out = [];
  for (const [sev, re, title, why, fix, keep] of PATH_RULES) {
    const m = paths.filter(p => re.test(p) && (!keep || keep(p)));
    if (m.length) out.push(F(sev, title, why, fix, m.slice(0, 30)));
  }
  return out;
}

export const hitsToFindings = hits => [...hits.values()].map(({ rule: r, sev, soft, where, snippet, bundle }) =>
  Object.assign(F(sev, r[2] + (soft && sev !== r[0] ? ' (fichiers de test ou de doc)' : ''), r[3], r[4], where), { rule: r[2], ...(snippet ? { snippet } : {}), ...(bundle ? { bundle: true, agent: 'Bundle d\'app (code minifié, position approximative)' } : {}) }));

// Règles propres aux workflows GitHub Actions (.github/workflows/*.yml)
export const WORKFLOW_RULES = [
  ['high', /\bpull_request_target\b/, 'Workflow pull_request_target', 'Ce déclencheur exécute le workflow avec les secrets du dépôt, même pour une contribution externe. Avec un checkout du code proposé, n\'importe qui peut voler les secrets.', 'Utiliser pull_request, ou ne jamais faire de checkout du code de la PR dans ce workflow.'],
  ['high', /\$\{\{\s*github\.event\.(issue|pull_request|comment|review|head_commit|discussion)\.[\w.]*(title|body|message|name|ref|label)[\w.]*\s*\}\}/, 'Injection dans un workflow', 'Un titre ou un commentaire écrit par n\'importe qui est inséré dans une commande : un attaquant peut exécuter ce qu\'il veut avec les secrets du dépôt.', 'Passer la valeur par une variable d\'environnement (env: TITLE: ${{ ... }}) et utiliser "$TITLE".', l => !/^\s*-?\s*(?!run\b)[\w-]+\s*:\s*["']?\$\{\{/.test(l) && !/^\s*-?\s*if\s*:/.test(l)],
  ['med', /permissions:\s*write-all/, 'Workflow avec tous les droits', 'Si le workflow est compromis, l\'attaquant peut tout modifier dans le dépôt.', 'Déclarer uniquement les permissions nécessaires (contents: read par défaut).'],
  ['low', /uses:\s*(?!actions\/|github\/|\.\/)[\w.-]+\/[\w.\/-]+@(?![0-9a-f]{40}\b)/, 'Action tierce non épinglée', 'Si l\'auteur de cette action est piraté, le code modifié s\'exécutera dans ton dépôt avec ses secrets.', 'Épingler l\'action sur une empreinte de commit complète (@a1b2c3…).'],
];

export function scanWorkflow(text, name, hits = new Map()) {
  String(text).split(/\r?\n/).forEach((line, i) => {
    for (const r of WORKFLOW_RULES) {
      if (!r[1].test(line.slice(0, 2000)) || (r[5] && !r[5](line))) continue;
      const k = r[2] + '|' + r[0];
      const e = hits.get(k) || { rule: r, sev: r[0], soft: false, where: [] };
      if (!e.snippet) e.snippet = [`${i + 1} ${mask(line)}`];
      if (e.where.length < 30) e.where.push(`${name}:${i + 1}`);
      hits.set(k, e);
    }
  });
  return hits;
}

// Règles apprises par l'entraînement (memory/learned-rules.json) : chargées seulement si approuvées.
try {
  const fs = await import('node:fs');
  const learned = JSON.parse(fs.readFileSync(new URL('../memory/learned-rules.json', import.meta.url), 'utf8'));
  for (const r of learned.rules || []) {
    if (!r.approved) continue;
    try { RULES.push([r.sev, new RegExp(r.pattern, r.flags || ''), r.title, r.why, r.fix]); } catch { /* motif invalide : ignoré */ }
  }
} catch { /* pas encore de règles apprises */ }
