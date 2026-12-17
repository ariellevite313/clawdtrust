#!/usr/bin/env node
// ClawdTrust en ligne de commande : analyse un dossier local, sans serveur, sans réseau obligatoire.
//
//   node cli.js [dossier] [options]
//     --lang fr|en                         langue des textes (défaut : langue du système)
//     --format texte|json|sarif|markdown|gitlab|codequality|bitbucket|pr-review|sbom   (défaut : texte)
//     --sortie fichier                     écrire le résultat dans un fichier
//     --sorties sarif=a.sarif,json=a.json  plusieurs formats en une seule analyse
//     --echec-si crit|high|med|low|jamais  code de sortie 1 si une alerte de ce niveau (ou pire) existe (défaut : high)
//     --modifies-depuis REF                n'afficher que les alertes des fichiers modifiés depuis REF (ex. origin/main)
//     --hors-ligne                         ne pas interroger OSV.dev (la base locale des failles célèbres reste active)
//     --sans-qualite                       ne pas afficher les constats de qualité du code
//     --licences-bloquantes                les licences à risque (AGPL, GPL…) font aussi échouer le contrôle
//     --fix                                appliquer les correctifs automatiques sûrs dans les fichiers
//     --patch fichier.diff                 écrire les correctifs dans un patch (git apply fichier.diff)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { analyzeProject, selectFiles, parseIgnore } from './lib/project.js';
import { finalize } from './lib/report.js';
import { think } from './lib/brain.js';
import { sbom } from './lib/licenses.js';
import { localize } from './lib/i18n.js';

const VERSION = '1.0.0';
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def; };
const flag = name => args.includes(name);
// Langue des textes : --lang fr|en, sinon CLAWDTRUST_LANG, sinon la langue du système (français par défaut)
const LANG = String(opt('--lang', process.env.CLAWDTRUST_LANG || (/^en/i.test(process.env.LC_ALL || process.env.LANG || '') ? 'en' : 'fr'))).toLowerCase().startsWith('en') ? 'en' : 'fr';
const T = (fr, en) => (LANG === 'en' ? en : fr);
if (flag('--aide') || flag('--help')) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 15).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(0); }

const WITH_VALUE = new Set(['--lang', '--patch', '--format', '--sortie', '--sorties', '--echec-si', '--modifies-depuis']);
const root = path.resolve(args.find((a, i) => !a.startsWith('--') && !WITH_VALUE.has(args[i - 1])) || '.');
const format = opt('--format', 'texte');
const failOn = opt('--echec-si', 'high');
const since = opt('--modifies-depuis', null);
const ORDER = ['crit', 'high', 'med', 'low'];
const NAMES = LANG === 'en' ? { crit: 'CRITICAL', high: 'HIGH', med: 'MEDIUM', low: 'LOW', pq: 'QUANTUM', info: 'INFO', ok: 'OK' } : { crit: 'CRITIQUE', high: 'ÉLEVÉ', med: 'MOYEN', low: 'FAIBLE', pq: 'QUANTIQUE', info: 'INFO', ok: 'OK' };

/* ---------- Lecture du dossier ---------- */
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'out', 'target', '.next', 'coverage', 'Library', 'Temp', 'Obj', 'obj', 'Binaries', 'Intermediate', '.godot', '__pycache__', '.venv', 'venv']);
const all = [];
let base = root;
if (fs.existsSync(root) && fs.statSync(root).isFile()) { base = path.dirname(root); all.push({ path: path.basename(root), size: fs.statSync(root).size }); }
else if (!fs.existsSync(root)) { console.error(T(`Introuvable : ${root}`, `Not found: ${root}`)); process.exit(2); }
const walk = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); continue; }
    if (!e.isFile()) continue;
    try { all.push({ path: path.relative(base, p).split(path.sep).join('/'), size: fs.statSync(p).size }); } catch { /* illisible */ }
    if (all.length > 100_000) return;
  }
};
if (base === root) walk(root);
const ignore = fs.existsSync(path.join(base, '.clawdtrustignore')) ? parseIgnore(fs.readFileSync(path.join(base, '.clawdtrustignore'), 'utf8')) : [];
const sel = selectFiles(all, ignore);
const files = [...sel.dep, ...sel.code].slice(0, 20_000).map(e => { try { return { path: e.path, text: fs.readFileSync(path.join(base, e.path), 'utf8') }; } catch { return null; } }).filter(Boolean);

