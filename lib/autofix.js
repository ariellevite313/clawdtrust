// Correctifs automatiques : pour les failles dont la correction est mécanique et sûre,
// ClawdTrust prépare la ligne corrigée (affichée, proposée en suggestion sur les PR,
// appliquée par `cli.js --fix`) et un patch unifié prêt à appliquer avec `git apply`.
// Règle d'or : ne jamais proposer un correctif qui change le comportement attendu sans le dire.

const isJs = p => /\.(m?js|cjs|jsx|tsx?|vue|svelte)$/i.test(p);
const isPy = p => /\.py$/i.test(p);
const envName = id => String(id || 'SECRET').replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').toUpperCase() || 'SECRET';

/* Chaque correcteur : when (intitulé de la faille), test(ligne, chemin, texte complet) → { after, note } | null */
const FIXERS = [
  { // Secret écrit en clair → variable d'environnement
    id: 'secret-env', when: /clé|secret|mot de passe|jeton|token|password|identifiant|webhook|phrase/i,
    test(line, path, text) {
      const m = line.match(/^(\s*(?:export\s+)?(?:const|let|var|final|private|public|static|\s)*\s*)?([A-Za-z_$][\w$]*)(\s*(?::\s*[\w<>]+\s*)?[:=]\s*)(["'`])([^"'`\s]{8,})\4(\s*[,;]?\s*(?:\/\/.*|#.*)?)$/);
      if (!m) return null;
      const [, pre = '', name, eq, , , post] = m;
      if (/^(process|os|env)$/.test(name)) return null;
      const env = envName(name);
      if (isJs(path)) return { after: `${pre}${name}${eq}process.env.${env}${post}`, note: `Ajoute ${env}=… dans ton fichier .env (non publié) ou dans les secrets du serveur, puis révoque l'ancienne clé : elle a déjà fuité.`, env };
      if (isPy(path)) { if (!/^\s*import os\b|^\s*from os import/m.test(text)) return null; return { after: `${pre}${name}${eq}os.environ["${env}"]${post}`, note: `Ajoute ${env} dans les variables d'environnement du serveur, puis révoque l'ancienne clé.`, env }; }
      if (/\.go$/.test(path) && /"os"/.test(text)) return { after: `${pre}${name}${eq}os.Getenv("${env}")${post}`, note: `Ajoute ${env} dans l'environnement, puis révoque l'ancienne clé.`, env };
      return null;
    },
  },
  { // SQL concaténé → requête paramétrée (JS : mysql/pg ; Python : DB-API)
    id: 'sql-param', when: /SQL/i,
    test(line, path, text) {
      if (isJs(path)) {
        const pg = /require\(['"]pg['"]\)|from ['"]pg['"]|new Pool\(|postgres/i.test(text);
        const ph = pg ? '$1' : '?';
        const note = pg ? 'Paramètre $1 (PostgreSQL) : la valeur est envoyée à part, jamais collée dans le texte SQL.' : 'Paramètre « ? » (MySQL / SQLite) : la valeur est envoyée à part, jamais collée dans le texte SQL.';
        // "… = " + valeur (+ "'") , suite éventuelle (rappel, options)
        let m = line.match(/^(.*?\b[\w$.]+\.(?:query|execute|run|get|all)\s*\(\s*)(["'])([^"'`]*?)(['"]?)\2\s*\+\s*([\w$.[\]'"]+?)\s*(?:\+\s*(["'])\4?\6\s*)?(,[^)]*(?:\([^)]*\)[^)]*)*)?\)(.*)$/);
        if (m && /\b(select|insert|update|delete|where|values)\b/i.test(m[3])) return { after: `${m[1]}${m[2]}${m[3].replace(/['"]$/, '')}${ph}${m[2]}, [${m[5]}]${m[7] || ''})${m[8]}`, note };
        // `… ${valeur} …` : une seule valeur insérée dans un gabarit
        m = line.match(/^(.*?\b[\w$.]+\.(?:query|execute|run|get|all)\s*\(\s*)`([^`]*)`(.*)$/);
        if (m && (m[2].match(/\$\{/g) || []).length === 1 && /\b(select|insert|update|delete|where|values)\b/i.test(m[2])) {
          const v = /\$\{([^}]+)\}/.exec(m[2]);
          const sqlText = m[2].replace(/(['"]?)\$\{[^}]+\}\1/, ph);
          const q = sqlText.includes("'") ? '"' : "'";
          return { after: `${m[1]}${q}${sqlText}${q}, [${v[1].trim()}]${m[3].replace(/^\s*\)/, ')').replace(/^\s*,\s*/, ', ')}`, note };
        }
        return null;
      }
      if (isPy(path)) {
        let m = line.match(/^(.*?\.execute\s*\(\s*)f(["'])(.*?)\{([^{}]+)\}(.*?)\2\s*\)(.*)$/);
        if (m && !/\{/.test(m[5]) && !/\{/.test(m[3])) return { after: `${m[1]}${m[2]}${m[3].replace(/['"]$/, '')}%s${m[5].replace(/^['"]/, '')}${m[2]}, (${m[4]},))${m[6]}`, note: 'Paramètre %s : le pilote de base de données échappe la valeur lui-même.' };
        m = line.match(/^(.*?\.execute\s*\(\s*)(["'])(.*?)(['"]?)\2\s*(?:\+|%)\s*\(?([\w.[\]]+?)\)?\s*(?:\+\s*(["'])['"]?\6\s*)?\)(.*)$/);
        const lite = /\bsqlite3\b/.test(text);
        if (m) return { after: `${m[1]}${m[2]}${m[3].replace(/%s$/, '').replace(/['"]$/, '')}${lite ? '?' : '%s'}${m[2]}, (${m[5]},))${m[7]}`, note: lite ? 'Paramètre « ? » (SQLite) : le pilote envoie la valeur à part, jamais collée dans le texte SQL.' : 'Paramètre %s : le pilote de base de données échappe la valeur lui-même.' };
      }
      return null;
    },
  },
  { // JWT vérifié sans algorithme imposé
    id: 'jwt-alg', when: /JWT/i,
    test(line) {
      const m = line.match(/^(.*\bjwt\.verify\s*\(\s*[^,()]+,\s*[^,()]+?)(\s*\))(.*)$/);
      if (!m || /algorithms/.test(line)) return null;
      return { after: `${m[1]}, { algorithms: ['HS256'] }${m[2]}${m[3]}`, note: 'Remplace HS256 par l\'algorithme réellement utilisé pour signer tes jetons (RS256 si clé publique/privée).' };
    },
  },
  { // innerHTML → textContent (le texte est affiché, jamais exécuté)
    id: 'xss-text', when: /XSS|HTML|innerHTML/i,
    test(line, path) {
      if (!isJs(path)) return null;
      const m = line.match(/^(.*?)\.(innerHTML|outerHTML)(\s*=\s*)(?!["'`]\s*<)(.+)$/);
      if (!m || /DOMPurify|sanitize|escape/i.test(m[4])) return null;
      return { after: `${m[1]}.textContent${m[3]}${m[4]}`, note: 'La valeur sera affichée comme du texte. Si elle doit contenir du HTML, utilise DOMPurify.sanitize() à la place.' };
    },
  },
  { // Vérification TLS désactivée
    id: 'tls', when: /TLS|certificat|SSL|HTTPS/i,
    test(line) {
      if (/rejectUnauthorized\s*:\s*false/.test(line)) return { after: line.replace(/rejectUnauthorized\s*:\s*false/, 'rejectUnauthorized: true'), note: 'Le certificat du serveur distant est de nouveau vérifié. En développement, ajoute plutôt l\'autorité de test via NODE_EXTRA_CA_CERTS.' };
      if (/verify\s*=\s*False/.test(line)) return { after: line.replace(/,?\s*verify\s*=\s*False/, ''), note: 'requests vérifie de nouveau le certificat (comportement par défaut).' };
      if (/NODE_TLS_REJECT_UNAUTHORIZED[^\n]*['"]0['"]/.test(line)) return { after: line.replace(/(['"])0\1/, '$11$1'), note: 'La vérification des certificats est réactivée pour tout le processus.' };
      if (/InsecureSkipVerify\s*:\s*true/.test(line)) return { after: line.replace(/InsecureSkipVerify\s*:\s*true/, 'InsecureSkipVerify: false'), note: 'Le certificat du serveur est de nouveau vérifié.' };
      return null;
    },
  },
  { // YAML non sûr (Python)
    id: 'yaml-safe', when: /YAML|désérialis/i,
    test(line, path) {
      if (!isPy(path) || /SafeLoader|safe_load/.test(line)) return null;
      const m = line.match(/^(.*?)\byaml\.(load|load_all)\s*\(([^,()]+)(?:,\s*Loader\s*=\s*yaml\.(?:Full|Unsafe)?Loader)?\s*\)(.*)$/);
      return m ? { after: `${m[1]}yaml.safe_${m[2]}(${m[3]})${m[4]}`, note: 'safe_load ne crée que des types simples (dictionnaires, listes, textes) : plus d\'exécution de code.' } : null;
    },
  },
  { // Cookies sans protection
    id: 'cookie', when: /cookie|session/i,
    test(line) {
      if (/httpOnly\s*:\s*false/i.test(line) && /secure\s*:\s*false/i.test(line)) return { after: line.replace(/(httpOnly|secure)(\s*:\s*)false/gi, '$1$2true'), note: 'Le cookie n\'est plus lisible par JavaScript ni envoyé sur HTTP non chiffré. En local sans HTTPS, mets secure: process.env.NODE_ENV === \'production\'.' };
      if (/httpOnly\s*:\s*false/i.test(line)) return { after: line.replace(/httpOnly\s*:\s*false/i, m => m.replace('false', 'true')), note: 'Le cookie n\'est plus lisible par JavaScript : un script injecté ne peut plus voler la session.' };
      if (/secure\s*:\s*false/i.test(line)) return { after: line.replace(/secure\s*:\s*false/i, m => m.replace('false', 'true')), note: 'Le cookie n\'est plus envoyé sur HTTP non chiffré. En local sans HTTPS, mets secure: process.env.NODE_ENV === \'production\'.' };
      return null;
    },
  },
  { // Mode debug en production (Flask / Django)
    id: 'debug', when: /debug|débogage/i,
    test(line, path) {
      if (!isPy(path)) return null;
      if (/\.run\s*\(.*debug\s*=\s*True/.test(line)) return { after: line.replace(/debug\s*=\s*True/, 'debug=False'), note: 'La console de débogage Flask permettait d\'exécuter du code à distance.' };
      if (/^\s*DEBUG\s*=\s*True\b/.test(line)) return { after: line.replace(/True/, 'os.environ.get("DJANGO_DEBUG") == "1"'), note: 'DEBUG n\'est activé que si DJANGO_DEBUG=1 (jamais en production). Nécessite import os.' };
      return null;
    },
  },
  { // Hachage faible pour une empreinte (pas pour les mots de passe)
    id: 'weak-hash', when: /MD5|SHA-?1|hachage|empreinte faible/i,
    test(line, path) {
      if (/password|passwd|mot_?de_?passe|pwd/i.test(line)) return null; // un mot de passe demande bcrypt/argon2, pas un simple remplacement
      if (isJs(path) && /createHash\(\s*['"](md5|sha1)['"]\s*\)/i.test(line)) return { after: line.replace(/createHash\(\s*(['"])(md5|sha1)\1\s*\)/i, "createHash('sha256')"), note: 'SHA-256 au lieu de MD5/SHA-1. Attention : les empreintes déjà stockées ne correspondront plus.' };
      if (isPy(path) && /hashlib\.(md5|sha1)\(/.test(line)) return { after: line.replace(/hashlib\.(md5|sha1)\(/, 'hashlib.sha256('), note: 'SHA-256 au lieu de MD5/SHA-1. Attention : les empreintes déjà stockées ne correspondront plus.' };
      return null;
    },
  },
  { // Chemin de fichier choisi par l'utilisateur → ne garder que le nom du fichier
    id: 'path-base', when: /chemin de fichier|file path|parcours de r[ée]pertoire|path traversal/i,
    test(line, path) {
      const SRC = /(?:req|request|ctx)\.(?:query|params|body|args|form|files|GET|POST|match_info)\b[\w.[\]'"]*|request\.(?:args|form|values)\.get\([^)]*\)/;
      if (/basename|secure_filename|getFileName|filepath\.Base/.test(line)) return null;
      if (isJs(path)) {
        // path.join(dossier, x) ou 'dossier/' + x
        let m = line.match(/^(.*?path\.(?:join|resolve)\s*\([^()]*?,\s*)([\w$.[\]'"]+)(\s*\).*)$/);
        if (!m) m = line.match(/^(.*?(["'`])[^"'`]*\/\2\s*\+\s*)([\w$.[\]'"]+)(.*)$/) && (([, a, , b, c]) => [null, a, b, c])(line.match(/^(.*?(["'`])[^"'`]*\/\2\s*\+\s*)([\w$.[\]'"]+)(.*)$/));
        if (m && !/^["'`]/.test(m[2])) return { after: `${m[1]}path.basename(String(${m[2]}))${m[3]}`, note: 'Seul le nom du fichier est gardé : « ../ » ne permet plus de sortir du dossier. Nécessite import path.' };
        if (SRC.test(line)) return null;
      }
      if (isPy(path)) {
        const m = line.match(/^(.*?os\.path\.join\s*\([^()]*?,\s*)([\w.[\]'"]+)(\s*\).*)$/);
        if (m && !/^["']/.test(m[2])) return { after: `${m[1]}os.path.basename(${m[2]})${m[3]}`, note: 'Seul le nom du fichier est gardé : « ../ » ne permet plus de sortir du dossier.' };
      }
      return null;
    },
  },
  { // Commande shell construite avec une donnée → arguments séparés, sans shell (Python)
    id: 'cmd-args', when: /commande|command/i,
    test(line, path) {
      if (!isPy(path)) return null;
      const m = line.match(/^(\s*)(?:(\w+)\s*=\s*)?os\.system\(\s*(["'])([\w./-]+(?:\s+[\w./=-]+)*)\s+\3\s*\+\s*([\w.[\]'"]+)\s*\)\s*$/);
      if (!m) return null;
      const args = m[4].split(/\s+/).map(a => `"${a}"`).join(', ');
      return { after: `${m[1]}${m[2] ? `${m[2]} = ` : ''}subprocess.run([${args}, ${m[5]}]).returncode`, note: 'La valeur est passée comme un argument à part, sans shell : « ; » ou « && » ne lancent plus d\'autre commande. Nécessite import subprocess.' };
    },
  },
];

/* Dépendance vulnérable → monter la version dans le manifeste */
function depFix(f, files) {
  const m = f.title.match(/^(\S+) ([\w.+-]+) : /), to = (f.fix || '').match(/(?:version |vers )(\d[\w.+-]*)/)?.[1];
  if (!m || !to) return null;
  const [, name, from] = m;
  const esc = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  for (const file of files) {
    const base = file.path.split('/').pop();
    const lines = file.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      let after = null;
      if (base === 'package.json') { const r = new RegExp(`("${esc}"\\s*:\\s*")([\\^~>=]*)${from.replace(/\./g, '\\.')}"`); if (r.test(lines[i])) after = lines[i].replace(r, (_, a, b) => `${a}${b}${to}"`); }
      else if (/^requirements.*\.txt$/.test(base)) { const r = new RegExp(`^(\\s*${esc}\\s*==\\s*)${from.replace(/\./g, '\\.')}(\\b.*)$`, 'i'); const x = lines[i].match(r); if (x) after = `${x[1]}${to}${x[2]}`; }
      if (after) return { file: file.path, line: i + 1, before: lines[i], after, note: `Mise à jour de ${name} ${from} → ${to}. Régénère ensuite le fichier lock (npm install / pip install) et lance les tests.` };
    }
  }
  return null;
}

/**
 * Ajoute f.autofix aux constats corrigeables et renvoie le patch global.
 * files : [{ path, text }] ; pour du code collé, defaultPath désigne l'unique fichier.
 */
export function autofix(findings, files, { defaultPath } = {}) {
  const byPath = new Map(files.map(x => [x.path, x]));
  const edits = new Map(); // chemin -> Map(ligne -> { after })
  let count = 0;
  for (const f of findings) {
    if (f.autofix || f.likelyFp || f.cat === 'qualite' || f.cat === 'licence') continue;
    let fix = null;
    if (/faille.? connue/.test(f.title) || /^Faille célèbre/.test(f.rule || '')) fix = depFix(f, files);
    else for (const w of f.where || []) {
      const m = String(w).match(/^(?:ligne (\d+)|(.+?):(\d+))$/);
      if (!m) continue;
      const path = m[2] || defaultPath, n = Number(m[1] || m[3]);
      const file = byPath.get(path);
      if (!file) continue;
      const line = file.text.split(/\r?\n/)[n - 1];
      if (line === undefined || line.length > 400) continue;
      for (const fx of FIXERS) {
        if (!fx.when.test(f.title + ' ' + (f.rule || ''))) continue;
        let r = null; try { r = fx.test(line, path, file.text); } catch { r = null; }
        if (r && r.after !== line) { fix = { file: path, line: n, before: line, after: r.after, note: r.note, kind: fx.id }; break; }
      }
      if (fix) break;
    }
    if (!fix) continue;
    const per = edits.get(fix.file) || new Map();
    if (per.has(fix.line)) { f.autofix = { ...fix, shared: true }; continue; }
    per.set(fix.line, fix); edits.set(fix.file, per);
    f.autofix = fix; count++;
  }
  // Patch unifié et textes corrigés
  let patch = '';
  const fixed = new Map();
  for (const [path, per] of edits) {
    const file = byPath.get(path); const lines = file.text.split(/\r?\n/);
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    const out = [...lines];
    for (const [n, fx] of per) out[n - 1] = fx.after;
    const nl = file.text.includes('\r\n') ? '\r\n' : '\n';
    fixed.set(path, out.join(nl) + (/\n$/.test(file.text) ? nl : ''));
    patch += `--- a/${path}\n+++ b/${path}\n`;
    // Lignes proches regroupées dans un même bloc (des blocs qui se chevauchent rendraient le patch invalide)
    const ns = [...per.keys()].sort((a, b) => a - b), groups = [];
    for (const n of ns) { const g = groups[groups.length - 1]; if (g && n - g[g.length - 1] <= 4) g.push(n); else groups.push([n]); }
    for (const g of groups) {
      const a = Math.max(1, g[0] - 2), b = Math.min(lines.length, g[g.length - 1] + 2), body = [];
      for (let i = a; i <= b; i++) body.push(per.has(i) ? `-${lines[i - 1]}\n+${out[i - 1]}` : ` ${lines[i - 1]}`);
      patch += `@@ -${a},${b - a + 1} +${a},${b - a + 1} @@\n${body.join('\n')}\n`;
    }
  }
  return { count, patch, fixed };
}
