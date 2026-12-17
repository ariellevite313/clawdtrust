// Suivi des données (analyse de « taint ») : on suit une donnée envoyée par l'utilisateur
// depuis son point d'entrée (source) jusqu'à une fonction dangereuse (sink), à travers les variables.
// C'est ce qui distingue « une requête SQL existe » de « l'utilisateur contrôle cette requête SQL ».
// Analyse intra-fichier, multi-langages (JS/TS, Python, PHP, Java, C#, Go, Lua).
import { F } from './report.js';
import { mask } from './knowledge.js';
import { splitArgs } from './parse.js';

const SOURCE = new RegExp([
  String.raw`\breq\.(query|body|params|headers|cookies|files?)\b`, String.raw`\brequest\.(query|body|params|args|form|values|json|data|files|cookies|headers|GET|POST|get_json\(\))`,
  String.raw`\bctx\.(query|params|request\.body)`, String.raw`\bevent\.(body|queryStringParameters|pathParameters)`,
  String.raw`\blocation\.(hash|search|href)\b`, String.raw`\bdocument\.(URL|referrer|cookie)\b`, String.raw`\bwindow\.name\b`, String.raw`new URLSearchParams\(`,
String.raw`\$_(GET|POST|REQUEST|COOKIE|FILES|SERVER)\b`,
  String.raw`\bgetParameter\(`, String.raw`\brequest\.get(Parameter|ParameterValues|ParameterMap|ParameterNames|Header|Headers|HeaderNames|QueryString|Cookies|Reader|InputStream|PathInfo|RequestURI|Part|Parts)\s*\(`, String.raw`\bRequest\.(Query|Form|Body|Cookies|Headers)\b`, String.raw`\br\.(URL\.Query\(\s*\)|FormValue\s*\(|PostFormValue\s*\()`,
  String.raw`\bc\.(Query|Param|PostForm|GetHeader)\(`, String.raw`\breq\.url\b`, String.raw`\brequest\.(get_data|stream|input_stream)\b`, String.raw`\breq\.(get|header)\(\s*['"]`, String.raw`\$request->(query|request|attributes|cookies|headers|files)->(get|all|getInt|getAlpha|getString)\(`, String.raw`\bc\.(QueryParam|QueryParams|FormValue|FormParams|Params|Query|Body|Cookies|Get)\(`, String.raw`\bchi\.URLParam\(`, String.raw`\$this->input->(get|post|get_post|cookie|server|request_headers)\(`, String.raw`\$this->request->(getVar|getGet|getPost|getGetPost)\(`, String.raw`\bmux\.Vars\(`, String.raw`\bsearchParams\.get\(`, String.raw`\brequest\.url\b`, String.raw`\$request->(input|get|query|post|all|cookie|header|string|integer)\(`, String.raw`\bRequest::(input|get|query)\(`, String.raw`\bInput::get\(`, String.raw`(?<![\w>$.])request\(\s*['"]`, String.raw`\b(e|event|msg|message)\.data\b`, String.raw`\b(?:window\.|document\.)?location\.(?:hash|search|href)\b`, String.raw`\bdocument\.(?:URL|documentURI|referrer)\b`, String.raw`\bwindow\.name\b`,
].join('|'));
// Ruby (Rails, Sinatra) : params[:x], params.require(...), cookies[:x]
const RUBY_SOURCE = /\bparams\s*\[|\bparams\.(require|fetch|permit|to_unsafe_h|dig)\b|\bcookies\s*\[|\brequest\.(params|body|query_string)\b/;
// Méthode d'un contrôleur web (ASP.NET [HttpGet], Spring @GetMapping) : ses paramètres texte viennent de la requête
const WEB_ACTION = /\[(Http(Get|Post|Put|Delete|Patch)|Route)\b|@(Get|Post|Put|Delete|Patch|Request)Mapping\b/;
// Source reconnue par sa FORME (tout framework) : objet requête/contexte suivi d'un accès aux paramètres
const GENERIC_SOURCE = /(?:\b(?:req|request|ctx|call|context|params)|\bself(?=\.get_\w*argument)|\$this->input|\$request)(?:\.|->|\?\.)(?:[\w]+(?:\.|->))*?(?:query|queries|query_params|param|params|parameters|args|arguments|get_argument|get_arguments|get_query_argument|get_body_argument|form|body|input|match_info|headers?|cookies?|values|GET|POST|REQUEST|QueryParam|QueryParams|FormValue|PostForm|getParameter|searchParams|receiveParameters|queryParameters|pathParameters)\b(?!\s*=[^=])/;
// Danger reconnu par la FORME du texte où la donnée est insérée (toute fonction, même inconnue)
const SHAPES = [
  { id: 'sql', lit: /\b(SELECT\s[\s\S]*?\bFROM\b|INSERT\s+INTO\b|UPDATE\s+[\w`"\[\].{}$>-]+\s+SET\b|DELETE\s+FROM\b|\bWHERE\s+[\w.`"]+\s*(=|LIKE|IN\b|<|>)|ORDER\s+BY\s)/i, sev: 'crit', title: 'Flux dangereux : donnée utilisateur → requête SQL', why: 'Une valeur envoyée par l\'utilisateur est collée dans le texte d\'une requête SQL. Il peut lire, modifier ou supprimer toute la base.', fix: 'Passer la valeur en paramètre (placeholder ? / $1 / :name / %s) au lieu de l\'insérer dans le texte.' },
  { id: 'cmd', lit: /^\s*(?:sudo\s+)?(?:ping|nslookup|dig|host|whois|traceroute|curl|wget|tar|zip|unzip|7z|convert|magick|ffmpeg|ffprobe|git|ls|cat|rm|cp|mv|grep|find|chmod|chown|mkdir|echo|openssl|gpg|pdftotext|libreoffice|soffice|wkhtmltopdf|nmap|nc|python3?|node|php|ruby|perl|java|bash|sh|cmd|powershell|docker|kubectl|ssh|scp|rsync)\b|\bsh\s+-c\b|\/bin\/(?:ba)?sh/i, line: /\b(exec\w*|system|popen|shell\w*|spawn\w*|Command|ProcessBuilder|Process|Popen|check_output|run|call|passthru|proc_open)\b|`/, sev: 'crit', title: 'Flux dangereux : donnée utilisateur → commande système', why: 'Une valeur envoyée par l\'utilisateur arrive dans une commande système. Il peut exécuter n\'importe quelle commande sur le serveur.', fix: 'Passer les arguments séparément (sans shell) et valider l\'entrée par une liste blanche.' },
  { id: 'reflect', lit: /<\/?(?:[a-z][a-z0-9]*)(?:\s[^<>]*)?>/i, line: /\b(send|write\w*|print\w*|echo|Content|respond\w*|render\w*|body|innerHTML|outerHTML|html|return|Response|end|Fprint\w*)\b/, not: /\b(console\.(log|error|warn|info|debug)|log(ger)?\.\w+|logging\.\w+|print_r|var_dump|assert|throw|raise)\b/, sev: 'high', title: 'Flux dangereux : donnée utilisateur → page HTML (XSS)', why: 'Une valeur envoyée par l\'utilisateur est collée dans du HTML renvoyé au navigateur : il peut y glisser un script qui vole les sessions des visiteurs.', fix: 'Échapper la valeur (fonction d\'échappement HTML de ton langage) ou utiliser un moteur de modèles qui échappe automatiquement.' },
  { id: 'path', lit: /^(?:\.{1,2}\/|\/(?!\/)[\w.-]+\/|[A-Za-z]:\\|(?:uploads?|files?|static|public|assets|data|docs?|tmp|storage|images?|media|exports?|reports?|backups?|attachments?|downloads?)\/)/i, line: /\b(read\w*|open\w*|file\w*|File\w*|send\w*|download\w*|write\w*|serve\w*|stream\w*|include\w*|require\w*|unlink|remove|delete|load\w*|Path|path|fopen|readTextFile|ReadAll\w*)\b/, not: /https?:\/\//, sev: 'high', title: 'Flux dangereux : donnée utilisateur → chemin de fichier', why: 'Un chemin de fichier dépend d\'une valeur envoyée par l\'utilisateur. Avec « ../ » il peut lire ou écrire des fichiers sensibles (configuration, clés, mots de passe).', fix: 'Ne garder que le nom du fichier (basename), vérifier qu\'il reste dans le dossier autorisé, ou utiliser une liste blanche.' },
];
// Littéraux de la ligne, avec ce qui y est inséré (interpolation ${x}, #{x}, {x}, $x) et ce qui y est collé (+ x, . x)
// La donnée (source ou variable) est-elle passée dans une fonction de nettoyage qui l'entoure ? (escapeHtml(String(x)), Encode.forHtml(x)…)
const CLEAN_CALL = /^(?:escape\w*|\w*[Ee]scape\w*|encode\w*|\w*Encode\w*|forHtml\w*|htmlspecialchars|htmlentities|sanitize\w*|purify|basename|getFileName|GetFileName|quote\w*|clean\w*|strip_tags|bleach\.clean|markupsafe\.escape|e|h|int|Number|parseInt|parseFloat|intval|floatval|Integer\.parseInt|Long\.parseLong|uuid\w*|isdigit)$/;
function wrappedClean(l, token) {
  const re = new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); let m, any = false;
  while ((m = re.exec(l))) {
    any = true; let depth = 0, ok = false;
    for (let k = m.index - 1; k >= 0; k--) {
      const ch = l[k];
      if (ch === ')') depth++;
      else if (ch === '(') { if (depth > 0) { depth--; continue; } const name = (l.slice(0, k).match(/([\w$.]+)\s*$/) || [])[1] || ''; if (CLEAN_CALL.test(name.split('.').pop()) || SANITIZE.test(name + '(')) { ok = true; break; } }
      else if ((ch === ';' || ch === '{') && depth === 0) break;
    }
    if (!ok) return false;
  }
  return any;
}
function literals(l, lang) {
  const out = []; let i = 0;
  while (i < l.length) {
    const c = l[i];
    if (c === '"' || c === "'" || c === '`') {
      const pre = l[i - 1] || '', start = i; let j = i + 1, body = '';
      while (j < l.length && l[j] !== c) { if (l[j] === '\\') { body += l[j] + (l[j + 1] || ''); j += 2; continue; } body += l[j++]; }
      const interp = c === '`' || /[fF$sS]/.test(pre) || (c === '"' && /^(php|rb|kt|dart|groovy|pl|sh)$/.test(lang));
      const tagged = c === '`' && /[\w$]$/.test(l.slice(0, start)); // sql`…` : gabarit étiqueté, paramétré par la bibliothèque
      out.push({ body, interp, tagged, start, end: j, before: l.slice(Math.max(0, start - 40), start), after: l.slice(j + 1, j + 41) });
      i = j + 1;
    } else i++;
  }
  return out;
}
const PARAM_SOURCE = /(@RequestParam|@PathVariable|@RequestBody|@RequestHeader|\[FromQuery\]|\[FromBody\]|\[FromRoute\]|\[FromForm\])[^,)]*?\b([A-Za-z_]\w*)\s*[,)]/g;
const LUA_REMOTE = /OnServerEvent:Connect\(\s*function\s*\(\s*\w+\s*,\s*([^)]*)\)/;
export const SANITIZE = /File\.basename|\bbasename\(|HtmlEncoder\.Default\.Encode|JavaScriptEncoder|UrlEncoder\.Default|Server\.HtmlEncode|AntiXss|\b(?!(?:GET|POST|FILES|COOKIES|META|REQUEST|SERVER|ENV|SESSION|QUERY|BODY|FORM|PARAMS)\b)[A-Z][A-Z0-9_]{2,}(?:\.get\(|\[)|html\.EscapeString|template\.HTMLEscapeString|HttpUtility\.HtmlEncode|WebUtility\.HtmlEncode|in_array\s*\(|preg_replace\(\s*['"]\/\[\^|\.replace\(\s*\/\[\^[^\]]*\][+*]?\/g?\s*,\s*['"]['"]\)|secure_filename|filepath\.Base|path\.basename|url_has_allowed_host_and_scheme|is_safe_url|sanitize_sql_like|escapeshellarg|FilenameUtils\.getName|Path\.GetFileName|\.getFileName\(\)|encodeFor(HTML|SQL|LDAP|XPath|OS|URL|JavaScript|XML)|escapeHtml\d?|htmlEscape|HtmlUtils\.|Encode\.forHtml|\bescapeRegExp|re\.escape\(|\b(parseInt|parseFloat|Number\(|int\(|float\(|intval|floatval|escape|sanitize|encodeURIComponent|encodeURI|htmlspecialchars|htmlentities|validator\.|DOMPurify|bleach\.clean|path\.basename|os\.path\.basename|secure_filename|uuid\.validate|isUUID|Joi\.|escapeshellarg|escapeshellcmd|(?<![\w.])basename\(|(?<![\w.])quote\(|shlex\.quote|z\.\w+\(|\.parse\(|mysql\.escape|quote\(|filepath\.Base|Integer\.parseInt|tonumber\()/;
const ASSIGN_TYPED = /^\s*(?:final\s+|const\s+|static\s+)*(?:[A-Za-z_][\w.]*(?:<[^=;]*?>)?(?:\[\])*)\s+([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/;
const FOREACH = /for\s*\(\s*(?:final\s+)?[\w.<>\[\]]+\s+(\w+)\s*:\s*([\w.]+)\s*\)|for\s+(\w+)\s+in\s+([\w.]+)\s*:|for\s*\(\s*(?:const|let|var)\s+(\w+)\s+of\s+([\w.]+)\s*\)/;
const ASSIGN = /^\s*(?:(?:const|let|var|my|local|final|auto|val|string|String|int|var)\s+)?(?:\{\s*([^}]+)\}|\[\s*([^\]]+)\]|([$A-Za-z_][\w$.]*))\s*(?::\s*[\w<>[\]|, ]+)?\s*(?::=|=(?![=>]))\s*(.+)$/;

export const SINKS = [
  { id: 'sql', ext: /\.(java|kt|scala)$/, re: /\.(execute|executeQuery|executeUpdate|executeLargeUpdate|addBatch|prepareStatement|prepareCall|nativeSQL|queryForObject|queryForList|queryForMap|queryForRowSet|queryForStream|update|batchUpdate)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → requête SQL', why: 'Une valeur envoyée par l\'utilisateur arrive dans le texte d\'une requête SQL sans être paramétrée. Il peut lire, modifier ou supprimer toute la base de données.', fix: 'Utiliser PreparedStatement avec des « ? » et setString(), sans jamais concaténer la saisie.' },
  { id: 'ldap', re: /\.(search|searchFor|lookup)\s*\((.*)$/, ext: /\.(java|kt|cs|py)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → requête LDAP', why: 'La saisie est insérée dans un filtre LDAP : avec des caractères comme *)(| l\'utilisateur peut lire tout l\'annuaire ou contourner une authentification.', fix: 'Échapper la valeur pour LDAP (encodeForLDAP / Filter.encodeValue) ou utiliser des filtres paramétrés.' },
  { id: 'xpath', re: /\.(evaluate|compile|selectNodes|selectSingleNode)\s*\((.*)$/, ext: /\.(java|kt|cs)$/, arg: 'first', sev: 'high', title: 'Flux dangereux : donnée utilisateur → requête XPath', why: 'La saisie est insérée dans une expression XPath : l\'utilisateur peut lire d\'autres parties du document XML (mots de passe, données d\'autres clients).', fix: 'Utiliser des variables XPath (XPathVariableResolver) ou échapper la valeur (encodeForXPath).' },
  { id: 'trustbound', re: /\.getSession\s*\([^)]*\)\.(setAttribute|putValue)\s*\((.*)$|\bsession\.(setAttribute|putValue)\s*\((.*)$/, ext: /\.(java|kt)$/, arg: 'any', sev: 'med', title: 'Flux dangereux : donnée utilisateur → session (frontière de confiance)', why: 'Une valeur non vérifiée est rangée dans la session, où le reste de l\'application la considère comme sûre.', fix: 'Valider la valeur (liste blanche, type) avant de la stocker en session.' },
  { id: 'jxss', re: /(?:getWriter\s*\(\s*\)|\bout|\bwriter|\bpw)\.(print|println|printf|write|format|append)\s*\((.*)$/, ext: /\.(java|kt|jsp)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → page HTML (XSS)', why: 'Une valeur envoyée par l\'utilisateur est écrite telle quelle dans la réponse HTML : il peut y glisser un script qui vole les sessions des visiteurs.', fix: 'Encoder la valeur pour le HTML (ESAPI encodeForHTML, OWASP Java Encoder Encode.forHtml).' },
  { id: 'ssti', re: /(render_template_string|jinja2\.Template|(?<![\w.])Template|from_string|ejs\.render|pug\.render|pug\.compile|[Hh]andlebars\.compile|nunjucks\.renderString|createTemplate|Velocity\.evaluate)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → modèle de page (SSTI)', why: 'Le texte envoyé par l\'utilisateur devient un modèle de page : avec {{ … }} il peut exécuter du code sur le serveur. C\'est ce type de faille qui a été signalé chez Uber en 2016 (bug bounty).', fix: 'Ne jamais construire un modèle avec une entrée : passer la valeur comme variable (render_template("page.html", nom=nom)).' },
  { id: 'proto', ext: /\.(js|mjs|cjs|jsx|ts|tsx)$/, re: /(?<![\w$])(_\.(?:merge|mergeWith|defaultsDeep|set|setWith|zipObjectDeep)|deepmerge|deepMerge|merge|defaultsDeep|\$\.extend|jQuery\.extend)\s*\((.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → fusion d\'objets (pollution de prototype)', why: 'Fusionner un objet envoyé par l\'utilisateur permet d\'y glisser « __proto__ » et de modifier TOUS les objets de l\'application (contournement de vérifications, parfois exécution de code). Famille des CVE lodash 2019-2021.', fix: 'Ne fusionner que des champs choisis, utiliser Object.create(null) ou une validation de schéma, et une version de lodash ≥ 4.17.21.' },
  { id: 'nosql', ext: /\.(js|mjs|cjs|jsx|ts|tsx)$/, re: /\.(find|findOne|findOneAndUpdate|findOneAndDelete|updateOne|updateMany|deleteOne|deleteMany|countDocuments|exists)\s*\((.*)$/, arg: 'first', clean: /String\(|\$eq|mongoSanitize|sanitize|Types\.ObjectId|parseInt|Number\(/, direct: /\breq\.(body|query)\b/, sev: 'high', title: 'Flux dangereux : donnée utilisateur → requête NoSQL (MongoDB)', why: 'Si l\'utilisateur envoie un objet comme { "$ne": "" } au lieu d\'un texte, la requête devient « mot de passe différent de vide » : connexion sans mot de passe. Classique des API Node.js + MongoDB.', fix: 'Forcer le type : String(req.body.login), ou utiliser express-mongo-sanitize / un schéma de validation.' },
  { id: 'regex', re: /(new RegExp|(?<![\w.])RegExp|re\.compile|re\.(?:match|search|findall|sub))\s*\((.*)$/, arg: 'first', clean: /escapeRegExp|re\.escape|_\.escapeRegExp|escape-string-regexp/, sev: 'med', title: 'Flux dangereux : donnée utilisateur → expression régulière (ReDoS)', why: 'Une expression régulière fournie par l\'utilisateur peut bloquer le serveur pendant des minutes (déni de service).', fix: 'Échapper la saisie (escapeRegExp / re.escape) ou utiliser une simple recherche de texte (includes).' },
  { id: 'log4j', ext: /\.(java|kt)$/, when: /org\.apache\.logging\.log4j|LogManager\.getLogger/, re: /\b(log|logger|LOG|LOGGER|Log)\.(info|warn|error|debug|trace|fatal)\s*\((.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → journal Log4j', why: 'Une donnée de l\'utilisateur est écrite dans un journal Log4j. Avec Log4j < 2.17.1, un texte comme ${jndi:ldap://…} exécute du code sur le serveur (Log4Shell, 2021, exploitée jusque dans le chat de Minecraft).', fix: 'Mettre Log4j à jour (≥ 2.17.1) et journaliser les entrées utilisateur via des paramètres ({}) en production.' },
  { id: 'sql', re: /(\$queryRawUnsafe|\$executeRawUnsafe|new (?:SqlCommand|OracleCommand|NpgsqlCommand|MySqlCommand|SqliteCommand|SQLiteCommand|OleDbCommand|OdbcCommand)|db\.QueryRow|db\.Exec|\.QueryRowContext|\.QueryContext|\.ExecContext)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → requête SQL', why: 'Une valeur envoyée par l\'utilisateur arrive dans le texte d\'une requête SQL sans être paramétrée. Il peut lire, modifier ou supprimer toute la base.', fix: 'Passer la valeur en paramètre (placeholder ? / $1 / :name) au lieu de l\'insérer dans le texte.' },
  { id: 'sql', ext: /\.rb$/, re: /\.(where|find_by_sql|order|reorder|pluck|group|having|joins|select|exists\?|execute|exec_query|select_all|count_by_sql|delete_all|update_all)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → requête SQL', why: 'Une valeur envoyée par l\'utilisateur est insérée dans un morceau de SQL : il peut lire ou modifier toute la base.', fix: 'Utiliser les paramètres de Rails : where("name = ?", valeur) ou where(name: valeur).' },
  { id: 'cmd', ext: /\.rb$/, re: /(`|%x\{|\bsystem|\bexec|\bspawn|IO\.popen|Open3\.(?:popen3|capture2e?|capture3))\s*\(?(.*)$/, arg: 'any', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → commande système', why: 'Une valeur envoyée par l\'utilisateur arrive dans une commande système. Il peut exécuter n\'importe quelle commande sur le serveur.', fix: 'Passer les arguments séparément (Open3.capture2("cmd", arg)) et valider l\'entrée par une liste blanche.' },
  { id: 'redirect', re: /\b(sendRedirect|redirect_to|RedirectToAction|LocalRedirect|Redirect)\s*\((.*)$/, arg: 'first', clean: /startsWith\(\s*['"]\/['"]|safe_path|url_has_allowed|is_safe_url|IsLocalUrl|only_path/, sev: 'med', title: 'Flux dangereux : donnée utilisateur → redirection', why: 'L\'utilisateur choisit l\'adresse de redirection : parfait pour un hameçonnage qui commence sur le vrai site.', fix: 'N\'accepter que des chemins internes (commençant par /) ou une liste de domaines.' },
  { id: 'redirect', ext: /\.php$/, re: /\b(header)\s*\(\s*(['"]Location:.*)$/i, arg: 'any', clean: /str_starts_with\(|strpos\([^)]*\)\s*===\s*0/, sev: 'med', title: 'Flux dangereux : donnée utilisateur → redirection', why: 'L\'utilisateur choisit l\'adresse de redirection : parfait pour un hameçonnage qui commence sur le vrai site.', fix: 'N\'accepter que des chemins internes (commençant par /) ou une liste de domaines.' },
  { id: 'ssrf', re: /\.(getForObject|getForEntity|postForObject|postForEntity|exchange)\s*\((.*)$|\b(HttpRequest\.newBuilder|Net::HTTP\.get(?:_response)?|URI\.open|HTTParty\.(?:get|post)|Faraday\.get|RestClient\.get|WebClient\.\w+)\s*\((.*)$/, arg: 'first', sev: 'high', title: 'Flux dangereux : donnée utilisateur → requête du serveur (SSRF)', why: 'Le serveur appelle une adresse choisie par l\'utilisateur. Il peut s\'en servir pour atteindre le réseau interne, le cloud (169.254.169.254) ou des services d\'administration.', fix: 'Liste blanche de domaines autorisés, refuser les IP internes, et pas de redirections automatiques.' },
  { id: 'ssrf', re: /\b(new URL)\s*\(((?:[^()]|\([^()]*\))*)\)\s*\.(?:openConnection|openStream)\b/, arg: 'first', sev: 'high', title: 'Flux dangereux : donnée utilisateur → requête du serveur (SSRF)', why: 'Le serveur appelle une adresse choisie par l\'utilisateur. Il peut s\'en servir pour atteindre le réseau interne, le cloud (169.254.169.254) ou des services d\'administration.', fix: 'Liste blanche de domaines autorisés, refuser les IP internes, et pas de redirections automatiques.' },
  { id: 'ssrf', ext: /\.php$/, re: /\b(file_get_contents|fopen|readfile|curl_init)\s*\((.*)$/, arg: 'first', onlyIf: /url|uri|link|href|http|endpoint|feed/i, sev: 'high', title: 'Flux dangereux : donnée utilisateur → requête du serveur (SSRF)', why: 'Le serveur appelle une adresse choisie par l\'utilisateur. Il peut s\'en servir pour atteindre le réseau interne, le cloud (169.254.169.254) ou des services d\'administration.', fix: 'Liste blanche de domaines autorisés, refuser les IP internes, et pas de redirections automatiques.' },
  { id: 'path', re: /\b(FileResponse|send_file|send_from_directory|StreamingResponse\(\s*open|aiofiles\.open|Path\(.*\)\.read_(?:text|bytes))\s*\((.*)$/, arg: 'any', ext: /\.py$/, sev: 'high', title: 'Flux dangereux : donnée utilisateur → chemin de fichier', why: 'Un chemin de fichier dépend d\'une valeur envoyée par l\'utilisateur. Avec « ../ » il peut lire ou écrire des fichiers sensibles (configuration, clés, mots de passe).', fix: 'Ne garder que le nom du fichier (basename), vérifier qu\'il reste dans le dossier autorisé, ou utiliser une liste blanche.' },
  { id: 'path', ext: /\.rb$/, re: /\b(send_file|send_data|File\.read|File\.open|File\.write|IO\.read|File\.delete|FileUtils\.\w+)\s*\(?\s*(.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → chemin de fichier', why: 'Un chemin de fichier dépend d\'une valeur envoyée par l\'utilisateur. Avec « ../ » il peut lire ou écrire des fichiers sensibles (configuration, clés, mots de passe).', fix: 'Ne garder que le nom du fichier (File.basename), vérifier qu\'il reste dans le dossier autorisé, ou utiliser une liste blanche.' },
  { id: 'reflect', ext: /\.php$/, re: /(<\?=)(.*?)\?>/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → page HTML (XSS)', why: 'Une valeur envoyée par l\'utilisateur est affichée telle quelle dans la page : il peut y glisser un script qui vole les sessions des visiteurs.', fix: 'Échapper la valeur avec htmlspecialchars($v, ENT_QUOTES).' },
  { id: 'reflect', ext: /\.cs$/, re: /\b(Content\((?=.*text\/html)|Html\.Raw\(|Response\.WriteAsync\(|new HtmlString\()(.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → page HTML (XSS)', why: 'Une valeur envoyée par l\'utilisateur est renvoyée telle quelle dans une page HTML : il peut y glisser un script qui vole les sessions des visiteurs.', fix: 'Encoder la valeur (HtmlEncoder.Default.Encode) ou laisser Razor l\'échapper.' },
  { id: 'redirect', re: /((?:\b(?:window|document|top|self)\.)?\blocation(?:\.href)?\s*=(?!=))(.*)$/, arg: 'any', clean: /startsWith\(\s*['"]\/['"]|new URL\([^)]*\)\.origin\s*===|ALLOWED|allow/, sev: 'med', title: 'Flux dangereux : donnée utilisateur → redirection', why: 'L\'utilisateur choisit l\'adresse vers laquelle la page est envoyée : parfait pour un hameçonnage, ou une adresse javascript: qui exécute du code.', fix: 'N\'accepter que des chemins internes (commençant par /) ou une liste de domaines.' },
  { id: 'path', re: /\b(os\.ReadFile|os\.Open|os\.OpenFile|os\.Create|os\.WriteFile|os\.Remove|ioutil\.ReadFile|http\.ServeFile|PhysicalFile|File\.ReadAllText|File\.WriteAllText|File\.Delete|send_file|File\.read|File\.open|IO\.read)\s*\((.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → chemin de fichier', why: 'Un chemin de fichier dépend d\'une valeur envoyée par l\'utilisateur. Avec « ../ » il peut lire ou écrire des fichiers sensibles (configuration, clés, mots de passe).', fix: 'Ne garder que le nom du fichier (basename), vérifier qu\'il reste dans le dossier autorisé, ou utiliser une liste blanche.' },
  { id: 'reflect', ext: /\.go$/, re: /\b(fmt\.Fprintf\(\s*w|fmt\.Fprint(?:ln)?\(\s*w|io\.WriteString\(\s*w|w\.Write\()(.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → page HTML (XSS)', why: 'Une valeur envoyée par l\'utilisateur est écrite telle quelle dans la réponse : s\'il s\'agit de HTML, il peut y glisser un script qui vole les sessions des visiteurs.', fix: 'Échapper la valeur (html.EscapeString) ou utiliser html/template.' },
  { id: 'deser', ext: /\.rb$/, re: /\b(YAML\.load|Psych\.load|Marshal\.load|Oj\.load)\s*\((.*)$/, arg: 'any', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → désérialisation', why: 'Des données envoyées par l\'utilisateur sont reconstruites en objets : c\'est souvent une exécution de code à distance.', fix: 'Utiliser YAML.safe_load ou JSON.' },
  { id: 'code', re: /(?<![\w.])(new Function)\s*\((.*)$/, arg: 'any', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → exécution de code', why: 'Une valeur envoyée par l\'utilisateur est exécutée comme du code.', fix: 'Supprimer eval / new Function sur des entrées externes ; utiliser un analyseur (JSON.parse) ou une table de correspondance.' },
  { id: 'sql', re: /\b(query|execute|raw|prepare|executeQuery|executeUpdate|createQuery|createNativeQuery|whereRaw|selectRaw|FromSqlRaw|ExecuteSqlRaw|cursor\.execute|db\.Exec|db\.Query|fetch_all|fetch_one|fetch_val|fetchrow|fetchval|mysqli_query|pg_query)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → requête SQL', why: 'Une valeur envoyée par l\'utilisateur arrive dans le texte d\'une requête SQL sans être paramétrée. Il peut lire, modifier ou supprimer toute la base de données.', fix: 'Passer la valeur en paramètre (placeholder ? / $1 / :nom) au lieu de l\'insérer dans le texte.' },
  { id: 'cmd', re: /\b(exec|execSync|spawn|spawnSync|system|popen|shell_exec|passthru|proc_open|os\.system|os\.popen|subprocess\.(?:run|call|Popen|check_output|check_call)|Runtime\.getRuntime\(\)\.exec|Process\.Start|exec\.Command|new ProcessBuilder|\.command)\s*\((.*)$/, arg: 'any', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → commande système', why: 'Une valeur envoyée par l\'utilisateur arrive dans une commande système. Il peut exécuter n\'importe quelle commande sur le serveur.', fix: 'Ne jamais construire de commande avec une entrée utilisateur ; sinon, liste blanche stricte et arguments passés séparément (execFile, subprocess.run([...]) sans shell).' },
  { id: 'code', ext: /\.(js|mjs|cjs|jsx|ts|tsx|html?)$/, re: /(?<![\w.])((?:window\.)?set(?:Timeout|Interval))\s*\(((?!\s*(?:function\b|\(|async\b|[\w$]+\s*=>))[^,]*)/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → exécution de code', why: 'Un texte venant de l\'adresse de la page est passé à setTimeout / setInterval, qui l\'exécute comme du code : un lien piégé exécute son script chez la victime.', fix: 'Passer une fonction à setTimeout, jamais un texte, et ne jamais exécuter une valeur venant de l\'adresse.' },
  { id: 'code', re: /(?<![\w.])(eval|new Function|vm\.runIn\w+|loadstring|Function)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → exécution de code', why: 'Une valeur envoyée par l\'utilisateur est exécutée comme du code.', fix: 'Supprimer eval / loadstring sur des entrées externes ; utiliser un analyseur (JSON.parse) ou une table de correspondance.' },
  { id: 'pycode', ext: /\.py$/, re: /(?<![\w.])(exec|compile)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → exécution de code', why: 'Une valeur envoyée par l\'utilisateur est exécutée comme du code Python.', fix: 'Ne jamais passer d\'entrée externe à exec/compile ; utiliser ast.literal_eval ou une table de correspondance.' },
  { id: 'luacode', ext: /\.luau?$/, re: /(?<![\w.])(load)\s*\((.*)$/, arg: 'first', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → exécution de code', why: 'Le serveur de jeu exécute du code Lua reçu d\'un joueur : prise de contrôle totale du serveur.', fix: 'Ne jamais exécuter de code reçu par le réseau.' },
  { id: 'path', re: /(?<![\w])(?:fs\.|os\.|io\.)?(readFile|readFileSync|createReadStream|writeFile|writeFileSync|sendFile|download|unlink|(?<![\w.])open|fopen|file_get_contents|file_put_contents|include|include_once|require_once|readfile|File\.ReadAllText|File\.ReadAllBytes|File\.Open|Files\.\w+|Paths\.get|Path\.of|new (?:java\.io\.)?(?:File|FileInputStream|FileOutputStream|FileReader|FileWriter|RandomAccessFile)|send_file|send_from_directory|os\.Open|ioutil\.ReadFile)\s*\((.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → chemin de fichier', why: 'Le chemin d\'un fichier dépend d\'une valeur envoyée par l\'utilisateur. Avec « ../ » il peut lire ou écrire des fichiers sensibles (configuration, clés, mots de passe).', fix: 'Garder uniquement le nom de fichier (basename), vérifier qu\'il reste dans le dossier autorisé, ou utiliser une liste blanche.' },
  { id: 'ssrf', re: /(?<![.\w])((?:(?:window|globalThis|self)\.)?fetch|axios(?:\.(?:get|post|put|patch|delete|head|request))?|got(?:\.(?:get|post|put|patch|stream))?|ky(?:\.(?:get|post))?|undici\.request|request(?:\.(?:get|post))?(?=\s*\(\s*[\w$]+\s*[,)])|needle|superagent\.(?:get|post)|requests\.(?:get|post|put|request)|httpx\.(?:get|post|put|request|stream)|session\.(?:get|post)|urllib3\.request|http\.request|urllib\.request\.urlopen|urlopen|http\.get|https\.get|HttpClient\.\w+|GetAsync|curl_init|http\.Get|http\.NewRequest)\s*\((.*)$/, arg: 'first', sev: 'high', title: 'Flux dangereux : donnée utilisateur → requête du serveur (SSRF)', why: 'Le serveur appelle une adresse choisie par l\'utilisateur. Il peut s\'en servir pour atteindre le réseau interne, le cloud (169.254.169.254) ou des services d\'administration.', fix: 'Liste blanche des domaines autorisés, refus des IP internes, et pas de redirections automatiques.' },
  { id: 'redirect', clean: /startsWith\(\s*['"]\/['"]|safe_path|url_has_allowed|is_safe_url|IsLocalUrl|only_path|str_starts_with\(/, re: /\b(res\.redirect|redirect|Redirect|HttpResponseRedirect|header\s*\(\s*["']Location|Response\.Redirect|location\.assign|location\.replace)\s*\(?(.*)$/, arg: 'any', sev: 'med', title: 'Flux dangereux : donnée utilisateur → redirection', why: 'L\'utilisateur choisit l\'adresse de redirection : parfait pour un phishing qui commence sur le vrai site.', fix: 'N\'accepter que des chemins internes (commençant par /) ou une liste de domaines.' },
  { id: 'reflect', re: /(\bres\.send\(|\bres\.write\(|\bres\.end\(|Response\.Write\(|\becho\b|\bprint\b)(.*)$/, arg: 'any', sev: 'med', title: 'Flux dangereux : donnée utilisateur renvoyée telle quelle (XSS réfléchi)', why: 'Une valeur envoyée par l\'utilisateur est renvoyée dans la réponse. Si la réponse est du HTML, il peut y glisser un script.', fix: 'Renvoyer du JSON (res.json) ou échapper la valeur avant de l\'afficher.' },
  { id: 'xss', re: /(\.innerHTML\s*[+]?=|\.outerHTML\s*=|insertAdjacentHTML\(|document\.write\(|dangerouslySetInnerHTML|Markup\(|v-html|\$\(.+\)\.html\()(.*)$/, arg: 'any', sev: 'high', title: 'Flux dangereux : donnée utilisateur → page HTML (XSS)', why: 'Une valeur envoyée par l\'utilisateur est affichée telle quelle dans la page. Il peut y glisser un script qui vole les sessions des visiteurs.', fix: 'Échapper la valeur (textContent, moteur de templates avec échappement automatique) ou la nettoyer avec DOMPurify.' },
  { id: 'deser', re: /\b(pickle\.loads?|marshal\.loads?|shelve\.open|jsonpickle\.decode|dill\.loads?|yaml\.load|unserialize|ObjectInputStream|BinaryFormatter|JsonConvert\.DeserializeObject|Marshal\.load|bytes_to_var|str_to_var)\s*\((.*)$/, arg: 'any', sev: 'crit', title: 'Flux dangereux : donnée utilisateur → désérialisation', why: 'Des données envoyées par l\'utilisateur sont reconstruites en objets : c\'est souvent une exécution de code à distance.', fix: 'Utiliser JSON simple avec un schéma, jamais pickle / unserialize / BinaryFormatter sur des données externes.' },
];

/** Vide le contenu des chaînes '…' et "…" (mais garde les gabarits `…${x}…` et f-strings, qui insèrent des variables). */
/** Évalue une condition purement numérique (« (7 * 42) - 86 > 200 ») : true / false, ou null si ce n'est pas une constante. */
export function constCondition(cond, consts = new Map()) {
  let c = String(cond).replace(/\b([A-Za-z_]\w*)\b/g, v => (consts.has(v) ? String(consts.get(v)) : v));
  if (!/^[\d\s+\-*/%()<>=!&|.]+$/.test(c) || !/[<>=!]/.test(c) || c.length > 120) return null;
  c = c.replace(/([^=!<>])=([^=])/g, '$1==$2');
  try { const r = Function(`"use strict"; return (${c});`)(); return typeof r === 'boolean' ? r : null; } catch { return null; } // clawdtrust-ignore : chiffres et opérateurs uniquement (vérifié ci-dessus)
}

function stripStrings(s, lang = '') {
  let out = '', q = null, keep = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '\\') { if (keep) out += c + (s[i + 1] || ''); i++; continue; }
      if (c === q) { q = null; out += c; continue; }
      if (keep) out += c;
      continue;
    }
    if (c === '`') { q = '`'; keep = true; out += c; continue; }
    if (c === '"' || c === "'") { keep = /[fF$@]/.test(s[i - 1] || '') || (c === '"' && /^(php|rb|kt|dart|groovy)$/.test(lang) && /^"(?:[^"\\]|\\.)*?(\$[A-Za-z_{]|#\{)/.test(s.slice(i))); q = c; out += c; continue; }
    out += c;
  }
  return out;
}
function firstArg(s) {
  let depth = 0, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth === 0) return s.slice(0, i); depth--; }
    else if (c === ',' && depth === 0) return s.slice(0, i);
  }
  return s;
}
const esc = v => v.replace(/[$.]/g, m => '\\' + m);
// Condition qui vérifie une valeur (motif, liste blanche, appartenance) et sortie immédiate si elle échoue
function guardCond(l) {
  const m = l.match(/^\s*(?:\}\s*)?(?:else\s+)?(?:if|unless)\b\s*/);
  if (!m) return null;
  let rest = l.slice(m[0].length);
  if (rest[0] === '(') { let d = 0; for (let i = 0; i < rest.length; i++) { if (rest[i] === '(') d++; else if (rest[i] === ')' && --d === 0) return [rest.slice(1, i), rest.slice(i + 1)]; } return [rest, '']; }
  let end = rest.search(/:\s*(#.*)?$|\{\s*$|\bthen\b/);
  if (end < 0 && /\}\s*$/.test(rest)) end = rest.search(/\s\{/);
  return end < 0 ? [rest, ''] : [rest.slice(0, end), rest.slice(end + 1)];
}
const GUARD_TEST = /HasPrefix\(|startswith\(|start_with\?|IsLocalUrl|\.test\(|\.match(es)?\(|fullmatch\(|re\.match\(|MatchString\(|preg_match\(|\.has\(|\.includes\(|\bnot in\b|in_array\(|\.contains\(|\.Contains\(|isValid|is_valid|validate|ALLOW|allow(ed)?|WHITELIST|whitelist|startsWith\(|str_starts_with\(|hostname|scheme|protocol/;
const GUARD_EXIT = /\b(return|throw|raise|abort|exit|die|http\.Error|AbortWithStatus|AbortWithError|BadRequest|res\.status\(\s*4\d\d|res\.sendStatus\(\s*4\d\d|http_response_code\(\s*4\d\d|head\s+:bad_request|render\s+status:\s*:?4)/;
const mentions = (text, vars) => { for (const v of vars.keys()) if (new RegExp(`(?<![\\w$])${esc(v)}(?![\\w$])`).test(text)) return v; return null; };

/**
 * opts (pour le suivi entre fonctions et entre fichiers) :
 *   seed        : paramètres considérés comme contrôlés par l'utilisateur ({ nom: étiquette })
 *   range       : [début, fin] lignes (0-based) à analyser (le corps d'une fonction)
 *   extraSources: RegExp d'appels qui renvoient une donnée utilisateur (fonctions « passe-plat »)
 *   extraSinks  : sinks appris des autres fonctions ({ id, re, argIndex, sev, title, why, fix, via })
 *   returns     : si vrai, renvoie aussi les « return » qui renvoient une donnée contrôlée
 *   extraSanitize: RegExp d'appels dont le résultat ne dépend jamais de leurs paramètres (renvoient une constante)
 */
// Un même fichier est analysé fonction par fonction (analyse entre fichiers) : son découpage en lignes
// et la liste de ses puits possibles sont calculés une fois et réutilisés.
const memo = new Map();
function fileMemo(text) {
  let m = memo.get(text);
  if (!m) { if (memo.size > 64) memo.clear(); m = {}; memo.set(text, m); }
  return m;
}
const linesOf = text => { const m = fileMemo(text); return m.lines || (m.lines = String(text).split(/\r?\n/).slice(0, 20_000)); };
const baseSinks = text => { const m = fileMemo(text); return m.sinks || (m.sinks = SINKS.filter(s => !s.when || s.when.test(text))); };
export function analyzeTaint(text, path = '', opts = {}) {
  if (/\.(md|txt|json|ya?ml|toml|lock|csv|svg|xml|html?)$/i.test(path)) return opts.returns ? { flows: [], returns: [] } : [];
  const lines = linesOf(text);
  const [from, to] = opts.range || [0, lines.length - 1];
  const lang = /\.php$/i.test(path) ? 'php' : /\.rb$/i.test(path) ? 'rb' : /\.(kt|kts)$/i.test(path) ? 'kt' : /\.dart$/i.test(path) ? 'dart' : /\.groovy$/i.test(path) ? 'groovy' : '';
  const strip = x => stripStrings(x, lang);
  const isSource = x => SOURCE.test(x) || GENERIC_SOURCE.test(x) || (lang === 'rb' && RUBY_SOURCE.test(x)) || (opts.extraSources ? opts.extraSources.test(x) : false);
  const tainted = new Map(); // variable -> { line, code, from, seed }
  for (const [name, label] of Object.entries(opts.seed || {})) tainted.set(name, { line: from + 1, code: (lines[from] || '').trim(), from: null, seed: label });
  const out = new Map(), returns = [], mapKeys = new Map(), consts = new Map(), guarded = new Set();
  let lastIf = null; // résultat de la dernière condition constante « if » sur une ligne
  const sinks = [...baseSinks(text), ...(opts.extraSinks || []).filter(s => !s.when || s.when.test(text))];
  const markParams = (l, i) => {
    for (const m of l.matchAll(PARAM_SOURCE)) tainted.set(m[2], { line: i + 1, code: l.trim() });
    // action de contrôleur (ASP.NET, Spring) : les paramètres texte non annotés viennent aussi de la requête
    if (/\.(cs|java|kt)$/i.test(path) && WEB_ACTION.test(lines.slice(Math.max(0, i - 3), i).join(' '))) {
      const sig = l.match(/\b(?:public|private|protected|internal)?\s*(?:async\s+)?[\w<>\[\]?,. ]+\s+\w+\s*\(([^)]*)\)/);
      if (sig) for (const prm of sig[1].split(',')) { const pm = prm.trim().match(/^(?:\[[^\]]*\]\s*|@\w+(?:\([^)]*\))?\s+)*(?:final\s+)?(string\??|String|IFormFile|object|dynamic)\s+(\w+)$/); if (pm) tainted.set(pm[2], { line: i + 1, code: l.trim() }); }
    }
    if (/\.py$/i.test(path) && /^\s*(async\s+)?def\s+\w+\s*\(/.test(l) && /@(app|router|api|bp|blueprint)\.(get|post|put|patch|delete|route|api_route)\s*\(/.test(lines.slice(Math.max(0, i - 3), i).join(' '))) {
      const sig = l.match(/def\s+\w+\s*\((.*)\)/);
      if (sig) for (const prm of sig[1].split(',')) { const nm = prm.trim().split(/[:=]/)[0].trim(); if (/^[a-z_]\w*$/i.test(nm) && !/^(self|request|req|db|session|background_tasks|response|current_user|user)$/.test(nm) && !/Depends\(|Session\b|Request\b/.test(prm)) tainted.set(nm, { line: i + 1, code: l.trim() }); }
    }
    const lua = l.match(LUA_REMOTE);
    if (lua) for (const v of lua[1].split(',').map(x => x.trim()).filter(Boolean)) tainted.set(v, { line: i + 1, code: l.trim() });
  };
  const origin = v => { let cur = v, g = 0, t = null; while (cur && g++ < 8) { t = tainted.get(cur); if (!t?.from) break; cur = t.from; } return t; };
  for (let pass = 0; pass < 2; pass++) {
    for (let i = from; i <= to && i < lines.length; i++) {
      const raw = lines[i];
      const l = raw.length > 2000 ? raw.slice(0, 2000) : raw;
      if (/^\s*(\/\/|#|--|\*|\/\*)/.test(l)) continue;
      markParams(l, i);
      // boucle « pour chaque » : l'élément d'une collection contrôlée est contrôlé
      const fe = l.match(FOREACH);
      if (fe) { const [v, coll] = fe[1] ? [fe[1], fe[2]] : fe[3] ? [fe[3], fe[4]] : [fe[5], fe[6]]; if (tainted.has(coll) || isSource(coll)) tainted.set(v, { line: i + 1, code: l.trim(), from: tainted.has(coll) ? coll : null }); }
      // dictionnaires : map.put("clé", valeurContrôlée) puis map.get("clé")
      const put = l.match(/\b(\w+)\.(put|set|setdefault)\s*\(\s*["']([^"']+)["']\s*,\s*(.+)\)\s*;?\s*$/);
      if (put && (isSource(put[4]) || mentions(strip(put[4]), tainted))) { mapKeys.set(`${put[1]}|${put[3]}`, true); }
      // constantes numériques (int num = 86;) et conditions constantes (pièges classiques des bancs d'essai)
      const k = l.match(/^\s*(?:final\s+|const\s+|static\s+)*(?:int|long|short|double|float|var|let|const|val|auto)\s+(\w+)\s*=\s*(-?\d+(?:\.\d+)?)\s*;?\s*$/);
      if (k) consts.set(k[1], Number(k[2]));
      const ifm = l.match(/^\s*(?:\}\s*)?(else\s+)?if\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/);
      let skipAssign = false;
      if (ifm) { const v = constCondition(ifm[2], consts); if (ifm[1] && lastIf === true) skipAssign = true; lastIf = v; if (v === false) skipAssign = true; }
      else if (/^\s*(?:\}\s*)?else\b/.test(l)) { if (lastIf === true) skipAssign = true; }
      else if (!/^\s*(\{|\}|$)/.test(l)) lastIf = null;
      // « if (condition) x = valeur; » : on regarde l'affectation après la condition
      const la = l.replace(/^\s*(?:\}\s*)?(?:else\s+)?if\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*\{?\s*/, '').replace(/^\s*(?:\}\s*)?else\s*\{?\s*/, '');
      let a = la.match(ASSIGN);
      if (!a && /\.(java|cs|kt|go|cpp|cc|c|scala|dart)$/i.test(path)) { const t = la.match(ASSIGN_TYPED); if (t) a = [t[0], null, null, t[1], t[2]]; }
      if (a) {
        const get = a[4].match(/\b(\w+)\.(get|getOrDefault)\s*\(\s*["']([^"']+)["']/);
        if (get && !tainted.has(get[1])) {
          const names = [a[1] || a[2] || a[3]].join(',').split(',').map(x => x.trim()).filter(Boolean);
          if (mapKeys.has(`${get[1]}|${get[3]}`)) { for (const n of names) tainted.set(n, { line: i + 1, code: l.trim(), from: null }); continue; }
          if ([...mapKeys.keys()].some(k => k.startsWith(get[1] + '|'))) { for (const n of names) if (tainted.get(n)?.line < i + 1 && !tainted.get(n)?.seed) tainted.delete(n); continue; } // autre clé : valeur sûre
        }
      }
      if (a && skipAssign) a = null; // branche jamais exécutée
      if (a && !/^\s*(return|while|for)\b/.test(la)) {
        let rhs = a[4];
        // ternaire à condition constante : seule la branche choisie compte
        const tern = rhs.match(/^\s*\(?((?:[^?"'()]|\([^()]*\))+?)\)?\s*\?\s*([^:]+?)\s*:\s*(.+?)\s*;?\s*$/);
        if (tern) { const v = constCondition(tern[1], consts); if (v !== null) rhs = v ? tern[2] : tern[3]; }
        const names = (a[1] || a[2] || a[3]).split(',').map(x => x.split(':').pop().split('=')[0].replace(/\.\.\./, '').trim()).filter(x => /^[$A-Za-z_][\w$.]*$/.test(x));
        const viaVar = mentions(strip(rhs), tainted);
        const direct = isSource(rhs);
        const clean = SANITIZE.test(rhs) || (opts.extraSanitize ? opts.extraSanitize.test(rhs) && !isSource(rhs.replace(opts.extraSanitize, '')) && !mentions(strip(rhs.replace(new RegExp(opts.extraSanitize.source + '[^)]*\\)', 'g'), '')), tainted) : false);
        if ((direct || viaVar) && !clean) { for (const n of names) if ((!tainted.has(n) || tainted.get(n).line > i + 1)) tainted.set(n, { line: i + 1, code: l.trim(), from: viaVar || null }); }
        else for (const n of names) if (tainted.get(n)?.line < i + 1 && !tainted.get(n)?.seed) tainted.delete(n); // réaffectée à une valeur sûre ou nettoyée
      }
      // validation suivie d'une sortie (return / throw / abort / erreur 400) : la variable vérifiée devient sûre
      const g = guardCond(l);
      if (g && GUARD_TEST.test(g[0])) {
        const after = (g[1] || '') + ' ' + (lines[i + 1] || '') + ' ' + (lines[i + 2] || '');
        for (const v of [...tainted.keys()]) if (new RegExp(`(?<![\\w$])${esc(v)}(?![\\w$])`).test(g[0]) && new RegExp(`(?<![\\w$.])${esc(v)}\\s*:?=\\s*["'\`\\d]`).test(after) && !tainted.get(v)?.seed) { tainted.delete(v); guarded.add(v); }
        if (GUARD_EXIT.test(after)) for (const v of [...tainted.keys()]) if (new RegExp(`(?<![\\w$])${esc(v)}(?![\\w$])`).test(g[0]) && !tainted.get(v)?.seed) { tainted.delete(v); guarded.add(v); }
      }
      if (pass === 0) continue;
      if (opts.returns) {
        const r = l.match(/^\s*return\s+(.+?);?\s*$/);
        if (r && !SANITIZE.test(r[1])) {
          const z = strip(r[1]);
          const v = mentions(z, tainted);
          if (isSource(z) || v) returns.push({ line: i + 1, seed: v ? origin(v)?.seed ?? null : null });
        }
      }
      // Danger reconnu par la forme : la donnée contrôlée est insérée DANS un texte SQL / commande / HTML / chemin
      // (seulement si la ligne contient un texte ET une donnée contrôlée : la grande majorité des lignes est écartée tout de suite)
      if (/["'`]/.test(l) && (isSource(l) || (tainted.size && mentions(strip(l), tainted)))) for (const lit of literals(l, lang)) {
        for (const sh of SHAPES) {
          if (out.has(`${sh.id}:${i + 1}`) || (sh.id === 'reflect' && out.has(`xss:${i + 1}`)) || (sh.id === 'cmd' && out.has(`cmd:${i + 1}`))) continue;
          if (!sh.lit.test(lit.body) || (sh.line && !sh.line.test(l)) || (sh.not && sh.not.test(l))) continue;
          if (sh.id === 'path' && sh.not.test(lit.body)) continue;
          // valeur insérée dans le texte (interpolation) ou collée juste après / avant (+ . ..)
          const inside = lit.interp ? (lit.body.match(/\$\{([^}]*)\}|#\{([^}]*)\}|\{([^}]*)\}|\$(\w+)/g) || []).join(' ') : '';
          const glued = (lit.after.match(/^\s*(?:\+|\.(?!\w)|\.\.|<<|&)\s*([^,;)]*)/) || [])[1] || '';
          const gluedBefore = (lit.before.match(/([^,(;=]*?)\s*(?:\+|\.(?!\w)|\.\.|&)\s*$/) || [])[1] || '';
          const zone = `${inside} ${glued} ${gluedBefore}`;
          if (!zone.trim()) continue;
          if (sh.id === 'sql' && (lit.tagged || /FromSqlInterpolated|ExecuteSqlInterpolated|SqlQuery<|\.sql`|Prisma\.sql/.test(l))) continue; // SQL interpolé mais paramétré par la bibliothèque
          const direct = isSource(zone);
          const v = direct ? null : mentions(strip(zone), tainted);
          if (!direct && !v) continue;
          const tok = direct ? (zone.match(SOURCE) || zone.match(GENERIC_SOURCE) || zone.match(RUBY_SOURCE) || [''])[0] : v;
          if (tok && wrappedClean(l, tok)) continue;
          if (SANITIZE.test(zone) || (sh.id === 'sql' && /^\s*(?:\(|\[)?\s*(?:int|Number|parseInt|intval|\(int\))\b/.test(glued))) continue;
          const trace = []; let cur = v, guard = 0;
          while (cur && guard++ < 6) { const t = tainted.get(cur); if (!t) break; trace.unshift(`${t.line} ${mask(t.code)}`); cur = t.from; }
          trace.push(`${i + 1} ${mask(l.trim())}`);
          out.set(`${sh.id}:${i + 1}`, Object.assign(F(sh.sev, sh.title, sh.why, sh.fix, [`${path || 'code'}:${i + 1}`]), { rule: sh.title, snippet: trace, flow: true, sinkId: sh.id === 'reflect' ? 'xss' : sh.id, line: i + 1, seed: v ? origin(v)?.seed ?? null : null, shape: true }));
        }
      }
      for (const s of sinks) {
        if (s.ext && !s.ext.test(path)) continue;
        const m = l.match(s.re);
        if (!m) continue;
        const fn = m[1] || '';
        const before = l.slice(0, m.index);
        if (fn === 'exec' && (/(\/[gimsuy]*|[\w$]*(re|regex|Regex|RE|pattern|Pattern|rx)|\))\.$/.test(before) || /\.py$/.test(path))) continue; // RegExp.exec / exec Python
        if ((fn === 'echo' || fn === 'print' || fn.startsWith('include')) && !/\.php$/.test(path)) continue;
        if (s.via && /^\s*(?:export\s+)?(?:async\s+)?(?:function|def|func)\b/.test(l)) continue; // déclaration, pas un appel
        const args = [...m].slice(2).reverse().find(x => x !== undefined) || '';
        if (s.id === 'cmd' && /^\s*\[/.test(args) && !/shell\s*=\s*True/.test(args)) continue; // liste d'arguments sans shell
        const part = typeof s.argIndex === 'number' ? splitArgs(args)[s.argIndex] : s.arg === 'first' && !/^(mysqli_query|pg_query)$/.test(fn) ? firstArg(args) : args;
        if (part === undefined) continue;
        if (s.id === 'sql' && lang === 'rb' && /^\s*\(?\s*\w+:\s/.test(args)) continue;
        if (s.id === 'path' && fn === 'sendFile' && /\broot\s*:/.test(args)) continue; // sendFile(nom, { root }) : Express refuse de sortir du dossier
        if (s.id === 'proto' && !/^_\.|^\$|jQuery|deepmerge/i.test(fn) && /['"]__proto__['"]\s*(?:\)|\|\||===|!==|&&)|(?:===|!==)\s*['"]__proto__['"]|Object\.create\(\s*null\s*\)|isSafeKey|hasOwnProperty\.call\(\s*Object\.prototype/.test(text)) continue; // fusion maison qui écarte __proto__ // where(cle: valeur) : paramétré par Rails
        if (s.id === 'sql' && /^\s*(\[|array\s*\(|\{)/.test(args) && /^(execute|executeQuery|query|prepare)$/.test(fn.split('.').pop())) continue; // execute([valeurs]) : paramètres séparés
        if ((s.id === 'ssrf' || s.id === 'path') && /^\s*[`'"f]?[`'"]?https?:\/\/[^/'"`$\s{]+\//.test(part)) continue; // adresse à hôte fixe : l'utilisateur ne choisit qu'un morceau du chemin
        if (s.id === 'cmd' && /^(new ProcessBuilder|exec\.Command|spawn|spawnSync|execFile|execFileSync|Process\.Start|subprocess\.\w+|Open3\.\w+|system|IO\.popen)$/.test(fn) && /^\s*["'][\w./-]+["']\s*[,)]/.test(args) && !/^\s*["'](sh|bash|cmd(\.exe)?|powershell|\/bin\/sh)["']/.test(args) && !/shell\s*[:=]\s*(true|True)/.test(args)) continue; // programme fixe, arguments séparés
        if (fn === 'exec.Command' && !/["'](sh|bash|cmd(\.exe)?|powershell)["']/.test(args) && !mentions(strip(firstArg(args)), tainted) && !isSource(firstArg(args))) continue; // arguments séparés, sans shell
        if (s.id === 'reflect' && /[A-Za-z_$][\w$.]*\s*\(/.test(part)) continue; // valeur transformée par une fonction : pas un simple écho
        const zone = strip(s.id === 'ldap' ? part.replace(/new Object\s*\[\s*\]\s*\{[^}]*\}/g, '') : part);
        if (s.clean && (s.clean.test(zone) || s.clean.test(part) || (s.id === 'redirect' && s.clean.test(l)))) continue; // nettoyage propre à ce type de faille
        if (s.onlyIf && !s.onlyIf.test(part)) continue;
        if (s.id === 'path' && /\.php$/.test(path) && /^(file_get_contents|fopen|readfile)$/.test(fn) && /url|uri|link|href|http|endpoint|feed/i.test(part)) continue; // traité comme SSRF
        if (s.direct && !s.direct.test(zone) && !mentions(zone, tainted)) continue;
        const direct = isSource(zone) && !SANITIZE.test(zone);
        const v = direct ? null : mentions(zone, tainted);
        if (!direct && (!v || SANITIZE.test(zone))) continue; // nettoyée dans l'appel même (basename, parseInt…)
        const key = `${s.id}:${i + 1}`;
        if (out.has(key) || (s.id === 'reflect' && out.has(`xss:${i + 1}`)) || (s.id === 'xss' && out.has(`reflect:${i + 1}`))) continue;
        const trace = [];
        let cur = v, guard = 0;
        while (cur && guard++ < 6) { const t = tainted.get(cur); if (!t) break; trace.unshift(`${t.line} ${mask(t.code)}`); cur = t.from; }
        trace.push(`${i + 1} ${mask(l.trim())}`);
        if (s.via) trace.push(...s.via);
        const where = [`${path || 'code'}:${i + 1}`];
        out.set(key, Object.assign(F(s.sev, s.title, s.why, s.fix, where), { rule: s.title, snippet: trace, flow: true, sinkId: s.baseId || s.id, line: i + 1, seed: v ? origin(v)?.seed ?? null : null, ...(s.via ? { crossFile: s.crossFile } : {}) }));
      }
    }
  }
  // Un constat « par la forme » sur la ligne qui construit un texte est inutile si ce texte arrive ensuite dans un puits connu de la même famille
  const known = [...out.values()].filter(f => !f.shape);
  for (const [k, f] of out) if (f.shape && known.some(o => (o.sinkId === f.sinkId || (f.sinkId === 'xss' && o.sinkId === 'reflect')) && o.line > f.line && o.snippet.some(t => t.startsWith(`${f.line} `)))) out.delete(k);
  const flows = [...out.values()];
  return opts.returns ? { flows, returns } : flows;
}
