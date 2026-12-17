// Moteur commun d'analyse d'un projet complet (dépôt GitHub ou archive envoyée).
// Ordre : exclusions → chemins dangereux → dépendances → technologies → règles → suivi des données → agents.
import { hiddenExecutables } from './malsigs.js';
import { F } from './report.js';
import { scanText, scanPaths, hitsToFindings, scanWorkflow, scanBundle } from './rules.js';
import { parseManifests, checkDeps, DEP_FILES } from './deps.js';
import { detectStack } from './stack.js';
import { analyzeTaint } from './taint.js';
import { runAgents } from './agents.js';
import { analyzeQuality, unusedFunctions, duplicates, cleanupPatch } from './quality.js';
import { crossFileTaint } from './interfile.js';
import { knownVulns } from './knowncves.js';
import { readLicenses, fillOnline, licenseFindings } from './licenses.js';
import { autofix } from './autofix.js';
import { mode } from './context.js';
import { lookalikes } from './lookalike.js';

const TEXT_EXT = /\.(js|mjs|cjs|jsx|ts|tsx|vue|svelte|rs|sol|move|py|go|java|kt|kts|swift|rb|php|cs|c|cc|cpp|cxx|h|hh|hpp|m|mm|dart|scala|lua|luau|gd|gdscript|shader|hlsl|sh|bash|ps1|json|toml|yaml|yml|env|ini|cfg|conf|xml|html|htm|md|txt|gradle|properties|rules|tf|hcl)$|(^|\/)(Dockerfile|Makefile|\.env[\w.-]*|\.npmrc|firestore\.rules|database\.rules\.json|LICEN[CS]E[\w.-]*|COPYING[\w.-]*|docker-compose[\w.-]*)$/i;
const SKIP = /(^|\/)(node_modules|vendor|dist|build|out|target|\.next|coverage|\.git|Library|Temp|Obj|obj|Binaries|Intermediate|DerivedDataCache|Saved|\.godot|\.import|Packages\/com\.unity|ThirdParty|third_party|external|bower_components)\//;
const SKIP_FILE = /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|\.min\.js|\.map|\.bundle\.js|\.designer\.cs|[.-][A-Za-z0-9_]{8}\.js|\.chunk\.js)$/;
/** Fichier minifié ou généré : lignes immenses, illisible pour un humain comme pour les règles. */
export const isMinified = t => { const n = (t.match(/\n/g) || []).length + 1; return t.length > 5000 && t.length / n > 400; };
// Bundle d'application (Cordova/Capacitor, React Native, build web) : tout le code de l'app y est réuni.
// On le scanne EN ENTIER, même gros et « minifié », au lieu de le sauter comme une bibliothèque tierce.
export const isAppBundle = p => /(^|\/)(assets\/www\/|www\/|public\/)[^?]*\.(m?js)$|(^|\/)index\.android\.bundle$|(^|\/)main\.jsbundle$/i.test(p) && !/\/(vendor|polyfill|runtime|chunk-vendors)[.\-]/i.test(p);
export const isWorkflow = p => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(p);

