// Entraînement de ClawdTrust : 100 % local, aucune API externe.
//
//   node train.js                 → entraîne le modèle et affiche le tableau de bord
//   node train.js --ci            → échoue si la détection régresse (utilisé par GitHub Actions)
//   node train.js --memoire       → ajoute les exemples laissés par les utilisateurs (Upstash Redis)
//   node train.js --approuver ID  → active une règle proposée par l'Agent Coach
//   node train.js --sain DOSSIER  → apprend ce qu'est du code « normal » à partir d'un dossier de code sain
//                                   (ex. node_modules, un projet de confiance). Mémorisé dans memory/sain.json.
//
// Les trois agents d'entraînement :
//   Agent Attaquant : fabrique des variantes des failles du corpus (noms, guillemets, sources, styles)
//                     pour vérifier que la détection ne dépend pas d'une écriture particulière.
//   Agent Juge      : mesure la détection (rappel) et les fausses alertes (précision), fichier par fichier.
//   Agent Coach     : entraîne la mémoire (memory/model.json), en extrait les indices les plus parlants,
//                     et propose de nouvelles règles pour les failles manquées (memory/learned-rules.json),
//                     validées automatiquement contre le corpus avant d'être proposées.
import fs from 'node:fs';
import path from 'node:path';
import { analyzeProject } from './lib/project.js';
import { emptyModel, learn, tokenize, setModel, predict } from './lib/ml.js';
import { getStore } from './lib/learn.js';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const CORPUS = path.join(ROOT, 'training/corpus');
const MEM = path.join(ROOT, 'memory');
const args = process.argv.slice(2);
const MARK = /\s*(\/\/|#|--)\s*VULN:([\w-]+)\s*$/;

/* ---------- Lecture du corpus ---------- */
function loadCorpus() {
  const out = [];
  const strip = raw => { const labeled = []; const text = raw.split('\n').map(l => { const m = l.match(MARK); if (m) { const clean = l.replace(MARK, ''); labeled.push({ line: clean.trim(), label: m[2] }); return clean; } return l; }).join('\n'); return { text, labeled }; };
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && e.name.endsWith('.projet')) {
        // projet à plusieurs fichiers : ATTENDU.txt + les fichiers du projet
        const names = fs.readdirSync(p).filter(n => n !== 'ATTENDU.txt').sort();
        const att = fs.existsSync(path.join(p, 'ATTENDU.txt')) ? fs.readFileSync(path.join(p, 'ATTENDU.txt'), 'utf8') : '';
        const parts = names.map(n => ({ path: n, ...strip(fs.readFileSync(path.join(p, n), 'utf8')) }));
        const expect = [...att.matchAll(/ATTENDU:\s*(.+?)\s*$/gm)].map(m => m[1]);
        out.push({ file: path.relative(ROOT, p), path: e.name, files: parts.map(x => ({ path: x.path, text: x.text })), expect, clean: expect.includes('rien'), labeled: parts.flatMap(x => x.labeled) });
      } else if (e.isDirectory()) walk(p);
      else {
        const raw = fs.readFileSync(p, 'utf8');
        const virt = (raw.match(/CHEMIN:\s*(\S+)/) || [])[1] || e.name;
        const expect = [...raw.matchAll(/ATTENDU:\s*(.+?)\s*$/gm)].map(m => m[1]);
        const { text, labeled } = strip(raw);
        out.push({ file: path.relative(ROOT, p), path: virt, files: [{ path: virt, text }], expect, clean: expect.includes('rien'), labeled });
      }
    }
  };
  walk(CORPUS);
  return out;
}
const allText = s => s.files.map(f => f.text).join('\n');

