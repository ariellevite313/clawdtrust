// Agents d'analyse spécialisés, 100 % locaux (aucune API externe).
// Chacun a son domaine et sa façon de lire le code sur plusieurs lignes, là où une règle simple ne suffit pas.
//   Agent Accès     : routes sensibles sans authentification, objets lus sans vérifier le propriétaire (IDOR)
//   Agent Logique   : prix, montants, quantités ou rôles fournis par le client
//   Agent Jeu       : triche (valeurs du joueur acceptées par le serveur), RPC sans contrôle, achats non vérifiés
//   Agent Mémoire   : le modèle appris par ClawdTrust (memory/model.json) repère les lignes suspectes
import { F } from './report.js';
import { mask } from './knowledge.js';
import { predict, loadModel, CATEGORY_NAMES } from './ml.js';
import { SANITIZE } from './taint.js';

const at = (path, i) => `${path}:${i + 1}`;
const snip = (lines, i, before = 1, after = 2) => lines.slice(Math.max(0, i - before), i + after + 1).map((l, j) => `${Math.max(1, i - before + 1) + j} ${mask(l)}`);
const isCode = p => /\.(js|mjs|cjs|jsx|ts|tsx|py|php|rb|java|kt|cs|go|rs|lua|luau|gd|cpp|cc|c|h|hpp|sol|move|swift|dart)$/i.test(p);

