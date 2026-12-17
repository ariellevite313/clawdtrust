// Score officiel façon OWASP Benchmark (Java) : mesure ClawdTrust contre ~2 700 cas de test reconnus.
//
//   git clone https://github.com/OWASP-Benchmark/BenchmarkJava
//   node tools/owasp-benchmark.js ../BenchmarkJava          → tableau des scores
//   node tools/owasp-benchmark.js ../BenchmarkJava --erreurs → liste aussi les cas ratés (pour progresser)
//
// Méthode du Benchmark : pour chaque catégorie, taux de vrais positifs (TPR) − taux de faux positifs (FPR).
// 0 % = pas mieux que le hasard, 100 % = parfait. Le score global est la moyenne des catégories.
// Le code du Benchmark (licence GPL) n'est jamais copié dans ClawdTrust : il est seulement lu pour le mesurer.
import fs from 'node:fs';
import path from 'node:path';
import { analyzeProject } from '../lib/project.js';

const root = path.resolve(process.argv[2] || '../BenchmarkJava');
const showErrors = process.argv.includes('--erreurs');
const csv = fs.readdirSync(root).find(f => /^expectedresults-.*\.csv$/.test(f));
if (!csv) { console.error(`Fichier expectedresults-*.csv introuvable dans ${root}`); process.exit(1); }
const testDir = path.join(root, 'src/main/java/org/owasp/benchmark/testcode');

// Catégorie du Benchmark → reconnaissance des alertes ClawdTrust
export const CATEGORIES = {
  sqli: [89, /requête SQL|Injection SQL/],
  cmdi: [78, /commande système|Injection de commande/],
  pathtraver: [22, /chemin de fichier|Zip Slip/],
  xss: [79, /XSS|HTML brut/],
  ldapi: [90, /LDAP/],
  xpathi: [643, /XPath/],
  crypto: [327, /chiffrement faible|Chiffrement obsolète/],
  hash: [328, /hachage faible|Hachage obsolète/],
  weakrand: [330, /Hasard/],
  securecookie: [614, /Cookie sans attribut|Cookie mal protégé/],
  trustbound: [501, /frontière de confiance/],
};

const rows = fs.readFileSync(path.join(root, csv), 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#'))
  .map(l => l.split(',').map(x => x.trim())).filter(r => r.length >= 4 && CATEGORIES[r[1]])
  .map(([name, cat, real]) => ({ name, cat, real: /^true$/i.test(real) }));

const stats = Object.fromEntries(Object.keys(CATEGORIES).map(c => [c, { tp: 0, fn: 0, fp: 0, tn: 0 }]));
const errors = [];
const t0 = Date.now();
let done = 0;
for (const r of rows) {
  const file = path.join(testDir, `${r.name}.java`);
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  const res = await analyzeProject({ files: [{ path: `${r.name}.java`, text }], allPaths: [`${r.name}.java`], checkDepsOnline: false });
  const flagged = res.f.some(f => f.cat !== 'qualite' && !f.tentative && !['ok', 'info'].includes(f.sev) && CATEGORIES[r.cat][1].test(f.title));
  const s = stats[r.cat];
  if (r.real && flagged) s.tp++; else if (r.real) { s.fn++; errors.push(`FN ${r.cat} ${r.name}`); }
  else if (flagged) { s.fp++; errors.push(`FP ${r.cat} ${r.name}`); } else s.tn++;
  if (++done % 250 === 0) process.stderr.write(`  ${done}/${rows.length}…\n`);
}

const pct = x => `${(x * 100).toFixed(1)} %`.padStart(8);
console.log(`\nOWASP Benchmark (${csv}) — ${done} cas en ${((Date.now() - t0) / 1000).toFixed(1)} s\n`);
console.log('Catégorie       CWE   TPR      FPR      Score');
const scores = [];
for (const [c, s] of Object.entries(stats)) {
  if (s.tp + s.fn + s.fp + s.tn === 0) continue;
  const tpr = s.tp / Math.max(1, s.tp + s.fn), fpr = s.fp / Math.max(1, s.fp + s.tn), score = tpr - fpr;
  scores.push({ c, tpr, fpr, score, ...s });
  console.log(`${c.padEnd(14)} ${String(CATEGORIES[c][0]).padStart(4)} ${pct(tpr)} ${pct(fpr)} ${pct(score)}`);
}
const avg = k => scores.reduce((a, x) => a + x[k], 0) / Math.max(1, scores.length);
console.log(`${'MOYENNE'.padEnd(19)} ${pct(avg('tpr'))} ${pct(avg('fpr'))} ${pct(avg('score'))}\n`);
fs.mkdirSync(new URL('../memory/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../memory/benchmark-owasp.json', import.meta.url), JSON.stringify({ at: new Date().toISOString(), fichier: csv, cas: done, score: avg('score'), tpr: avg('tpr'), fpr: avg('fpr'), categories: scores }, null, 2));
if (showErrors) console.log(errors.join('\n'));