/* ---------- Agent Attaquant : variantes ---------- */
const MUTATIONS = [
  ['renommage', t => t.replace(/(?<![.\w'"$])(term|file|name|fname|user|status|target|amount|prix)\b(?!\s*(:(?!=)|['"]))/g, m => `${m}Saisi`)],
  ['guillemets', t => t.replace(/"([^"'\n$`{}+.]*)"/g, "'$1'")],
  ['source-body', t => t.replace(/req\.query\b/g, 'req.body')],
  ['espaces', t => t.replace(/\(\s*/g, '( ').replace(/\s*\)/g, ' )')],
  ['gabarit-js', t => t.replace(/"([^"\n]*)"\s*\+\s*([A-Za-z_]\w*)\s*\+\s*"([^"\n]*)"/g, '`$1${$2}$3`')],
];
function mutate(s) {
  const code = p => !/\.(json|xml|txt|gradle|toml|lock|ya?ml|md)$|(^|\/)ATTENDU/.test(p);
  // en Java, C#, C, Go… l'apostrophe sert aux caractères : changer les guillemets casserait le code
  const okFor = (name, p) => !(/guillemets|gabarit-js/.test(name) && /\.(java|cs|kt|c|cc|cpp|h|go|rs|sol|scala|dart|swift)$/i.test(p)) && !(name === 'gabarit-js' && !/\.(js|ts|jsx|tsx|mjs|cjs)$/.test(p));
  return MUTATIONS.map(([name, fn]) => ({ name, files: s.files.map(f => ({ path: f.path, text: code(f.path) && okFor(name, f.path) ? fn(f.text) : f.text })), labeled: s.labeled.map(x => ({ ...x, line: fn(x.line) })) })).filter(v => v.files.some((f, i) => f.text !== s.files[i].text));
}

/* ---------- Agent Juge ---------- */
const REAL = f => (f.cat === 'qualite' || !['ok', 'info'].includes(f.sev)) && !f.tentative;
async function judge(sample, files = sample.files) {
  const r = await analyzeProject({ files, allPaths: files.map(f => f.path), checkDepsOnline: false });
  const found = r.f.filter(REAL);
  if (sample.clean) {
    const fp = found.filter(f => ['crit', 'high', 'med'].includes(f.sev) && f.cat !== 'qualite');
    const pistes = r.f.filter(f => f.tentative).length;
    return { tp: 0, fn: 0, fp: fp.length, pistes, missed: [], fps: fp.map(f => f.title), found };
  }
  const missed = sample.expect.filter(e => !found.some(f => f.title.toLowerCase().includes(e.toLowerCase())));
  return { tp: sample.expect.length - missed.length, fn: missed.length, fp: 0, missed, fps: [], found };
}

/* ---------- Agent Coach ---------- */
function trainModel(examples) {
  const m = emptyModel();
  for (const e of examples) learn(m, e.line, e.label);
  // Ajoute la mémoire du code sain (comptes agrégés)
  if (sain.lignes) {
    const S = m.labels.sure || (m.labels.sure = { docs: 0, tokens: 0, counts: {} });
    S.docs += sain.lignes;
    for (const [t, c] of Object.entries(sain.counts)) { S.counts[t] = (S.counts[t] || 0) + c; S.tokens += c; m.vocab[t] = 1; }
    m.trainedOn += sain.lignes;
  }
  m.at = new Date().toISOString();
  return m;
}
function insights(model) {
  const out = {};
  const safe = model.labels.sure;
  for (const [label, L] of Object.entries(model.labels)) {
    if (label === 'sure') continue;
    out[label] = Object.keys(L.counts)
      .map(t => [t, Math.log(((L.counts[t] || 0) + 1) / (L.tokens + 1)) - Math.log(((safe?.counts[t] || 0) + 1) / ((safe?.tokens || 0) + 1))])
      .filter(([t]) => !t.startsWith('#') && t.length > 2).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, s]) => ({ indice: t.replace('~', ' → '), poids: +s.toFixed(2) }));
  }
  return out;
}
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Propose une règle à partir d'une ligne vulnérable manquée, et la valide sur tout le corpus. */
function proposeRule(ex, model, safeLines) {
  const L = model.labels[ex.label], S = model.labels.sure;
  if (!L) return null;
  const calls = [...ex.line.matchAll(/([A-Za-z_][\w.]*)\s*\(/g)].map(m => m[1]).filter(c => c.length > 2);
  const score = w => Math.log(((L.counts[w.toLowerCase()] || 0) + 1) / (L.tokens + 1)) - Math.log(((S?.counts[w.toLowerCase()] || 0) + 1) / ((S?.tokens || 0) + 1));
  const ranked = calls.sort((a, b) => score(b.split('.').pop()) - score(a.split('.').pop()));
  for (const call of ranked) {
    const pattern = `${reEsc(call)}\\s*\\(`;
    const re = new RegExp(pattern);
    if (!re.test(ex.line)) continue;
    if (safeLines.some(l => re.test(l))) continue; // déclencherait une fausse alerte sur du code sain
    const t0 = performance.now(); re.test('a'.repeat(50_000) + '('); if (performance.now() - t0 > 50) continue; // anti-ReDoS
    return { id: `R${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, sev: 'med', pattern, flags: '', title: `Appel à risque appris : ${call}()`, why: `L'Agent Coach a appris que « ${call}( » apparaît dans des failles de type « ${ex.label} » du corpus et jamais dans le code sain.`, fix: 'Vérifier que les données passées à cet appel sont contrôlées.', exemple: ex.line.slice(0, 200), categorie: ex.label, approved: false, proposeLe: new Date().toISOString() };
  }
  return null;
}

/* ---------- Programme principal ---------- */
fs.mkdirSync(MEM, { recursive: true });
const learnedFile = path.join(MEM, 'learned-rules.json');
const learned = fs.existsSync(learnedFile) ? JSON.parse(fs.readFileSync(learnedFile, 'utf8')) : { rules: [] };

if (args[0] === '--approuver') {
  const r = learned.rules.find(x => x.id === args[1]);
  if (!r) { console.error('Règle introuvable :', args[1]); process.exit(1); }
  r.approved = true;
  fs.writeFileSync(learnedFile, JSON.stringify(learned, null, 2));
  console.log(`Règle ${r.id} approuvée : « ${r.title} ». Elle sera utilisée au prochain démarrage.`);
  process.exit(0);
}

// Mémoire du code sain : s'accumule d'un entraînement à l'autre
const sainFile = path.join(MEM, 'sain.json');
let sain = fs.existsSync(sainFile) ? JSON.parse(fs.readFileSync(sainFile, 'utf8')) : { lignes: 0, sources: [], counts: {} };
const iSain = args.indexOf('--sain');
if (iSain >= 0 && args[iSain + 1]) {
  const dir = path.resolve(args[iSain + 1]);
  const m = emptyModel();
  let n = 0;
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (n >= 80_000) return;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!/^(\.git|tests?|__pycache__)$/.test(e.name)) walk(p); continue; }
      if (!/\.(js|ts|py|php|cs|java|go|rb|lua|gd|cpp|c|h)$/.test(e.name) || /\.min\.js$/.test(e.name)) continue;
      let txt; try { txt = fs.readFileSync(p, 'utf8'); } catch { continue; }
      if (txt.length > 500_000 || txt.split('\n').length < 3) continue;
      for (const l of txt.split('\n')) { const t = l.trim(); if (t.length > 10 && t.length < 300 && !/^(\/\/|#|\*|\/\*)/.test(t)) { learn(m, t, 'sure'); n++; } }
    }
  };
  walk(dir);
  const S = m.labels.sure || { docs: 0, counts: {} };
  for (const [t, c] of Object.entries(S.counts)) if (c >= 3) sain.counts[t] = (sain.counts[t] || 0) + c;
  sain.lignes += n; sain.sources.push({ dossier: path.basename(dir), lignes: n, at: new Date().toISOString() });
  fs.mkdirSync(MEM, { recursive: true });
  fs.writeFileSync(sainFile, JSON.stringify(sain));
  console.log(`🌿 Code sain : ${n} lignes apprises depuis ${dir} (total en mémoire : ${sain.lignes})`);
}

const corpus = loadCorpus();
console.log(`\n🎯 Corpus : ${corpus.length} projets d'entraînement (${corpus.filter(s => s.clean).length} sains)\n`);

// 1. Agent Attaquant : variantes
const variants = corpus.filter(s => !s.clean).flatMap(s => mutate(s).map(v => ({ ...s, ...v, variant: v.name })));

// 2. Agent Coach : entraînement de la mémoire
const safeLines = corpus.filter(s => s.clean).flatMap(s => allText(s).split('\n')).map(l => l.trim()).filter(l => l.length > 8 && !/^(\/\/|#|--)/.test(l));
const examples = [
  ...corpus.flatMap(s => s.labeled), ...variants.flatMap(v => v.labeled),
  ...safeLines.map(line => ({ line, label: 'sure' })),
  // lignes non marquées des projets vulnérables = exemples sains (code ordinaire)
  ...corpus.filter(s => !s.clean).flatMap(s => allText(s).split('\n').map(l => l.trim()).filter(l => l.length > 8 && !/^(\/\/|#|--)/.test(l) && !s.labeled.some(x => x.line === l)).map(line => ({ line, label: 'sure' }))),
];
if (args.includes('--memoire')) {
  try {
    const mem = (await getStore().list('ct:samples')).map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(x => x?.line && x.label && x.label !== 'inconnu');
    examples.push(...mem);
    const file = path.join(MEM, 'ia-apprise.jsonl');
    const ia = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(x => x?.line && x.label && x.label !== 'inconnu') : [];
    examples.push(...ia);
    console.log(`🧠 Mémoire : ${mem.length} exemples (Redis) + ${ia.length} exemples appris de l'usage (disque)`);
  } catch (e) { console.log('🧠 Mémoire indisponible :', e.message); }
}
const model = trainModel(examples);
setModel(model);
fs.writeFileSync(path.join(MEM, 'model.json'), JSON.stringify(model));
fs.writeFileSync(path.join(MEM, 'insights.json'), JSON.stringify(insights(model), null, 2));
console.log(`🧠 Agent Coach : modèle entraîné sur ${examples.length + sain.lignes} lignes (dont ${sain.lignes} de code sain en mémoire), ${Object.keys(model.labels).length - 1} catégories de failles, ${Object.keys(model.vocab).length} indices appris`);

// 3. Agent Juge : corpus puis variantes
let tp = 0, fn = 0, fp = 0, pistes = 0;
const missedAll = [];
console.log('\n⚖️  Agent Juge — corpus');
for (const s of corpus) {
  const j = await judge(s);
  tp += j.tp; fn += j.fn; fp += j.fp; pistes += j.pistes || 0;
  const ok = s.clean ? j.fp === 0 : j.fn === 0;
  if (!ok || corpus.length <= 40 || args.includes('--detail')) console.log(`  ${ok ? '✅' : '❌'} ${s.path.padEnd(46)} ${s.clean ? (j.fp ? `${j.fp} fausse(s) alerte(s) : ${j.fps.join(' | ')}` : 'aucune fausse alerte') : `${j.tp}/${s.expect.length} détectées${j.missed.length ? ' — manquées : ' + j.missed.join(' | ') : ''}`}`);
  if (j.missed.length) missedAll.push({ s, missed: j.missed });
}
let vtp = 0, vfn = 0;
const fragile = new Map();
for (const v of variants) {
  const j = await judge(v, v.files);
  vtp += j.tp; vfn += j.fn;
  if (j.fn) { fragile.set(v.variant, (fragile.get(v.variant) || 0) + j.fn); if (args.includes('--detail')) console.log(`     ↳ variante « ${v.variant} » de ${v.path} : manquées ${j.missed.join(' | ')}`); }
}
const recall = tp / Math.max(1, tp + fn), vrecall = vtp / Math.max(1, vtp + vfn);
const cleanCount = corpus.filter(s => s.clean).length;

// 4. Agent Coach : règles proposées pour les failles manquées
const proposals = [];
for (const { s } of missedAll) for (const ex of s.labeled) {
  if (learned.rules.some(r => r.exemple === ex.line.slice(0, 200))) continue;
  const r = proposeRule(ex, model, safeLines);
  if (r) proposals.push(r);
}
if (proposals.length) { learned.rules.push(...proposals); fs.writeFileSync(learnedFile, JSON.stringify(learned, null, 2)); }

// 5. Tableau de bord
console.log(`\n📊 Résultats`);
console.log(`  Détection (rappel)          : ${(recall * 100).toFixed(1)} % (${tp}/${tp + fn})`);
console.log(`  Robustesse sur ${String(variants.length).padStart(2)} variantes : ${(vrecall * 100).toFixed(1)} %${fragile.size ? ' — fragile face à : ' + [...fragile].map(([k, n]) => `${k} (${n})`).join(', ') : ''}`);
console.log(`  Fausses alertes (code sain) : ${fp} sur ${cleanCount} projets sains (+ ${pistes} « piste(s) à vérifier » de l'Agent Mémoire)`);
const lines = corpus.flatMap(s => s.labeled);
const mlOk = lines.filter(x => { const p = predict(model, x.line); return p && p.label === x.label; }).length;
console.log(`  Mémoire (modèle appris)     : reconnaît ${mlOk}/${lines.length} lignes vulnérables du corpus`);
console.log(`  Règles proposées            : ${proposals.length} nouvelle(s), ${learned.rules.filter(r => !r.approved).length} en attente d'approbation${proposals.length ? ' → node train.js --approuver <ID>' : ''}`);
for (const r of proposals) console.log(`     ${r.id}  ${r.title}  (exemple : ${r.exemple.slice(0, 60)}…)`);

fs.writeFileSync(path.join(MEM, 'dernier-entrainement.json'), JSON.stringify({ at: new Date().toISOString(), rappel: recall, robustesse: vrecall, faussesAlertes: fp, corpus: corpus.length, variantes: variants.length, exemples: examples.length }, null, 2));

if (args.includes('--ci') && (recall < 0.9 || vrecall < 0.8 || fp > 0)) {
  console.error('\n❌ Régression : la détection est passée sous le seuil (rappel 90 %, robustesse 80 %, 0 fausse alerte).');
  process.exit(1);
}
console.log('');
