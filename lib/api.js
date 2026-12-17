// Analyse passive d'une API web (REST ou GraphQL) et de sa documentation OpenAPI/Swagger.
import { F, finalize } from './report.js';
import { safeFetch, parseUrl, budget, pool } from './net.js';
import { UserError } from './errors.js';

const EVIL = 'https://evil.clawdtrust-test.com';

/** Évalue la réponse CORS à une origine étrangère. Pure : testable. */
export function evalCors(get, origin = EVIL) {
  const acao = get('access-control-allow-origin'), acac = /true/i.test(get('access-control-allow-credentials') || '');
  if (!acao) return null;
  if ((acao === origin || acao === 'null') && acac) return F('crit', 'CORS : n\'importe quel site peut lire les données des utilisateurs connectés', `L'API renvoie l'origine reçue (${acao}) et autorise les cookies. Un site piégé visité par un client peut lire ses données à sa place.`, 'Comparer l\'origine à une liste blanche stricte et ne jamais la recopier telle quelle.');
  if (acao === origin) return F('med', 'CORS : l\'API accepte toutes les origines', 'L\'origine envoyée est recopiée sans contrôle. Sans cookies c\'est moins grave, mais la configuration est fragile.', 'Lister explicitement les domaines autorisés.');
  if (acao === '*' && acac) return F('high', 'CORS : configuration incohérente', 'Joker * avec autorisation des cookies : un changement de serveur peut ouvrir l\'accès aux données privées.', 'Retirer Access-Control-Allow-Credentials ou remplacer * par une liste de domaines.');
  if (acao === '*') return F('low', 'CORS ouvert (*)', 'Acceptable pour une API publique sans authentification par cookie. À éviter pour une API privée.', 'Restreindre aux domaines de l\'entreprise si l\'API n\'est pas publique.');
  return F('ok', 'CORS restreint', `Seule l'origine ${acao} est autorisée.`, 'Rien à faire.');
}

const LEAK = /(Traceback \(most recent call last\)|\bat [\w$.<>]+ \([^)]*:\d+:\d+\)|Exception in thread|java\.lang\.\w+Exception|SQLSTATE\[|ORA-\d{5}|PG::\w+Error|MySqlException|Warning:\s.+ on line \d+|Fatal error:|Microsoft OLE DB|stack":\s*"|Whitelabel Error Page|DEBUG = True|Werkzeug Debugger)/;
export const leaksStack = body => LEAK.test(String(body).slice(0, 200_000));

