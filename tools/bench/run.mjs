// Mesure ClawdTrust sur le banc d'essai indépendant (tools/bench/cases*.mjs).
//   node tools/bench/run.mjs            → scores
//   node tools/bench/run.mjs --detail   → liste des failles ratées et des fausses alertes
// Pour chaque cas : version vulnérable → trouvée ? version corrigée → alerte à tort ?
// Une alerte compte si elle est de sécurité (pas qualité/licence), de gravité critique, élevée ou moyenne.
import { analyzeProject } from '../../lib/project.js';
import { think } from '../../lib/brain.js';
const cases = (await Promise.all(['cases1', 'cases2', 'cases3'].map(f => import(`./${f}.mjs`)))).flatMap(m => m.default);
const detail = process.argv.includes('--detail');
const SEC = f => ['crit', 'high', 'med'].includes(f.sev) && f.cat !== 'qualite' && f.cat !== 'licence' && !f.likelyFp && !/Langage|Projet|Fichiers|Dépendances|Licence du projet/i.test(f.title);
// Famille attendue → mots qui doivent apparaître dans l'alerte (titre ou règle)
const KIND = { sql: /SQL|requête|query/i, nosql: /NoSQL|Mongo|requête/i, cmd: /commande|command/i, path: /chemin|path|Zip Slip|tar|fichier externe/i, ssrf: /SSRF|requête du serveur/i,
  redirect: /redirect/i, xss: /XSS|HTML/i, code: /exécution de code|eval|code/i, proto: /prototype/i, jwt: /JWT/i, secret: /secret|clé|key|mot de passe|token|jeton/i, cors: /CORS/i,
  random: /hasard|random|prévisible/i, crypto: /hach|hash|MD5|SHA|chiffrement|cipher|DES/i, tls: /TLS|HTTPS|certificat/i, idor: /IDOR|propriétaire/i, massassign: /affectation|mass|champs|permit/i,
  logic: /prix|montant|price|client/i, redos: /ReDoS|régulière/i, ssti: /SSTI|modèle|template/i, cookie: /cookie/i, deser: /désérialisation|deserial|YAML|pickle/i, debug: /debug/i,
  ldap: /LDAP/i, xxe: /XXE|XML|entités/i, reentrancy: /réentr|reentr/i, txorigin: /tx\.origin/i, access: /propriétaire|owner|n'importe qui|appelable/i, infra: /privilégi|public|Internet|ouvert|exposée/i, ci: /workflow|injection/i };
async function run(code, file) {
  const r = await analyzeProject({ files: [{ path: file, text: code }], allPaths: [file], checkDepsOnline: false });
  const out = await think(r, { deadline: Date.now() + 5000 });
  return out.f.filter(SEC);
}
let tp = 0, fn = 0, fp = 0, tn = 0; const misses = [], fps = []; const byK = {};
for (const c of cases) {
  const fv = await run(c.v, c.f), fs = await run(c.s, c.f);
  const k = byK[c.k] ||= { tp: 0, n: 0, fp: 0 }; k.n++;
  const hit = fv.some(f => KIND[c.k].test(`${f.title} ${f.rule || ''}`));
  if (hit) { tp++; k.tp++; } else { fn++; misses.push(`${c.id}${fv.length ? '  (autre alerte : ' + fv.map(f => f.title).join(' | ').slice(0, 100) + ')' : ''}`); }
  if (fs.length) { fp++; k.fp++; fps.push(`${c.id} → ${fs.map(f => f.title).join(' | ').slice(0, 160)}`); } else tn++;
}
const n = cases.length, tpr = tp / n, fpr = fp / n, prec = tp / Math.max(1, tp + fp), f1 = 2 * prec * tpr / Math.max(1e-9, prec + tpr);
console.log(`Cas : ${n} (vulnérable + corrigé)`);
console.log(`Failles trouvées : ${tp}/${n} (${(tpr * 100).toFixed(1)} %)   ratées : ${fn}`);
console.log(`Fausses alertes  : ${fp}/${n} (${(fpr * 100).toFixed(1)} %)`);
console.log(`Score (trouvées − fausses) : ${((tpr - fpr) * 100).toFixed(1)}   F1 : ${(f1 * 100).toFixed(1)}`);
if (detail) {
  console.log('\nPar famille :'); for (const [k, v] of Object.entries(byK).sort()) console.log(`  ${k.padEnd(11)} trouvées ${v.tp}/${v.n}  fausses ${v.fp}`);
  console.log('\nRatées :\n  ' + misses.join('\n  '));
  console.log('\nFausses alertes :\n  ' + fps.join('\n  '));
}