/* ---------------- Agent Accès ---------------- */
const AUTH_WORDS = /\b(auth\w*|requireAuth|isAuthenticated|ensureAuth\w*|verify\w*Token|checkAuth|protect(ed)?|passport\.authenticate|jwt\w*|login_required|permission_required|IsAuthenticated|guard\w*|isAdmin|requireAdmin|authorize|Authorize|PreAuthorize|Secured|RolesAllowed|session|requireUser|withAuth|clerk|supabase\.auth|currentUser|current_user)\b/i;
const SENSITIVE_ROUTE = /["'`](\/[^"'`]*(admin|user|account|profile|order|payment|invoice|settings|delete|remove|update|upload|export|internal|manage|dashboard|wallet|withdraw|transfer|billing)[^"'`]*)["'`]/i;
const CRITICAL_ROUTE = /admin|delete|remove|withdraw|transfer|internal|manage|payout|refund|role|permission|superuser|sudo/i;
const ROUTE_DEF = /\b(app|router|server|api|route|r)\.(get|post|put|patch|delete|all)\s*\(/;
const PY_ROUTE = /@(app|bp|blueprint|router|api)\.(route|get|post|put|patch|delete)\s*\(/;

function agentAcces(path, lines, out) {
  lines.forEach((l, i) => {
    const route = l.match(SENSITIVE_ROUTE);
    if (!route) return;
    if (ROUTE_DEF.test(l)) {
      // le middleware d'authentification peut aussi être posé globalement (router.use(auth))
      const global = lines.slice(0, i).some(x => /\.(use)\s*\(\s*[^)]*\b(auth\w*|protect|requireAuth|verify\w*Token|passport|jwt\w*|ensureAuth\w*|isAuthenticated)\b/i.test(x));
      const body = lines.slice(i, i + 12).join('\n');
      if (!AUTH_WORDS.test(l) && !global && !/req\.(user|session|auth)\b|ctx\.state\.user/.test(body))
        out.push(Object.assign(F(CRITICAL_ROUTE.test(route[1]) ? 'high' : 'low', 'Route sensible sans authentification visible', `La route « ${route[1]} » ne passe par aucun contrôle de connexion repérable (middleware, req.user…).`, 'Ajouter un middleware d\'authentification sur cette route (et d\'autorisation si elle est réservée aux administrateurs).', [at(path, i)]), { agent: 'Agent Accès',  snippet: snip(lines, i, 0, 3), rule: 'Route sensible sans authentification visible' }));
    } else if (PY_ROUTE.test(l)) {
      const deco = lines.slice(Math.max(0, i - 3), i + 4).join('\n');
      if (!AUTH_WORDS.test(deco) && !/current_user|request\.user|g\.user/.test(lines.slice(i, i + 12).join('\n')))
        out.push(Object.assign(F(CRITICAL_ROUTE.test(route[1]) ? 'high' : 'low', 'Route sensible sans authentification visible', `La route « ${route[1]} » n'a pas de décorateur de connexion (@login_required…).`, 'Ajouter @login_required (ou l\'équivalent de ton framework) et vérifier les droits.', [at(path, i)]), { agent: 'Agent Accès',  snippet: snip(lines, i, 1, 3), rule: 'Route sensible sans authentification visible' }));
    }
  });
  // IDOR : objet chargé avec l'identifiant de l'URL, sans lien avec l'utilisateur connecté
  lines.forEach((l, i) => {
    if (/\b(Product|Article|Post|Category|Page|Tag|Plan|Price|Country|Currency|Faq|Blog)\w*\.(findById|findOne|findByPk|find)\b/.test(l) || /\breq\.body\b/.test(l) && !/\breq\.(params|query)\b/.test(l)) return;
    if (!/\b(findById|findByPk|findOne|findUnique|findFirst|findOneBy|get_object_or_404|objects\.get|query\.get|Find|FindAsync|getById|get_by_id)\s*\([^)]*(\breq\.(params|query|body)|\bparams[.[]|\brequest\.(args|GET)|\bkwargs\[|\$_GET|\[FromRoute\])/.test(l) && !/\b(findById|findByPk|objects\.get|get_object_or_404)\s*\(\s*(id|pk|\w+_id|\w+Id)\s*[),]/.test(l)) return;
    const ctx = lines.slice(Math.max(0, i - 2), i + 8).join('\n');
    if (/\b(user_?id|userId|owner\w*|req\.user|request\.user|current_user|currentUser|session\.user|tenant\w*|accountId|account_id|author\w*)\b/.test(ctx)) return;
    out.push(Object.assign(F('med', 'Objet lu par son identifiant sans vérifier le propriétaire (IDOR)', 'Un client peut changer l\'identifiant dans l\'URL et consulter les données d\'un autre client (factures, commandes, profils). C\'est la faille n° 1 des API.', 'Charger l\'objet AVEC l\'utilisateur connecté (where: { id, userId: req.user.id }) ou vérifier ensuite qu\'il lui appartient.', [at(path, i)]), { agent: 'Agent Accès',  snippet: snip(lines, i), rule: 'Objet lu par son identifiant sans vérifier le propriétaire (IDOR)' }));
  });
}

/* ---------------- Hasard prévisible pour un secret ---------------- */
function agentHasard(path, lines, out) {
  lines.forEach((l, i) => {
    if (!/\b(random\.(choice|choices|randint|randrange|random|sample)\s*\(|new Random\s*\(|Random\(\)\.next|mt_rand\s*\(|\brand\s*\(|Math\.random\s*\(|math\/rand|rand\.Intn?\()/.test(l)) return;
    const ctx = lines.slice(Math.max(0, i - 4), i + 4).join('\n');
    if (!/\b\w*(token|otp|password|passwd|secret|reset|api_?key|apikey|nonce|salt|session|verification|code)\w*\b/i.test(ctx) || /SecureRandom|secrets\.|crypto\.|random_bytes|RandomNumberGenerator/.test(l)) return;
    out.push(Object.assign(F('med', 'Hasard faible pour un secret', 'Ces fonctions sont prévisibles : un attaquant peut deviner les jetons ou codes générés.', 'Utiliser un générateur cryptographique : secrets (Python), SecureRandom (Java), crypto.randomBytes (Node), RandomNumberGenerator (C#).', [at(path, i)]), { agent: 'Agent Logique', snippet: snip(lines, i) }));
  });
}

/* ---------------- Mot de passe haché trop vite (MD5, SHA) ---------------- */
function agentHachage(path, lines, out) {
  lines.forEach((l, i) => {
    if (!/\b(hashlib\.(md5|sha1|sha224|sha256|sha512)|createHash\(\s*['"](md5|sha1|sha256|sha512)['"]|MessageDigest\.getInstance\(\s*"(MD5|SHA-?1|SHA-?256)"|\b(md5|sha1)\s*\(|SHA256\.Create|MD5\.Create|sha256\.Sum256|md5\.Sum)/i.test(l)) return;
    const ctx = lines.slice(Math.max(0, i - 4), i + 3).join('\n');
    if (!/\b\w*(password|passwd|pwd|pass_hash|mot_?de_?passe|credential)\w*\b/i.test(ctx) || /bcrypt|argon2|scrypt|pbkdf2|PBKDF2|password_hash\(|make_password|hmac/i.test(ctx)) return;
    out.push(Object.assign(F('high', 'Mot de passe haché sans sel ni lenteur', 'MD5/SHA seuls se cassent en quelques secondes avec des tables précalculées.', 'Utiliser bcrypt, scrypt ou Argon2id.', [at(path, i)]), { agent: 'Agent Logique', snippet: snip(lines, i) }));
  });
}

/* ---------------- Agent Logique ---------------- */
function agentLogique(path, lines, out) {
  lines.forEach((l, i) => {
    const d = l.match(/\{([^}]*)\}\s*=\s*(req\.body|request\.(json|form|data)|ctx\.request\.body|await\s+req\.json\(\))/);
    if (!d) return;
    const fld = d[1].split(',').map(x => x.split(':')[0].trim()).find(x => /^(price|amount|total|unit_?[Pp]rice|unitAmount|discount|cost|fee)$/i.test(x));
    if (!fld) return;
    const used = lines.slice(i, i + 15).some(x => new RegExp(`\\b(unit_amount|amount|price|total)\\s*:\\s*${fld}\\b|charge|checkout|payment|stripe|paypal`, 'i').test(x) && new RegExp(`\\b${fld}\\b`).test(x));
    if (!used) return;
    out.push(Object.assign(F('high', `Le client fixe lui-même « ${fld} »`, 'Le prix ou le montant vient de la requête : un client peut payer 0,01 ou un montant négatif en modifiant la requête.', 'Recalculer le prix côté serveur à partir de la base (identifiant du produit + quantité), et refuser les valeurs négatives.', [at(path, i)]), { agent: 'Agent Logique', snippet: snip(lines, i), rule: 'Montant fourni par le client' }));
  });
  lines.forEach((l, i) => {
    const m = l.match(/\b(req\.body|request\.(json|form|data|get_json\(\))|\$_POST|ctx\.request\.body|\$request->input\(\s*)\s*(\.|\[\s*["']|["'])(price|amount|total|unit_?price|discount|cost|fee|balance|credit|role|is_?admin|isAdmin|permissions?|plan|tier|score|points|coins|gold|gems|xp|level|wins|kills|currency|credits|rank)\b/i);
    if (!m) return;
    const field = m[4].toLowerCase();
    const money = /price|amount|total|discount|cost|fee|balance|credit/.test(field);
    if (/score|points|coins|gold|gems|xp|level|wins|kills|currency|rank/.test(field)) {
      out.push(Object.assign(F('high', `Le serveur accepte le « ${m[4]} » envoyé par le joueur`, 'Le score ou la ressource vient directement de la requête : un tricheur envoie 999999 et se place en tête du classement ou se donne des pièces.', 'Le serveur doit calculer le score à partir des actions de la partie (ou au minimum vérifier qu\'il est plausible : plafond, durée de partie, signature).', [at(path, i)]), { agent: 'Agent Jeu', snippet: snip(lines, i), rule: 'Le serveur accepte le score envoyé par le joueur' }));
      return;
    }
    out.push(Object.assign(F(money ? 'high' : 'high', money ? `Le client fixe lui-même « ${m[4]} »` : `Le client peut choisir son propre « ${m[4]} »`, money ? 'Le prix ou le montant vient de la requête : un client peut payer 0,01 ou un montant négatif en modifiant la requête.' : 'Le rôle ou les droits viennent de la requête : un client peut se donner les droits administrateur.', money ? 'Recalculer le prix côté serveur à partir de la base de données (identifiant du produit + quantité), et refuser les valeurs négatives.' : 'Ne jamais lire le rôle depuis la requête : le déterminer côté serveur à partir de l\'utilisateur connecté.', [at(path, i)]), { agent: 'Agent Logique',  snippet: snip(lines, i), rule: money ? 'Montant fourni par le client' : 'Rôle fourni par le client' }));
  });
  lines.forEach((l, i) => {
    if (!/\b(quantity|qty|amount|count)\b\s*=\s*.*\b(req\.body|request\.(json|form)|\$_POST|body)\b/.test(l)) return;
    if (/(>|>=|<|<=)\s*0|Math\.max|min_value|positive|unsigned|> 0|\bmin\(/.test(lines.slice(i, i + 6).join('\n'))) return;
    out.push(Object.assign(F('med', 'Quantité sans contrôle de signe', 'Une quantité négative peut transformer un achat en remboursement ou créer du stock / de la monnaie.', 'Vérifier que la quantité est un entier strictement positif et plafonné.', [at(path, i)]), { agent: 'Agent Logique',  snippet: snip(lines, i), rule: 'Quantité sans contrôle de signe' }));
  });
}

/* ---------------- Agent Jeu & triche ---------------- */
const GAME_VALUE = /\b(position|pos|health|hp|mana|score|coins?|gold|gems?|cash|money|currency|xp|exp|level|damage|ammo|speed|kills|points|inventory|items?|sante|santé|vie|pv|or|argent|pieces|pièces|degats|dégâts|vitesse|niveau|munitions|inventaire|diamants)\b/i;
function agentJeu(path, lines, out, ctx) {
  // 1. RPC réseau (Unity Mirror / Netcode / Unreal / Godot) : valeur du client appliquée telle quelle
  lines.forEach((l, i) => {
    const sig = l.match(/(?:void|func|function|def)\s+(Cmd\w+|\w+ServerRpc|Server\w+_Implementation|rpc_\w+|\w+_server)\s*\(([^)]*)\)/) ||
      ((/\[(Command|ServerRpc|PunRPC|Rpc)\b|@rpc|UFUNCTION\s*\(\s*Server/.test(lines[i - 1] || '') || /@rpc/.test(l)) && l.match(/(?:void|func|function|def)\s+(\w+)\s*\(([^)]*)\)/));
    if (!sig) return;
    const params = sig[2].split(',').map(p => p.trim().split(/[\s:]+/).filter(Boolean)).map(p => p[p.length - 1] === p[0] && p.length > 1 ? p[1] : p[p.length - 1]).filter(x => /^[A-Za-z_]\w*$/.test(x || ''));
    if (!params.length) return;
    const body = lines.slice(i + 1, i + 20);
    const validated = body.some(b => /\b(Clamp|clamp|Mathf\.Clamp|Validate|validate|IsValid|Distance|distance|max|min|if\s*\(.*(>|<))/.test(b));
    body.forEach((b, k) => {
      const p = params.find(pp => new RegExp(`\\b${pp}\\b`).test(b));
      if (p && GAME_VALUE.test(b) && /(\+|-)?=(?!=)/.test(b) && !validated)
        out.push(Object.assign(F('high', 'Le serveur applique une valeur envoyée par le joueur (triche possible)', `La fonction réseau « ${sig[1]} » reçoit « ${p} » du client et l'applique sans contrôle : un tricheur peut se téléporter, se soigner, ou se donner des pièces.`, 'Le serveur doit décider : recalculer la valeur lui-même, ou vérifier qu\'elle est plausible (distance max parcourue, montant autorisé, cooldown).', [at(path, i + 1 + k)]), { agent: 'Agent Jeu',  snippet: snip(lines, i + 1 + k, k + 1, 1), rule: 'Le serveur applique une valeur envoyée par le joueur (triche possible)' }));
    });
  });
  // 2. Roblox : RemoteEvent qui crédite un montant choisi par le joueur
  lines.forEach((l, i) => {
    const m = l.match(/OnServerEvent:Connect\(\s*function\s*\(\s*\w+\s*,\s*([^)]*)\)/);
    if (!m) return;
    const args = m[1].split(',').map(x => x.trim()).filter(Boolean);
    lines.slice(i + 1, i + 25).forEach((b, k) => {
      const a = args.find(x => new RegExp(`\\b${x}\\b`).test(b));
      if (a && /\.Value\s*=|\.Value\s*\+=|leaderstats|Coins|Cash|Gold|Points|Money|TakeDamage|\.Health\s*=|WalkSpeed|JumpPower|CFrame\s*=/.test(b) && !/(math\.clamp|tonumber\(.*\)\s*and|if\s+.*[<>])/.test(lines.slice(i, i + 1 + k).join('\n')))
        out.push(Object.assign(F('high', 'Le serveur Roblox fait confiance au montant envoyé par le joueur', `« ${a} » vient de FireServer (donc du joueur) et modifie directement ses statistiques. Un exploit peut envoyer 999999.`, 'Ne jamais accepter de montant du client : le serveur calcule la récompense lui-même, et vérifie le type et les limites de chaque argument.', [at(path, i + 1 + k)]), { agent: 'Agent Jeu',  snippet: snip(lines, i + 1 + k, k + 1, 0), rule: 'Le serveur Roblox fait confiance au montant envoyé par le joueur' }));
    });
  });
  // 3. Achats intégrés sans validation du reçu côté serveur (au niveau du fichier)
  const all = lines.join('\n');
  if (/\b(ProcessPurchase|onPurchasesUpdated|purchaseUpdated|PurchaseSucceeded|ProcessReceipt)\b/.test(all) && !/receipt|Receipt|validat|Validat|verify|Verify|CrossPlatformValidator|server/i.test(all.replace(/ProcessReceipt/g, ''))) {
    const i = lines.findIndex(x => /ProcessPurchase|onPurchasesUpdated|purchaseUpdated|PurchaseSucceeded|ProcessReceipt/.test(x));
    out.push(Object.assign(F('high', 'Achat intégré accordé sans vérification du reçu', 'L\'achat est validé dans le jeu sans contrôle du reçu par un serveur : des outils de triche simulent un achat réussi et débloquent le contenu payant gratuitement.', 'Envoyer le reçu à ton serveur, qui le vérifie auprès de Google Play / App Store / Steam avant d\'accorder l\'objet.', [at(path, i)]), { agent: 'Agent Jeu',  snippet: snip(lines, i), rule: 'Achat intégré accordé sans vérification du reçu' }));
  }
  // 4. Monnaie stockée sur l'appareil du joueur
  lines.forEach((l, i) => {
    if (/PlayerPrefs\.Set(Int|Float|String)\s*\(\s*["'][^"']*(coin|gold|gem|money|cash|currency|premium|vip|diamond|credit|unlock)/i.test(l) || (/\b(localStorage\.setItem|SharedPreferences|ConfigFile|user:\/\/)/.test(l) && /coin|gold|gem|money|cash|currency|premium|diamond/i.test(l)))
      out.push(Object.assign(F('med', 'Monnaie ou achats stockés sur l\'appareil du joueur', 'Ces valeurs se modifient en quelques secondes avec un éditeur de sauvegarde : pièces illimitées, contenu premium débloqué.', 'Stocker la monnaie et les achats sur un serveur ; sur l\'appareil, au minimum chiffrer et signer la sauvegarde (HMAC).', [at(path, i)]), { agent: 'Agent Jeu',  snippet: snip(lines, i, 0, 1), rule: 'Monnaie ou achats stockés sur l\'appareil du joueur' }));
  });
  ctx.game = ctx.game || /\b(UnityEngine|MonoBehaviour|Godot|extends Node|game\.Players|Roblox|UE_LOG|UCLASS|AActor|Phaser|PIXI|three\.js|Mirror|NetworkBehaviour|Photon|PlayFab)\b/.test(all);
}

/* ---------------- Agent Fichiers & objets ---------------- */
function agentFichiers(path, lines, out) {
  const all = lines.join('\n');
  // Zip Slip : chemin de destination construit avec le nom d'une entrée d'archive ou d'un fichier envoyé
  lines.forEach((l, i) => {
    const m = l.match(/(path\.(?:join|resolve)|os\.path\.join|Paths\.get|new File|filepath\.Join|Path\.Combine)\s*\([^)]*\b(entry|zipEntry|ze|header|member|item|file|upload)\.(path|fileName|entryName|getName\(\)|name|Name|filename|originalname|FileName)\b/);
    if (!m || /basename|sanitize|secure_filename|GetFileName\(/.test(l)) return;
    const next = lines.slice(i, i + 6).join('\n');
    if (/startsWith|startswith|StartsWith|is_relative_to|commonpath|realpath|normalize\([^)]*\)\s*\.startsWith|getCanonicalPath/.test(next)) return;
    const lib = /yauzl|adm-zip|unzipper|tar-stream/.exec(all)?.[0];
    const guarded = lib === 'yauzl'; // yauzl refuse par défaut les noms contenant « .. » ou absolus
    out.push(Object.assign(F(guarded ? 'low' : 'high', 'Chemin construit avec un nom de fichier externe (Zip Slip)', `Le nom d'une entrée d'archive ou d'un fichier envoyé est utilisé tel quel : avec « ../../ » il permet d'écrire n'importe où sur le serveur (faille « Zip Slip » révélée en 2018 dans des milliers de projets).${guarded ? ' Ici la bibliothèque yauzl rejette déjà ces noms par défaut : risque réduit, mais une vérification explicite reste recommandée.' : ''}`, 'Ne garder que le nom de base (basename), puis vérifier que le chemin final reste dans le dossier de destination (startsWith après résolution).', [at(path, i)]), { agent: 'Agent Fichiers', snippet: snip(lines, i), rule: 'Chemin construit avec un nom de fichier externe (Zip Slip)' }));
  });
  // Hasard prévisible utilisé pour un secret (jeton, identifiant de session, « se souvenir de moi »…)
  lines.forEach((l, i) => {
    if (!/new\s+(java\.util\.)?Random\s*\(|\bMath\.random\s*\(|(?<![\w.])random\.(random|randint|choice|getrandbits)\s*\(|\bnew\s+System\.Random\s*\(|\bmt_rand\s*\(|\brand\s*\(\s*\)/.test(l)) return;
    const ctx = lines.slice(Math.max(0, i - 1), i + 4).join('\n');
    // le résultat doit servir à un secret : variable ou champ dont le nom l'indique
    if (!/\b\w*(token|sessionid|session_id|rememberme|remember_me|password|passwd|secret|apikey|api_key|otp|nonce|salt|csrf|resetcode|reset_code|verificationcode|activationcode|invitecode|vouchercode|couponcode)\w*\s*(=|:|\+=)|setValue\s*\(|new\s+(javax\.servlet\.http\.)?Cookie\s*\(/i.test(ctx) || /SecureRandom|secrets\.|crypto\.|randomBytes|getRandomValues|RandomNumberGenerator/.test(ctx)) return;
    out.push(Object.assign(F('high', 'Hasard prévisible utilisé pour un secret', 'Un générateur aléatoire non cryptographique (Random, Math.random, random…) sert à produire un jeton ou un secret : un attaquant peut prédire les valeurs suivantes.', 'Utiliser SecureRandom (Java), crypto.randomBytes (Node), secrets (Python), random_bytes (PHP).', [at(path, i)]), { agent: 'Agent Fichiers', snippet: snip(lines, i, 1, 3), rule: 'Hasard prévisible utilisé pour un secret' }));
  });
  // Cookie créé sans être marqué Secure
  const ck = lines.findIndex(l => /new\s+(javax\.servlet\.http\.|jakarta\.servlet\.http\.)?Cookie\s*\(/.test(l));
  if (ck >= 0 && !/\.setSecure\s*\(\s*true\s*\)/.test(all) && !/\.setSecure\s*\(\s*false/.test(all))
    out.push(Object.assign(F('med', 'Cookie sans attribut Secure / HttpOnly', 'Le cookie est créé sans setSecure(true) : il peut être envoyé sur une connexion non chiffrée et intercepté.', 'Appeler setSecure(true) et setHttpOnly(true) avant addCookie().', [at(path, ck)]), { agent: 'Agent Fichiers', snippet: snip(lines, ck), rule: 'Cookie sans attribut Secure / HttpOnly' }));

  // XXE : analyseur XML Java / .NET créé sans désactiver les entités externes
  const xml = lines.findIndex(l => /(DocumentBuilderFactory|SAXParserFactory|XMLInputFactory|TransformerFactory|SAXBuilder|XMLReaderFactory)\.(newInstance|createXMLReader)\s*\(|new SAXBuilder\(|new XmlDocument\(\)/.test(l));
  if (xml >= 0 && !/disallow-doctype-decl|FEATURE_SECURE_PROCESSING|SUPPORT_DTD|IS_SUPPORTING_EXTERNAL_ENTITIES|ACCESS_EXTERNAL_DTD|external-general-entities|XmlResolver\s*=\s*null|DtdProcessing\.Prohibit/.test(all))
    out.push(Object.assign(F('high', 'XXE : entités XML externes activées', 'L\'analyseur XML est créé avec sa configuration par défaut, qui accepte les entités externes en Java : un document piégé peut lire des fichiers du serveur ou appeler le réseau interne.', 'Activer setFeature("http://apache.org/xml/features/disallow-doctype-decl", true) (ou XMLConstants.FEATURE_SECURE_PROCESSING).', [at(path, xml)]), { agent: 'Agent Fichiers', snippet: snip(lines, xml), rule: 'XXE : entités XML externes activées' }));
  // Fusion récursive maison sans protection contre __proto__
  if (/\.(js|mjs|cjs|ts|jsx|tsx)$/.test(path)) for (const fn of parseFile(path, all).functions) {
    const body = lines.slice(fn.start, fn.end + 1).join('\n');
    const loop = body.match(/for\s*\(\s*(?:const|let|var)\s+(\w+)\s+in\s+(\w+)/);
    // copie d'un objet VERS un autre (cible[clé] = source[clé]), pas une modification sur place
    const copy = loop && body.match(new RegExp(`(\\w+)\\[${loop[1]}\\]\\s*=\\s*[^;\\n]*?\\b(\\w+)\\[${loop[1]}\\]`));
    if (!loop || !copy || copy[1] === copy[2] || !new RegExp(`(?<!new\\s+)\\b${fn.name}\\s*\\([^)]*\\[${loop[1]}\\]`).test(body.split('\n').slice(1).join('\n'))) continue;
    if (/__proto__|constructor|prototype|hasOwnProperty|hasOwn|Object\.create\(null\)/.test(body)) continue;
    out.push(Object.assign(F('high', 'Fusion récursive sans protection (pollution de prototype)', `« ${fn.name} » copie récursivement toutes les clés d'un objet. Si cet objet vient de l'utilisateur, la clé « __proto__ » modifie tous les objets de l'application.`, 'Ignorer les clés __proto__, constructor et prototype, et ne copier que les propriétés propres (Object.hasOwn).', [at(path, fn.start)]), { agent: 'Agent Fichiers', snippet: snip(lines, fn.start, 0, 4), rule: 'Fusion récursive sans protection (pollution de prototype)' }));
  }
}

/* ---------------- Agent Contrats (Solidity) ---------------- */
import { parseFile } from './parse.js';
function agentContrats(path, lines, out) {
  if (!/\.sol$/i.test(path)) return;
  for (const fn of parseFile(path, lines.join('\n')).functions) {
    const guarded = /only\w*|initializer|auth\b|requiresAuth/.test(fn.modifiers || '') || /require\s*\(\s*msg\.sender\s*==|_checkOwner|if\s*\(\s*msg\.sender\s*!=/.test(lines.slice(fn.start, fn.start + 4).join('\n'));
    const pub = /public|external/.test(fn.modifiers || '');
    if (pub && !guarded && /^(init\w*|initialize|initWallet|setOwner|changeOwner|transferOwnership|setAdmin|kill|destroy)$/i.test(fn.name) && /\b(owner|owners|admin)\s*=|selfdestruct/.test(lines.slice(fn.start, fn.end + 1).join('\n')))
      out.push(Object.assign(F('crit', 'Fonction de propriétaire appelable par n\'importe qui', `« ${fn.name} » change le propriétaire ou détruit le contrat sans vérifier qui l'appelle. C'est exactement la faille du portefeuille Parity (2017) : un inconnu est devenu propriétaire puis a bloqué environ 500 000 ETH.`, 'Ajouter onlyOwner (ou le modificateur initializer d\'OpenZeppelin, appelé une seule fois au déploiement).', [at(path, fn.start)]), { agent: 'Agent Contrats', snippet: snip(lines, fn.start, 0, 3), rule: 'Fonction de propriétaire appelable par n\'importe qui' }));
    const whole = lines.slice(fn.start, fn.end + 1).join('\n');
    if (pub && !guarded && /\b(delegatecall|selfdestruct)\b/.test(whole)) {
      const k = lines.slice(fn.start, fn.end + 1).findIndex(l => /\b(delegatecall|selfdestruct)\b/.test(l));
      out.push(Object.assign(F('crit', 'delegatecall ou selfdestruct appelable par n\'importe qui', `« ${fn.name} » exécute du code arbitraire avec les droits du contrat (ou le détruit) sans vérifier qui l'appelle : n'importe qui peut vider ou casser le contrat.`, 'Restreindre la fonction (onlyOwner / rôle) et limiter les adresses cibles à une liste blanche.', [at(path, fn.start + Math.max(0, k))]), { agent: 'Agent Contrats', snippet: snip(lines, fn.start + Math.max(0, k)) }));
    }
    if (/nonReentrant|onlyOwner/.test(fn.modifiers || '')) continue;
    const body = lines.slice(fn.start, fn.end + 1);
    const call = body.findIndex(l => /\.call\s*\{\s*value\s*:|\.call\.value\s*\(/.test(l));
    if (call < 0) continue;
    const after = body.slice(call + 1).findIndex(l => /^\s*[\w.]+(\[[^\]]+\])+\s*(=|-=|\+=)|^\s*(balances?|deposits?|credits?|shares|amounts?|claimed|withdrawn)\w*\s*(=|-=|\+=)/i.test(l));
    if (after < 0) continue;
    const i = fn.start + call;
    out.push(Object.assign(F('high', 'Réentrance possible', `Dans « ${fn.name} », l'argent est envoyé (ligne ${i + 1}) AVANT la mise à jour du solde (ligne ${i + 2 + after}). Un contrat malveillant peut rappeler la fonction pendant l'envoi et retirer plusieurs fois (attaque de type The DAO).`, 'Mettre à jour l\'état AVANT l\'appel externe (Checks-Effects-Interactions) et ajouter le modificateur nonReentrant (OpenZeppelin ReentrancyGuard).', [at(path, i)]), { agent: 'Agent Contrats', snippet: snip(lines, i, 1, after + 1), rule: 'Réentrance possible' }));
  }
}

/* ---------------- Agent Mémoire (modèle appris) ---------------- */
function agentMemoire(path, lines, out, ctx, flagged) {
  const model = loadModel();
  if (!model.trainedOn) return;
  lines.forEach((l, i) => {
    if (ctx.mlBudget <= 0 || l.trim().length < 12 || l.length > 400 || /^\s*(\/\/|#|\*|--|\/\*)/.test(l)) return;
    // Une faille se trouve dans une instruction qui manipule des données, pas dans une déclaration
    if (/^\s*(constructor|class|function|def|func|public|private|protected|static|async|export|import|from|return\s*;|super\(|else|try|catch|finally|\}|\{)/.test(l)) return;
    if (!/[=(]/.test(l) || !/["'`]|\b(req|request|params|query|body|input|args|player|\$_)/.test(l)) return;
    // forme sûre déjà reconnaissable : valeur nettoyée, requête paramétrée, arguments séparés
    if (SANITIZE.test(l) || /\$\d|%s|\?\s*["'`]|\[\s*["'`][\w-]+["'`]\s*,|execFile|literal_eval|json\.loads|textContent|bind_param|path\.join\([^)]*basename/.test(l)) return;
    if (flagged.has(`${path}:${i + 1}`)) return;
    const pr = predict(model, l);
    if (!pr || pr.label === 'sure' || pr.p < 0.985 || pr.pVuln < 0.985) return;
    ctx.mlBudget--;
    out.push(Object.assign(F('low', `Ligne suspecte (apprise) : ${CATEGORY_NAMES[pr.label] || pr.label}`, `Le modèle de ClawdTrust reconnaît dans cette ligne la forme d'une faille de type « ${CATEGORY_NAMES[pr.label] || pr.label} » (${Math.round(pr.p * 100)} % de ressemblance). Aucune règle précise ne l'a confirmée : c'est une piste à vérifier.`, 'Relire cette ligne : d\'où vient la donnée, est-elle contrôlée ?', [at(path, i)]), { agent: 'Agent Mémoire',  snippet: snip(lines, i, 1, 1), rule: `Ligne suspecte (apprise) : ${pr.label}`, tentative: true }));
  });
}

/** Lance tous les agents sur un fichier. `flagged` : emplacements déjà signalés (évite les doublons). */
export function runAgents(path, text, ctx = {}, flagged = new Set()) {
  if (!isCode(path) || /(^|\/)(tests?|__tests__|spec|examples?|docs?|fixtures?|mocks?)\/|(^|\/)(tests?|test_\w+|\w+_test)\.(js|ts|py|go)$|\.(test|spec)\.[a-z]+$/i.test(path)) return [];
  const lines = String(text).split(/\r?\n/).slice(0, 20_000);
  const out = [];
  ctx.mlBudget ??= 15;
  for (const agent of [agentAcces, agentLogique, agentHasard, agentHachage, agentJeu, agentContrats, agentFichiers]) {
    try { agent(path, lines, out, ctx); } catch { /* un agent qui échoue n'arrête pas les autres */ }
  }
  out.forEach(f => f.where?.forEach(w => flagged.add(w)));
  try { agentMemoire(path, lines, out, ctx, flagged); } catch { /* modèle indisponible */ }
  return out;
}

/** Score de ressemblance du modèle appris pour une alerte existante (sert d'indice de confiance). */
export function modelConfidence(f) {
  const model = loadModel();
  if (!model.trainedOn || !f.snippet?.length) return null;
  // pour un flux, la ligne qui compte est la dernière : celle de la fonction dangereuse
  const line = f.flow ? (f.snippet[f.snippet.length - 1] || '').replace(/^→ \S+:\d+ |^\d+ /, '')
    : (f.snippet.find(s => f.where?.[0] && s.startsWith(f.where[0].split(':').pop() + ' ')) || f.snippet[Math.floor(f.snippet.length / 2)] || '').replace(/^\d+ /, '');
  const pr = predict(model, line);
  return pr ? Math.round(pr.pVuln * 100) : null;
}