/** Analyse d'un document OpenAPI 3 / Swagger 2. Pure : testable. */
export function analyzeSpec(spec) {
  const f = [], facts = [];
  if (!spec || typeof spec !== 'object' || !(spec.openapi || spec.swagger) || typeof spec.paths !== 'object') return { f, facts, valid: false };
  const ops = [];
  for (const [path, item] of Object.entries(spec.paths || {}))
    for (const [method, op] of Object.entries(item || {}))
      if (['get', 'post', 'put', 'patch', 'delete'].includes(method)) ops.push({ path, method: method.toUpperCase(), op: op || {} });
  facts.push(['Documentation', `${spec.openapi ? 'OpenAPI ' + spec.openapi : 'Swagger ' + spec.swagger} · ${ops.length} opérations`]);

  const schemes = spec.components?.securitySchemes || spec.securityDefinitions || {};
  const globalSec = Array.isArray(spec.security) && spec.security.length > 0;
  const open = ops.filter(o => !(Array.isArray(o.op.security) ? o.op.security.some(s => Object.keys(s).length) : globalSec));
  const openWrite = open.filter(o => o.method !== 'GET');
  if (!Object.keys(schemes).length) f.push(F('high', 'Aucune authentification déclarée', 'La documentation ne décrit aucun mécanisme de connexion (clé, OAuth, jeton). Soit l\'API est entièrement publique, soit la doc est incomplète.', 'Déclarer et appliquer une authentification (OAuth2, JWT, clé API) sur toutes les routes non publiques.'));
  if (openWrite.length) f.push(F('high', `${openWrite.length} opération(s) d'écriture sans authentification`, 'Ces routes permettent de créer, modifier ou supprimer des données sans être connecté, d\'après la documentation.', 'Exiger une authentification sur ces routes, ou confirmer qu\'elles sont volontairement publiques.', openWrite.slice(0, 15).map(o => `${o.method} ${o.path}`)));
  if (open.length - openWrite.length > 0) f.push(F('info', `${open.length - openWrite.length} lecture(s) sans authentification`, 'Normal pour des données publiques ; à vérifier si elles renvoient des données clients.', 'Vérifier chaque route : quelles données renvoie-t-elle sans connexion ?', open.filter(o => o.method === 'GET').slice(0, 15).map(o => `GET ${o.path}`)));

  for (const [name, s] of Object.entries(schemes)) {
    if (s?.type === 'apiKey' && s.in === 'query') f.push(F('med', `Clé API dans l'URL (${name})`, 'Une clé passée dans l\'URL se retrouve dans les journaux des serveurs, l\'historique des navigateurs et les outils d\'analyse.', 'Passer la clé dans un en-tête (Authorization ou X-API-Key).'));
    if ((s?.type === 'http' && /basic/i.test(s.scheme)) || s?.type === 'basic') f.push(F('low', `Authentification Basic (${name})`, 'Le mot de passe est renvoyé à chaque requête. Sans HTTPS strict, il circule en clair.', 'Préférer des jetons à durée limitée (OAuth2, JWT).'));
    if (s?.type === 'oauth2' && (s.flows?.implicit || s.flow === 'implicit')) f.push(F('med', 'Flux OAuth2 « implicit »', 'Ce flux est déconseillé : le jeton transite dans l\'URL et peut fuiter.', 'Utiliser le flux Authorization Code avec PKCE.'));
  }
  const servers = (spec.servers || []).map(s => s.url).concat(spec.host ? [`${(spec.schemes || ['https'])[0]}://${spec.host}`] : []);
  const plain = servers.filter(u => /^http:\/\//i.test(u) && !/localhost|127\.0\.0\.1/.test(u));
  if (plain.length) f.push(F('high', 'Serveur d\'API en http non chiffré', 'Les échanges (jetons, données) circulent en clair.', 'N\'exposer que des URL https.', plain));
  const sensitive = ops.filter(o => /\/(admin|internal|debug|test|backup|export|dump|config)(\/|$)/i.test(o.path));
  if (sensitive.length) f.push(F('med', 'Routes sensibles visibles dans la documentation publique', 'Des routes d\'administration ou internes sont listées : elles indiquent aux attaquants où chercher.', 'Retirer ces routes de la documentation publique et vérifier qu\'elles exigent des droits d\'administrateur.', sensitive.slice(0, 10).map(o => `${o.method} ${o.path}`)));
  const ids = ops.filter(o => /\{(id|userId|user_id|accountId|account_id|customerId|orderId|invoiceId)\}/i.test(o.path));
  if (ids.length) f.push(F('info', 'Routes à identifiant : contrôle d\'accès à tester', 'Le premier risque des API (OWASP API1) : un client change l\'identifiant dans l\'URL et lit les données d\'un autre client.', 'Vérifier côté serveur que l\'objet demandé appartient bien à l\'utilisateur connecté.', ids.slice(0, 10).map(o => `${o.method} ${o.path}`)));
  return { f, facts, valid: true, ops };
}

const SPEC_PATHS = ['/openapi.json', '/swagger.json', '/v3/api-docs', '/api-docs', '/swagger/v1/swagger.json', '/api/openapi.json', '/docs/openapi.json'];

export async function analyzeApi(input, { spec: specText, owner = false } = {}) {
  const u = parseUrl(input);
  const time = budget(34_000);
  const f = [], facts = [['API', u.host]];
  const base = `${u.protocol}//${u.host}`;

  if (u.protocol === 'http:') f.push(F('high', 'API appelée en http', 'Les jetons et données circulent en clair.', 'Servir l\'API uniquement en https et refuser le http.'));

  // 1. Réponse de base + en-têtes + CORS
  const first = await safeFetch(u.href, { headers: { origin: EVIL, accept: 'application/json' }, maxBytes: 500_000 });
  facts.push(['Statut', String(first.status)], ['Type de réponse', (first.headers.get('content-type') || 'non indiqué').split(';')[0]]);
  const cors = evalCors(first.headers.get); if (cors) f.push(cors);
  const pre = await safeFetch(u.href, { method: 'OPTIONS', headers: { origin: EVIL, 'access-control-request-method': 'DELETE', 'access-control-request-headers': 'authorization' }, maxBytes: 20_000, timeout: 6000 }).catch(() => null);
  if (pre && !cors) { const c2 = evalCors(pre.headers.get); if (c2 && c2.sev !== 'ok') f.push(c2); }
  const allow = pre?.headers.get('allow') || '';
  if (/\bTRACE\b/i.test(allow)) f.push(F('low', 'Méthode TRACE activée', 'TRACE renvoie la requête telle quelle et peut aider à voler des en-têtes.', 'Désactiver TRACE sur le serveur.'));
  if (!first.headers.get('strict-transport-security') && u.protocol === 'https:') f.push(F('med', 'HSTS absent', 'Le client peut être forcé à repasser en http sur un réseau piégé.', 'Ajouter Strict-Transport-Security: max-age=31536000.'));
  const leakSrv = `${first.headers.get('server') || ''} ${first.headers.get('x-powered-by') || ''}`.trim();
  if (/\d/.test(leakSrv)) f.push(F('low', 'Version du serveur affichée', `« ${leakSrv} » indique quelles failles connues essayer.`, 'Masquer la version dans la configuration.'));
  if (![...['ratelimit-limit', 'x-ratelimit-limit', 'x-rate-limit-limit', 'ratelimit-policy', 'retry-after']].some(h => first.headers.get(h))) f.push(F('low', 'Aucune limite de débit visible', 'Sans limite, un attaquant peut tester des milliers de mots de passe ou aspirer toutes les données.', 'Limiter le nombre de requêtes par client (et l\'annoncer avec les en-têtes RateLimit-*).'));
  if (leaksStack(first.body)) f.push(F('high', 'L\'API affiche des détails techniques internes', 'La réponse contient une trace d\'erreur (code, chemins, requêtes SQL) : c\'est une carte pour les attaquants.', 'Renvoyer des messages d\'erreur génériques en production et journaliser les détails côté serveur.'));

  // 2. Erreur provoquée : route inexistante et JSON invalide
  const nf = await safeFetch(`${base}/clawdtrust-${Date.now().toString(36)}`, { maxBytes: 200_000, timeout: 6000 }).catch(() => null);
  if (nf && leaksStack(nf.body) && !leaksStack(first.body)) f.push(F('high', 'Erreurs trop bavardes', 'Une simple adresse inexistante renvoie une trace d\'erreur interne.', 'Désactiver le mode debug et renvoyer des erreurs génériques.'));

  // 3. Documentation OpenAPI : fournie, ou cherchée aux adresses habituelles
  let spec = null, specFrom = null;
  if (specText) { try { spec = JSON.parse(specText); specFrom = 'fournie'; } catch { throw new UserError('La documentation collée n\'est pas un JSON valide (OpenAPI/Swagger au format JSON).'); } }
  if (!spec) {
    const found = await pool(SPEC_PATHS, 4, async p => {
      const r = await safeFetch(base + p, { maxBytes: 5_000_000, timeout: 6000, headers: { accept: 'application/json' } });
      if (r.status !== 200) return null;
      try { const j = JSON.parse(r.body); return (j.openapi || j.swagger) ? { j, p } : null; } catch { return null; }
    }, () => time.left() < 20_000);
    const hit = found.find(x => x && x.j);
    if (hit) { spec = hit.j; specFrom = hit.p; f.push(F('info', 'Documentation de l\'API publique', `Elle est accessible sans connexion à ${hit.p}. Normal pour une API publique, à éviter pour une API interne.`, 'Protéger la documentation si l\'API est réservée aux partenaires.', [hit.p])); }
  }
  if (spec) {
    const a = analyzeSpec(spec);
    if (a.valid) {
      f.push(...a.f); facts.push(...a.facts, ['Source de la doc', specFrom]);
      // Propriétaire seulement : appelle quelques routes GET sans paramètre, sans authentification
      if (owner && time.left() > 10_000) {
        const prefix = (spec.servers?.[0]?.url || spec.basePath || '').replace(/^https?:\/\/[^/]+/, '').replace(/\/$/, '');
        const tries = a.ops.filter(o => o.method === 'GET' && !o.path.includes('{') && (o.op.security ? o.op.security.length : (spec.security || []).length)).slice(0, 8);
        const exposed = (await pool(tries, 4, async o => {
          const r = await safeFetch(base + prefix + o.path, { maxBytes: 100_000, timeout: 6000, follow: false });
          return r.status === 200 && r.body.length > 2 ? `GET ${o.path}` : null;
        }, () => time.left() < 6_000)).filter(x => typeof x === 'string');
        if (exposed.length) f.push(F('crit', 'Routes protégées accessibles sans connexion', 'La documentation exige une authentification, mais ces routes répondent quand même sans jeton.', 'Vérifier le middleware d\'authentification : il doit s\'appliquer à toutes ces routes.', exposed));
        facts.push(['Routes testées sans jeton', String(tries.length)]);
      }
    }
  } else f.push(F('info', 'Pas de documentation OpenAPI trouvée', 'Sans documentation, l\'analyse se limite à la configuration du serveur.', 'Colle le fichier openapi.json dans ClawdTrust pour une analyse des routes.'));

  // 4. GraphQL : introspection ouverte ?
  if (/graphql/i.test(u.pathname) && time.left() > 6_000) {
    const g = await safeFetch(u.href, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ query: '{__schema{queryType{name}}}' }), maxBytes: 50_000, timeout: 6000 }).catch(() => null);
    if (g && /"__schema"/.test(g.body)) f.push(F('med', 'Introspection GraphQL activée', 'N\'importe qui peut télécharger le schéma complet de l\'API, y compris les champs internes.', 'Désactiver l\'introspection en production.'));
    else if (g) f.push(F('ok', 'Introspection GraphQL désactivée', 'Le schéma n\'est pas exposé.', 'Rien à faire.'));
  }

  return finalize({ kind: 'api', target: u.href, facts, f, sub: owner ? 'Analyse passive + test des routes sans jeton (propriétaire).' : 'Analyse passive : aucune donnée n\'est modifiée.' });
}