/* ---------- Analyse ---------- */
const t0 = Date.now();
const proj = await analyzeProject({ files, allPaths: all.map(e => e.path), ignore, excluded: sel.excluded, checkDepsOnline: !flag('--hors-ligne') });
let report = finalize({ kind: 'cli', target: path.basename(root), facts: [[T('Fichiers analysés', 'Files analyzed'), String(files.length)], ...proj.facts], f: proj.f });
report = await think(report, { deadline: Date.now() + 120_000 });
report = localize(report, LANG); // textes du moteur dans la langue demandée

// Fichiers modifiés depuis une référence Git (pull requests)
let changed = null;
if (since) {
  try { changed = new Set(execFileSync('git', ['diff', '--name-only', `${since}...HEAD`], { cwd: base, encoding: 'utf8' }).split('\n').filter(Boolean)); }
  catch { console.error(T(`Impossible de comparer avec ${since} : toutes les alertes sont affichées.`, `Cannot compare with ${since}: all alerts are shown.`)); }
}
let findings = report.f.filter(f => !['ok'].includes(f.sev));
if (flag('--sans-qualite')) findings = findings.filter(f => f.cat !== 'qualite');
if (changed) findings = findings.filter(f => !f.where?.length || f.where.some(w => changed.has(w.replace(/:\d+$/, ''))));
const blocking = findings.filter(f => f.cat !== 'qualite' && (f.cat !== 'licence' || flag('--licences-bloquantes')) && !f.tentative && !f.likelyFp && failOn !== 'jamais' && ORDER.indexOf(f.sev) >= 0 && ORDER.indexOf(f.sev) <= ORDER.indexOf(failOn));

