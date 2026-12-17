// Banc d'essai sur du VRAI code : la meilleure mesure des fausses alertes.
//   node tools/bench.js <dossier>   → chaque sous-dossier est un projet (ex. node_modules, un dossier de dépôts clonés)
// Affiche le temps total et les alertes critiques/élevées, pour vérifier qu'elles sont justifiées.
import fs from 'node:fs';
import path from 'node:path';
import { analyzeProject, selectFiles } from '../lib/project.js';

const base = path.resolve(process.argv[2] || 'node_modules');
const max = Number(process.argv[3] || 200);
const projects = fs.readdirSync(base, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name).slice(0, max);
let files = 0; const agg = new Map(); const t0 = Date.now();
for (const p of projects) {
  const root = path.join(base, p), all = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', '.git'].includes(e.name)) walk(q); } else all.push({ path: path.relative(root, q), size: fs.statSync(q).size }); } };
  try { walk(root); } catch { continue; }
  const sel = selectFiles(all);
  const list = [...sel.dep, ...sel.code].slice(0, 400).map(e => ({ path: e.path, text: fs.readFileSync(path.join(root, e.path), 'utf8') }));
  files += list.length;
  const r = await analyzeProject({ files: list, allPaths: all.map(e => e.path), checkDepsOnline: false });
  for (const f of r.f.filter(f => ['crit', 'high'].includes(f.sev) && f.cat !== 'qualite')) {
    const k = `${f.sev} | ${f.title}`; const e = agg.get(k) || []; e.push(`${p}/${f.where?.[0] || ''}`); agg.set(k, e);
  }
}
console.log(`${projects.length} projets, ${files} fichiers, ${Date.now() - t0} ms\n`);
for (const [k, ex] of [...agg].sort((a, b) => b[1].length - a[1].length)) console.log(String(ex.length).padStart(4), k, '\n       ex :', ex.slice(0, 3).join(' , '));
if (!agg.size) console.log('Aucune alerte critique ou élevée.');