/** .clawdtrustignore : syntaxe proche de .gitignore. */
export function parseIgnore(text) {
  return String(text).split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#') && !l.startsWith('!')).slice(0, 100).map(l => {
    const anchored = l.startsWith('/') || l.replace(/\/$/, '').includes('/');
    const pat = l.replace(/^\//, '').replace(/\/$/, '');
    const body = pat.split('**').map(x => x.split('*').map(y => y.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*');
    const re = new RegExp(`^${anchored ? '' : '(?:.*/)?'}${body}(?:/.*)?$`);
    re.src = l;
    return re;
  });
}

/** Choisit les fichiers à lire parmi tous les chemins (utilisé avant de télécharger un dépôt). */
export function selectFiles(entries, ignore = []) {
  const excluded = p => ignore.some(re => re.test(p));
  const dep = entries.filter(e => DEP_FILES.test(e.path) && !excluded(e.path) && !SKIP.test(e.path) && (e.size ?? 0) <= 8_000_000).slice(0, 30);
  const code = entries.filter(e => !excluded(e.path) && !DEP_FILES.test(e.path) && (TEXT_EXT.test(e.path) || isWorkflow(e.path) || isAppBundle(e.path)) && !SKIP.test(e.path) && (isAppBundle(e.path) || !SKIP_FILE.test(e.path)) && (e.size ?? 0) <= (isAppBundle(e.path) ? 12_000_000 : 400_000));
  // Priorité aux fichiers qui comptent le plus pour la sécurité
  const prio = p => (/(auth|login|session|token|user|account|admin|pay|order|billing|checkout|wallet|api|route|controller|server|network|rpc|purchase|shop|inventory|economy|save|secret|config|security|middleware|handler)/i.test(p) ? 0 : 1) + (/\.(md|txt|json|ya?ml|html?)$/i.test(p) ? 1 : 0);
  code.sort((a, b) => prio(a.path) - prio(b.path));
  return { dep, code, excluded: entries.filter(e => excluded(e.path)).length };
}

/**
 * files : [{ path, text }] (code + manifestes), allPaths : tous les chemins du projet.
 * Retourne { f, facts, stats }.
 */
export async function analyzeProject({ files, allPaths, ignore = [], excluded = 0, checkDepsOnline = true }) {
  if (mode() === 'fast') checkDepsOnline = false; // mode Rapide : aucune requête réseau
  const f = scanPaths(allPaths);
  f.push(...hiddenExecutables(allPaths.map(p => (typeof p === 'string' ? p : p.path)))); // programmes cachés dans le projet
  const hits = new Map(), ctx = {}, flagged = new Set();
  const depTexts = files.filter(x => DEP_FILES.test(x.path));
  for (const d of depTexts) if (d.path.endsWith('package.json')) scanText(d.text, d.path, hits);

  const deps = parseManifests(depTexts);
  const st = detectStack(deps, allPaths);
  f.push(...st.f);
  let depInfo = null;
  // Failles célèbres : base locale, toujours disponible
  const famous = knownVulns(deps);
  f.push(...famous);
  const famousPkgs = new Set(famous.map(x => x.pkg));
  if (deps.length && checkDepsOnline) {
    try { depInfo = await checkDeps(deps); f.push(...depInfo.findings.filter(x => !famousPkgs.has(String(x.title.split(' ')[0]).toLowerCase()))); }
    catch { f.push(F('info', 'Dépendances non vérifiées', 'La base publique de failles OSV.dev n\'a pas répondu.', 'Relancer l\'analyse plus tard, ou lancer npm audit / pip-audit en local.')); }
  }

  // Licences des dépendances (hors ligne via les lockfiles, complétées par deps.dev si le réseau est permis)
  const lic = readLicenses(files);
  if (checkDepsOnline && lic.deps.some(d => !d.license)) { try { await fillOnline(lic.deps); } catch { /* facultatif */ } }
  const licInfo = licenseFindings(lic);
  f.push(...licInfo.f);

  // Règles + suivi des données, fichier par fichier
  const flows = [];
  let minified = 0, bundles = 0;
  const SECRET_ONLY = /clé|secret|mot de passe|phrase|jeton|webhook/i;
  const allTexts = files; // y compris les bundles, retirés ensuite de la liste
  files = files.filter(file => {
    if (DEP_FILES.test(file.path)) return true;
    // Bundle d'application : code de l'app réuni en quelques lignes → scan complet, règles redécoupées
    if (isAppBundle(file.path) && (isMinified(file.text) || file.text.length > 400_000)) {
      bundles++;
      scanBundle(file.text.slice(0, 12_000_000), file.path, hits);
      return false;
    }
    if (!isMinified(file.text)) return true;
    // Fichier minifié tiers (bibliothèque) : on y cherche seulement les secrets oubliés
    minified++;
    const tmp = scanText(file.text.slice(0, 2_000_000), file.path, new Map());
    for (const [k, e] of tmp) if (SECRET_ONLY.test(e.rule[2])) { const cur = hits.get(k); if (cur) cur.where.push(...e.where.slice(0, 30 - cur.where.length)); else { e.snippet = undefined; hits.set(k, e); } }
    return false;
  });
  const taintFiles = [];
  for (const file of files) {
    if (DEP_FILES.test(file.path) || ignore.some(re => re.test(file.path))) continue;
    if (isWorkflow(file.path)) scanWorkflow(file.text, file.path, hits);
    scanText(file.text, file.path, hits);
    if (!/(^|\/)(tests?|__tests__|spec|examples?|fixtures?|mocks?)\/|(^|\/)(tests?|test_\w+|\w+_test)\.(js|ts|py|go)$|\.(test|spec)\.[a-z]+$/i.test(file.path)) taintFiles.push(file);
  }
  // Suivi des données à travers les fonctions et les fichiers (inclut le suivi à l'intérieur de chaque fichier)
  const cross = crossFileTaint(taintFiles);
  flows.push(...cross.flows);
  // Un flux prouvé (source → sink) remplace l'alerte simple au même endroit
  const flowAt = new Set(flows.flatMap(x => x.where));
  const ruleFindings = hitsToFindings(hits).map(x => {
    if (!x.where) return x;
    const rest = x.where.filter(w => !flowAt.has(w));
    return rest.length === x.where.length ? x : rest.length ? { ...x, where: rest } : null;
  }).filter(Boolean);
  f.push(...flows, ...ruleFindings);
  for (const x of f) for (const w of x.where || []) flagged.add(w);

  // Agents spécialisés
  for (const file of files) {
    if (DEP_FILES.test(file.path) || ignore.some(re => re.test(file.path))) continue;
    f.push(...runAgents(file.path, file.text, ctx, flagged));
  }

  // Agent Qualité : lignes inutiles, code mort, doublons + correctif de nettoyage
  let patch = '', removable = 0;
  const codeFiles = files.filter(x => !DEP_FILES.test(x.path) && !ignore.some(re => re.test(x.path)));
  for (const file of codeFiles) {
    const q = analyzeQuality(file.path, file.text);
    f.push(...q.f);
    removable += q.remove.size;
    if (patch.length < 300_000) patch += cleanupPatch(file.path, file.text, q.remove);
  }
  f.push(...unusedFunctions(codeFiles), ...duplicates(codeFiles));

  // Exceptions en ligne : toujours visibles, pour qu'un auteur ne puisse pas cacher une faille en silence
  const inline = files.flatMap(x => x.text.split(/\r?\n/).map((l, i) => (/clawdtrust-ignore/.test(l) && !/\/clawdtrust-ignore\//.test(l) ? `${x.path}:${i + 1}` : null)).filter(Boolean)).filter(w => !ignore.some(re => re.test(w.split(':')[0])));
  if (inline.length) f.push(F('info', `${inline.length} ligne(s) marquée(s) « clawdtrust-ignore »`, 'Le projet a demandé d\'ignorer ces lignes (exception assumée, par exemple un test volontaire). Elles ne sont pas analysées par les règles : à relire si tu évalues le projet de quelqu\'un d\'autre.', 'Vérifier que chaque exception est justifiée par un commentaire.', inline.slice(0, 20)));

  // Licences : code sous licence « copyleft » (GPL, AGPL…) embarqué dans le projet
  const copyleft = files.filter(x => /(^|\/)(LICEN[CS]E|COPYING)/i.test(x.path) && /GNU AFFERO|GNU GENERAL PUBLIC LICENSE|Server Side Public License|GNU LESSER/i.test(x.text.slice(0, 3000)));
  if (copyleft.length) f.push(Object.assign(F('info', 'Code sous licence copyleft (GPL / AGPL / SSPL)', 'Ces licences imposent de publier ton propre code source dans certains cas (distribution, ou simple usage en ligne pour l\'AGPL). Pour un produit commercial fermé, c\'est un risque juridique.', 'Vérifier les obligations de chaque licence avec un juriste, ou remplacer ces composants.', copyleft.map(x => x.path).slice(0, 10)), { cat: 'licence', rule: 'Code sous licence copyleft (GPL / AGPL / SSPL)' }));

  if (excluded) f.push(F('info', `${excluded} fichier(s) exclus par le projet (.clawdtrustignore)`, 'L\'auteur du projet a demandé de ne pas analyser ces chemins. Utile contre les faux positifs, mais il faut savoir ce qui n\'a pas été lu.', 'Vérifier que les chemins exclus ne contiennent pas de code exécuté en production.', ignore.map(r => r.src).slice(0, 15)));

  const facts = [
    ['Technologies', [...st.stack, ...(ctx.game && !st.stack.length ? ['Jeu vidéo'] : [])].join(', ') || 'non détectées'],
    ['Dépendances vérifiées', depInfo ? `${depInfo.checked} (dont ${depInfo.vulnerable} vulnérable${depInfo.vulnerable > 1 ? 's' : ''})` : deps.length ? `${deps.length} (non vérifiées)` : 'aucun manifeste'],
    ['Licences des dépendances', licInfo.fact],
    ['Licence du projet', licInfo.projectLicense],
    ['Flux dangereux suivis', `${flows.length}${flows.some(x => x.crossFile) ? ` (dont ${flows.filter(x => x.crossFile).length} entre fichiers)` : ''}`],
    ['Fonctions cartographiées', String(cross.stats.functions)],
    ...(bundles ? [['Bundles d\'app analysés en entier', String(bundles)]] : []),
    ...(minified ? [['Bibliothèques tierces (survol)', String(minified)]] : []),
    ['Lignes inutiles supprimables', String(removable)],
  ];
  // Adresses « sosies » de programmes Solana officiels (y compris dans les bundles d'application)
  f.push(...lookalikes(allTexts));
  // Correctifs automatiques sûrs (ligne corrigée + patch global)
  const af = autofix(f, [...files, ...depTexts.filter(d => !files.includes(d))]);
  if (af.count) facts.push(['Correctifs automatiques prêts', String(af.count)]);
  return { f, facts, patch, fixPatch: af.patch, fixed: af.fixed, licenses: lic.deps, stats: { deps: deps.length, flows: flows.length, game: !!ctx.game } };
}