/* ---------- Formats de sortie ---------- */
function sarif() {
  const rules = new Map();
  const level = s => (s === 'crit' || s === 'high' ? 'error' : s === 'med' ? 'warning' : 'note');
  const results = [];
  for (const f of findings) {
    const id = 'CT' + Buffer.from(f.rule || f.title).toString('base64url').slice(0, 12);
    if (!rules.has(id)) rules.set(id, {
      id, name: (f.rule || f.title).slice(0, 120), shortDescription: { text: f.title.slice(0, 200) }, fullDescription: { text: f.why },
      help: { text: `${T('Solution', 'Fix')} : ${f.fix}`, markdown: `**${T('Solution', 'Fix')} :** ${f.fix}${f.kb ? `\n\n${T('Référence', 'Reference')} : [${f.kb.cwe}](${f.kb.url}) · ${f.kb.owasp}` : ''}` },
      properties: { tags: ['security', ...(f.kb ? [f.kb.cwe] : []), f.agent || 'Règle'], 'security-severity': { crit: '9.5', high: '7.5', med: '5.0', low: '2.5' }[f.sev] || '1.0' },
    });
    // GitHub exige un emplacement : un fichier sans numéro de ligne (manifeste) pointe sur la ligne 1
    const locs = (f.where || []).filter(w => /^[\w./@-]+(:\d+)?$/.test(w) && !/\s/.test(w)).slice(0, 10).map(w => {
      const m = w.match(/^(.*?)(?::(\d+))?$/);
      return { physicalLocation: { artifactLocation: { uri: m[1] }, region: { startLine: Number(m[2] || 1) } } };
    });
    if (!locs.length) continue; // constat global sans fichier : visible dans le résumé, pas dans l'onglet Security
    results.push({ ruleId: id, level: level(f.sev), message: { text: `${f.title} : ${f.why}${f.flow && f.snippet ? `\n${T('Chemin', 'Path')} : ${f.snippet.join(' ⟶ ')}` : ''}` }, ...(locs.length ? { locations: locs } : {}) });
  }
  return { $schema: 'https://json.schemastore.org/sarif-2.1.0.json', version: '2.1.0', runs: [{ tool: { driver: { name: 'ClawdTrust', version: VERSION, informationUri: 'https://github.com/ClawdTrust/clawdtrust', rules: [...rules.values()] } }, results }] };
}
function markdown() {
  const sec = findings.filter(f => f.cat !== 'qualite' && !['info'].includes(f.sev));
  const q = findings.filter(f => f.cat === 'qualite');
  const count = s => sec.filter(f => f.sev === s).length;
  let md = `## ClawdTrust · score ${report.score}/100\n\n| ${T('Critique', 'Critical')} | ${T('Élevé', 'High')} | ${T('Moyen', 'Medium')} | ${T('Faible', 'Low')} | ${T('Qualité', 'Quality')} |\n|---|---|---|---|---|\n| ${count('crit')} | ${count('high')} | ${count('med')} | ${count('low')} | ${q.length} |\n\n`;
  if (!sec.length) md += T('Aucun problème de sécurité détecté sur ces fichiers.', 'No security problem detected in these files.') + '\n';
  for (const f of sec.slice(0, 25)) md += `<details><summary><b>${NAMES[f.sev]}</b> · ${f.title}${f.where?.[0] ? ` : <code>${f.where[0]}</code>` : ''}</summary>\n\n${f.why}\n\n**${T('Solution', 'Fix')} :** ${f.fix}${f.autofix ? `\n\n**Correctif prêt** (\`${f.autofix.file}:${f.autofix.line}\`) :\n\n\`\`\`diff\n- ${f.autofix.before.trim()}\n+ ${f.autofix.after.trim()}\n\`\`\`\n_${f.autofix.note || ''}_` : ''}${f.snippet ? `\n\n\`\`\`\n${f.snippet.join('\n')}\n\`\`\`` : ''}${f.kb ? `\n\n${f.kb.cwe} · ${f.kb.owasp}` : ''}\n</details>\n`;
  if (sec.length > 25) md += `\n${T(`… et ${sec.length - 25} autres alertes (voir l'onglet Security / le fichier SARIF).`, `… and ${sec.length - 25} more alerts (see the Security tab / the SARIF file).`)}\n`;
  return md + `\n<sub>ClawdTrust ${VERSION} · ${files.length} ${T('fichiers', 'files')} · ${Date.now() - t0} ms${changed ? T(` · limité aux ${changed.size} fichiers modifiés`, ` · limited to the ${changed.size} changed files`) : ''}</sub>\n`;
}
function text() {
  const lines = [`ClawdTrust ${VERSION} : ${report.target} : score ${report.score}/100 : ${report.head}`, `${files.length} ${T('fichiers', 'files')} ${T('en', 'in')} ${Date.now() - t0} ms${changed ? ` (${T('alertes limitées aux', 'alerts limited to the')} ${changed.size} ${T('f', 'f')}ichiers modifiés)` : ''}`, ''];
  for (const f of findings) {
    lines.push(`[${NAMES[f.sev]}] ${f.title}${f.agent ? `  (${f.agent})` : ''}`);
    if (f.where?.length) lines.push(`   ${f.where.slice(0, 5).join(', ')}${f.where.length > 5 ? ` … +${f.where.length - 5}` : ''}`);
    if (f.flow && f.snippet) f.snippet.forEach(s => lines.push(`     ${s}`));
    lines.push(`   ${T('Solution', 'Fix')} : ${f.fix}`);
    if (f.autofix) lines.push(`   ${T('Correctif prêt', 'Fix ready')} (${f.autofix.file}:${f.autofix.line}) : ${f.autofix.after.trim()}`);
    lines.push('');
  }
  lines.push(blocking.length ? T(`Bloquant : ${blocking.length} alerte(s) de niveau « ${NAMES[failOn]} » ou plus.`, `Blocking: ${blocking.length} alert(s) at level "${NAMES[failOn]}" or higher.`) : T('Aucune alerte bloquante.', 'No blocking alert.'));
  return lines.join('\n');
}
/* ---------- Formats des plateformes ---------- */
const loc = w => { const m = String(w).match(/^([\w./@+-][^\s:]*)(?::(\d+))?$/); return m ? { file: m[1], line: Number(m[2] || 1) } : null; };
const firstLoc = f => (f.where || []).map(loc).find(Boolean);
const SEVW = { crit: 'Critical', high: 'High', med: 'Medium', low: 'Low', pq: 'Medium', info: 'Info' };
const hash = x => { let h = 2166136261; for (const c of x) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); };
const uuid = x => { const a = [hash(x), hash('1' + x), hash('2' + x), hash('3' + x)].join(''); return `${a.slice(0, 8)}-${a.slice(8, 12)}-4${a.slice(13, 16)}-a${a.slice(17, 20)}-${a.slice(20, 32)}`; };
const stamp = d => new Date(d).toISOString().slice(0, 19);
const sec = () => findings.filter(f => f.cat !== 'qualite' && f.sev !== 'info');
// GitLab : rapport SAST (onglet Sécurité des merge requests)
function gitlab() {
  const tool = { id: 'clawdtrust', name: 'ClawdTrust', version: VERSION, vendor: { name: 'ClawdTrust' } };
  return { version: '15.0.7', scan: { analyzer: tool, scanner: tool, type: 'sast', start_time: stamp(t0), end_time: stamp(Date.now()), status: 'success' },
    vulnerabilities: sec().map(f => { const l = firstLoc(f); if (!l) return null; const cwe = f.kb?.cwe?.match(/\d+/)?.[0];
      return { id: uuid(f.title + l.file + l.line), category: 'sast', name: f.title.slice(0, 255), description: f.why, severity: SEVW[f.sev] || 'Unknown', solution: f.fix,
        scanner: { id: 'clawdtrust', name: 'ClawdTrust' }, location: { file: l.file, start_line: l.line },
        identifiers: [cwe ? { type: 'cwe', name: `CWE-${cwe}`, value: cwe, url: `https://cwe.mitre.org/data/definitions/${cwe}.html` } : { type: 'clawdtrust_rule', name: (f.rule || f.title).slice(0, 120), value: hash(f.rule || f.title) }] }; }).filter(Boolean) };
}
// GitLab : rapport Code Quality (annotations dans le diff des merge requests)
function codequality() {
  const S = { crit: 'blocker', high: 'critical', med: 'major', low: 'minor' };
  return findings.map(f => { const l = firstLoc(f); if (!l) return null;
    return { description: `${f.title} : ${f.fix}`, check_name: (f.rule || f.title).slice(0, 120), fingerprint: hash(f.title + l.file + l.line) + hash(l.file), severity: S[f.sev] || 'info', location: { path: l.file, lines: { begin: l.line } } }; }).filter(Boolean);
}
// Bitbucket : rapport Code Insights + annotations
function bitbucket() {
  const s = sec(), c = x => s.filter(f => f.sev === x).length;
  const report = { title: 'ClawdTrust', details: T(`Score ${report_.score}/100 : ${s.length} alerte(s) de sécurité.`, `Score ${report_.score}/100: ${s.length} security alert(s).`), report_type: 'SECURITY', reporter: 'ClawdTrust', result: blocking.length ? 'FAILED' : 'PASSED',
    data: [{ title: 'Score', type: 'NUMBER', value: report_.score }, { title: T('Critiques', 'Critical'), type: 'NUMBER', value: c('crit') }, { title: T('Élevées', 'High'), type: 'NUMBER', value: c('high') }, { title: T('Bloquantes', 'Blocking'), type: 'NUMBER', value: blocking.length }] };
  const B = { crit: 'CRITICAL', high: 'HIGH', med: 'MEDIUM', low: 'LOW', pq: 'MEDIUM' };
  const annotations = s.map(f => { const l = firstLoc(f); if (!l) return null;
    return { external_id: 'ct-' + hash(f.title + l.file + l.line), annotation_type: 'VULNERABILITY', summary: f.title.slice(0, 440), details: `${f.why}\n${T('Solution', 'Fix')} : ${f.fix}`.slice(0, 1990), severity: B[f.sev] || 'LOW', path: l.file, line: l.line }; }).filter(Boolean).slice(0, 1000);
  return { report, annotations };
}
// GitHub : revue de pull request avec commentaires sur les lignes ajoutées
function addedLines() {
  if (!since) return null;
  try {
    const diff = execFileSync('git', ['diff', '-U0', `${since}...HEAD`], { cwd: base, encoding: 'utf8', maxBuffer: 64e6 });
    const map = new Map(); let file = null;
    for (const line of diff.split('\n')) {
      if (line.startsWith('+++ ')) { file = line.slice(4).replace(/^b\//, ''); if (file === '/dev/null') file = null; continue; }
      const m = file && line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
      if (m) { const a = +m[1], n = m[2] === undefined ? 1 : +m[2]; if (!map.has(file)) map.set(file, new Set()); for (let i = 0; i < n; i++) map.get(file).add(a + i); }
    }
    return map;
  } catch { return null; }
}
function prReview() {
  const added = addedLines(), comments = [], seen = new Set();
  for (const f of sec()) for (const w of (f.where || [])) { const l = loc(w);
    if (!l || !added?.get(l.file)?.has(l.line) || seen.has(l.file + l.line)) continue;
    seen.add(l.file + l.line);
    comments.push({ path: l.file, line: l.line, side: 'RIGHT', body: `**ClawdTrust · ${NAMES[f.sev]}** · ${f.title}\n\n${f.why}\n\n**${T('Solution', 'Fix')} :** ${f.fix}${f.autofix && f.autofix.file === l.file && f.autofix.line === l.line ? `\n\n\`\`\`suggestion\n${f.autofix.after}\n\`\`\`` : ''}` });
    if (comments.length >= 40) break; }
  return { event: 'COMMENT', body: comments.length ? T(`ClawdTrust : ${comments.length} alerte(s) sur les lignes modifiées de cette pull request.`, `ClawdTrust: ${comments.length} alert(s) on the lines changed in this pull request.`) : '', comments };
}
const report_ = report;
const render = fmt => fmt === 'json' ? JSON.stringify({ ...report, f: findings, patch: undefined, bloquants: blocking.length }, null, 2) : fmt === 'sarif' ? JSON.stringify(sarif(), null, 2) : fmt === 'markdown' ? markdown() : fmt === 'gitlab' ? JSON.stringify(gitlab(), null, 2) : fmt === 'codequality' ? JSON.stringify(codequality(), null, 2) : fmt === 'bitbucket' ? JSON.stringify(bitbucket(), null, 2) : fmt === 'pr-review' ? JSON.stringify(prReview(), null, 2) : fmt === 'sbom' ? JSON.stringify(sbom(proj.licenses || [], { name: path.basename(root), tool: VERSION }), null, 2) : text();
const many = opt('--sorties', null);
if (many) {
  for (const pair of many.split(',')) { const [fmt, file] = pair.split('='); if (fmt && file) fs.writeFileSync(file, render(fmt)); }
  console.error(T(`ClawdTrust : ${findings.length} constat(s), ${blocking.length} bloquant(s) → ${many}`, `ClawdTrust: ${findings.length} finding(s), ${blocking.length} blocking → ${many}`));
} else {
  const dest = opt('--sortie', null);
  if (dest) { fs.writeFileSync(dest, render(format)); console.error(T(`ClawdTrust : ${findings.length} constat(s), ${blocking.length} bloquant(s) → ${dest}`, `ClawdTrust: ${findings.length} finding(s), ${blocking.length} blocking → ${dest}`)); }
  else console.log(render(format));
}
// Correctifs automatiques appliqués sur demande
if (flag('--fix')) {
  let n = 0;
  for (const [p, text] of proj.fixed || []) { fs.writeFileSync(path.join(base, p), text); n++; }
  const c = findings.filter(f => f.autofix && !f.autofix.shared).length;
  console.error(n ? T(`ClawdTrust : ${c} correctif(s) appliqué(s) dans ${n} fichier(s). Relis le diff (git diff) et lance tes tests.`, `ClawdTrust: ${c} fix(es) applied in ${n} file(s). Review the diff (git diff) and run your tests.`) : T('ClawdTrust : aucun correctif automatique sûr pour ces alertes.', 'ClawdTrust: no safe automatic fix for these alerts.'));
  if (proj.fixed?.size) for (const f of findings) if (f.autofix?.note) console.error(`  · ${f.autofix.file}:${f.autofix.line} : ${f.autofix.note}`);
}
if (opt('--patch', null)) fs.writeFileSync(opt('--patch'), proj.fixPatch || '');
process.exitCode = blocking.length ? 1 : 0;
