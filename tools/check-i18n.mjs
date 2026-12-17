// Vérifie qu'une analyse en anglais ne laisse aucun texte français : lance de vraies analyses puis liste ce qui reste.
import fs from 'node:fs'; import path from 'node:path';
import { analyzeProject } from '../lib/project.js';
import { analyzeCode } from '../lib/github.js';
import { analyzeSpec } from '../lib/api.js';
import { analyzeAddress } from '../lib/solana.js';
import { think } from '../lib/brain.js';
import { toEn, localize } from '../lib/i18n.js';
import { autofix } from '../lib/autofix.js';

const FR = /[éèêàçùôîâû]|\b(le|la|les|des|une|un|du|est|sont|dans|pour|avec|sans|pas|ou|et|au|aux|qui|que|ce|cette|ces|sur|par|peut|doit|ligne|fichier|aucun|aucune|donnée|clé|mot de passe)\b/i;
const left = new Map();
const scan = (v, key = '') => {
  if (typeof v === 'string') { if (/^(before|after|patch|text|snippet|line|code|evidence|match|url|path|file|id|rule|kind|at)$/.test(key)) return; if (v.length > 2 && FR.test(v)) left.set(v, (left.get(v) || 0) + 1); }
  else if (Array.isArray(v)) v.forEach(x => scan(x, key));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) scan(v[k], k);
};
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const reports = [];
const root = process.argv[2] || 'training/corpus';
const files = walk(root).filter(f => fs.statSync(f).size < 200_000).slice(0, 400).map(f => ({ path: path.relative(root, f), text: fs.readFileSync(f, 'utf8') }));
reports.push(await analyzeProject({ files, allPaths: files.map(f => f.path), checkDepsOnline: false }));
reports.push(analyzeCode(fs.readFileSync('test.js', 'utf8')));
reports.push(analyzeSpec({ openapi: '3.0.0', servers: [{ url: 'http://api.x.com' }], paths: { '/users/{id}': { get: { responses: {} }, delete: { responses: {} } }, '/admin/x': { post: {} } } }));
for (const a of ['11111111111111111111111111111111', 'bc1p5d7rjq7g6rdk2yhzks9smlaqtedr4dekq08ge8ztwac72sfr9rusxg3297', '0x00000000219ab540356cBB839Cbe05303d7705Fa', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa']) { try { reports.push(await analyzeAddress(a)); } catch (e) { reports.push({ err: e.message }); } }
for (const r of reports) { if (r.f) { try { autofix(r.f, [], {}); } catch { /* */ } try { await think(r, {}); } catch { /* */ } } }
let total = 0;
for (const r of reports) { const en = localize(r, 'en'); scan(en); total += JSON.stringify(r).length; }
console.log('rapports:', reports.length, '| textes français restants:', left.size);
for (const [s, n] of [...left].sort((a, b) => b[1] - a[1]).slice(0, 120)) console.log(n + '\t' + s.replace(/\n/g, '\\n').slice(0, 220));
