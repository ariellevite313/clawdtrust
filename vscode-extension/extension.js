// Extension VS Code ClawdTrust : le moteur tourne dans l'éditeur, rien n'est envoyé.
// - analyse le fichier ouvert / sauvegardé et souligne les failles
// - correctif en un clic (Quick Fix) quand ClawdTrust en a un sûr
// - analyse complète du projet (suivi des données entre fichiers, dépendances, licences)
const vscode = require('vscode');
const path = require('path');
const { pathToFileURL } = require('url');
const { execFile } = require('child_process');

const EN = !/^fr/i.test(vscode.env.language || 'en');   // langue de l'éditeur : français, sinon anglais
const T = (fr, en) => (EN ? en : fr);
process.env.CLAWDTRUST_LEARNING = 'off';        // l'éditeur n'enrichit pas la mémoire partagée
process.env.CLAWDTRUST_MEMOIRE_DISQUE = 'off';

const SUPPORTED = /\.(m?js|cjs|jsx|tsx?|vue|svelte|py|php|java|kt|kts|cs|go|rb|rs|sol|move|lua|luau|gd|cpp|cc|c|h|hpp|swift|dart|scala|tf|ya?ml|json|xml|env|properties|gradle|toml|sh|html?)$|(^|[\\/])(Dockerfile|\.env[\w.-]*)$/i;
const FIXNAME = EN
  ? { 'secret-env': 'move the secret to an environment variable', 'sql-param': 'parameterized SQL query', 'jwt-alg': 'enforce the JWT algorithm', 'xss-text': 'display as text (textContent)', tls: 're-enable TLS verification', 'yaml-safe': 'yaml.safe_load', cookie: 'protect the cookie', debug: 'disable debug mode', 'weak-hash': 'switch to SHA-256' }
  : { 'secret-env': 'déplacer le secret dans une variable d\'environnement', 'sql-param': 'requête SQL paramétrée', 'jwt-alg': 'imposer l\'algorithme du JWT', 'xss-text': 'afficher en texte (textContent)', tls: 'réactiver la vérification TLS', 'yaml-safe': 'yaml.safe_load', cookie: 'protéger le cookie', debug: 'désactiver le mode debug', 'weak-hash': 'passer à SHA-256' };
const RANK = { crit: 0, high: 1, med: 2, pq: 2, low: 3, info: 4 };
const LABEL = EN ? { crit: 'Critical', high: 'High', med: 'Medium', pq: 'Quantum', low: 'Low', info: 'Info' } : { crit: 'Critique', high: 'Élevé', med: 'Moyen', pq: 'Quantique', low: 'Faible', info: 'Info' };

let engine = null, collection, status, timers = new Map(), lastFix = new Map();

async function loadEngine(ctx) {
  if (engine) return engine;
  const base = path.join(ctx.extensionPath, 'engine', 'lib');
  const [gh, brain, i18n] = await Promise.all([import(pathToFileURL(path.join(base, 'github.js')).href), import(pathToFileURL(path.join(base, 'brain.js')).href), import(pathToFileURL(path.join(base, 'i18n.js')).href)]);
  engine = { analyzeCode: gh.analyzeCode, think: brain.think, localize: i18n.localize };
  return engine;
}

const cfg = () => vscode.workspace.getConfiguration('clawdtrust');
const sevOf = s => s === 'crit' || s === 'high' ? vscode.DiagnosticSeverity.Error : s === 'med' || s === 'pq' ? vscode.DiagnosticSeverity.Warning : s === 'low' ? vscode.DiagnosticSeverity.Information : vscode.DiagnosticSeverity.Hint;
const relPath = uri => { const ws = vscode.workspace.getWorkspaceFolder(uri); return (ws ? path.relative(ws.uri.fsPath, uri.fsPath) : path.basename(uri.fsPath)).split(path.sep).join('/'); };

/** Lignes d'un constat qui concernent ce fichier. */
function linesFor(f, rel) {
  const out = [];
  for (const w of f.where || []) {
    const m = String(w).match(/^(?:(?:ligne|line) (\d+)|(.+?):(\d+))$/);
    if (!m) continue;
    if (m[1]) out.push(Number(m[1]));
    else if (m[2] === rel || rel.endsWith('/' + m[2]) || m[2].endsWith('/' + rel)) out.push(Number(m[3]));
  }
  return [...new Set(out)];
}

function toDiagnostics(doc, report, rel) {
  const min = RANK[cfg().get('minimumSeverity')] ?? 3, quality = cfg().get('showQuality');
  const diags = [], fixes = [];
  for (const f of report.f || []) {
    if (f.sev === 'ok' || (f.cat === 'qualite' && !quality) || (f.cat !== 'qualite' && (RANK[f.sev] ?? 4) > min)) continue;
    for (const n of linesFor(f, rel)) {
      if (n < 1 || n > doc.lineCount) continue;
      const line = doc.lineAt(n - 1);
      const start = line.firstNonWhitespaceCharacterIndex;
      const d = new vscode.Diagnostic(new vscode.Range(n - 1, start, n - 1, line.text.length),
        `${f.title}\n${f.why}\n→ ${f.fix}${f.autofix ? T('\n✎ Correctif disponible (Ctrl+. / ⌘.)', '\n✎ Fix available (Ctrl+. / ⌘.)') : ''}`,
        f.cat === 'qualite' ? vscode.DiagnosticSeverity.Hint : sevOf(f.sev));
      d.source = `ClawdTrust · ${f.cat === 'qualite' ? T('Qualité', 'Quality') : LABEL[f.sev] || f.sev}`;
      d.code = f.kb?.cwe ? { value: f.kb.cwe, target: vscode.Uri.parse(f.kb.url) } : undefined;
      if (f.cat === 'qualite') d.tags = [vscode.DiagnosticTag.Unnecessary];
      if (f.autofix && f.autofix.line === n && !f.autofix.shared) { d.clawdFix = f.autofix; fixes.push({ diag: d, fix: f.autofix }); }
      diags.push(d);
    }
  }
  return { diags, fixes };
}

async function scanDocument(ctx, doc, { quiet = false } = {}) {
  if (doc.uri.scheme !== 'file' || !SUPPORTED.test(doc.fileName) || doc.getText().length > 3_000_000) return;
  try {
    const eng = await loadEngine(ctx);
    const rel = relPath(doc.uri);
    let report = eng.analyzeCode(doc.getText() || ' ', rel);
    report = await eng.think(report, { deadline: Date.now() + 5_000 });
    report = eng.localize(report, EN ? 'en' : 'fr');
    const { diags, fixes } = toDiagnostics(doc, report, rel);
    collection.set(doc.uri, diags);
    lastFix.set(doc.uri.toString(), fixes);
    updateStatus(report.score, diags.length);
  } catch (e) {
    if (!/Aucun code/.test(e.message)) { collection.delete(doc.uri); if (!quiet) vscode.window.showWarningMessage(`ClawdTrust : ${e.message}`); }
  }
}

function updateStatus(score, n) {
  status.text = `$(shield) ClawdTrust ${score ?? ''}`;
  status.tooltip = n ? `${n} alerte(s) dans ce fichier, cliquer pour analyser tout le projet` : 'Aucune alerte dans ce fichier, cliquer pour analyser tout le projet';
  status.backgroundColor = score !== undefined && score < 70 ? new vscode.ThemeColor('statusBarItem.warningBackground') : undefined;
  status.show();
}

/* ---------- Correctif en un clic ---------- */
class FixProvider {
  provideCodeActions(doc, range, context) {
    const actions = [];
    for (const d of context.diagnostics) {
      if (!String(d.source || '').startsWith('ClawdTrust')) continue;
      const fix = d.clawdFix || (lastFix.get(doc.uri.toString()) || []).find(x => x.diag.range.start.line === d.range.start.line)?.fix;
      if (fix && doc.lineAt(fix.line - 1).text === fix.before) {
        const a = new vscode.CodeAction(`ClawdTrust : ${T('corriger', 'fix')}, ${FIXNAME[fix.kind] || (fix.file?.endsWith('package.json') || /requirements/.test(fix.file || '') ? T('mettre à jour la dépendance', 'update the dependency') : T('ligne corrigée', 'fixed line'))}`, vscode.CodeActionKind.QuickFix);
        a.edit = new vscode.WorkspaceEdit();
        a.edit.replace(doc.uri, doc.lineAt(fix.line - 1).range, fix.after);
        a.diagnostics = [d]; a.isPreferred = true;
        actions.push(a);
      }
      // Exception assumée : visible dans les rapports ClawdTrust (jamais silencieuse)
      const line = doc.lineAt(d.range.start.line);
      const comment = /\.(py|rb|sh|ya?ml|toml|tf|r)$|Dockerfile/i.test(doc.fileName) ? '#' : /\.(lua|luau|sql)$/i.test(doc.fileName) ? '--' : '//';
      if (!/clawdtrust-ignore/.test(line.text)) {
        const ign = new vscode.CodeAction(T('ClawdTrust : ignorer cette ligne (exception visible dans les rapports)', 'ClawdTrust: ignore this line (exception visible in reports)'), vscode.CodeActionKind.QuickFix);
        ign.edit = new vscode.WorkspaceEdit();
        ign.edit.insert(doc.uri, line.range.end, ` ${comment} clawdtrust-ignore`);
        ign.diagnostics = [d];
        actions.push(ign);
      }
    }
    return actions;
  }
}

async function fixAll(ctx) {
  const ed = vscode.window.activeTextEditor;
  if (!ed) return;
  await scanDocument(ctx, ed.document);
  const fixes = (lastFix.get(ed.document.uri.toString()) || []).filter(x => ed.document.lineAt(x.fix.line - 1).text === x.fix.before);
  if (!fixes.length) return vscode.window.showInformationMessage(T('ClawdTrust : aucun correctif automatique sûr dans ce fichier.', 'ClawdTrust: no safe automatic fix in this file.'));
  const edit = new vscode.WorkspaceEdit();
  for (const { fix } of fixes) edit.replace(ed.document.uri, ed.document.lineAt(fix.line - 1).range, fix.after);
  await vscode.workspace.applyEdit(edit);
  vscode.window.showInformationMessage(T(`ClawdTrust : ${fixes.length} correctif(s) appliqué(s). Relis les changements et lance tes tests.`, `ClawdTrust: ${fixes.length} fix(es) applied. Review the changes and run your tests.`));
  await scanDocument(ctx, ed.document);
}

/* ---------- Analyse complète du projet (moteur en ligne de commande) ---------- */
function scanWorkspace(ctx) {
  const ws = vscode.workspace.workspaceFolders?.[0];
  if (!ws) return vscode.window.showWarningMessage(T('ClawdTrust : ouvre un dossier pour analyser le projet.', 'ClawdTrust: open a folder to analyze the project.'));
  const cli = path.join(ctx.extensionPath, 'engine', 'cli.js');
  const args = [cli, ws.uri.fsPath, '--format', 'json', '--echec-si', 'jamais', '--lang', EN ? 'en' : 'fr', ...(cfg().get('offline') ? ['--hors-ligne'] : [])];
  return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: T('ClawdTrust analyse le projet…', 'ClawdTrust is analyzing the project…'), cancellable: false }, () => new Promise(resolve => {
    execFile(process.execPath, args, { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, maxBuffer: 256e6, timeout: 600_000 }, async (err, stdout) => {
      try {
        const report = JSON.parse(stdout);
        collection.clear();
        const byFile = new Map();
        for (const f of report.f) for (const w of f.where || []) { const m = String(w).match(/^(.+?):(\d+)$/); if (m) byFile.set(m[1], true); }
        for (const rel of byFile.keys()) {
          const uri = vscode.Uri.file(path.join(ws.uri.fsPath, rel));
          try { const doc = await vscode.workspace.openTextDocument(uri); const { diags, fixes } = toDiagnostics(doc, report, rel); collection.set(uri, diags); lastFix.set(uri.toString(), fixes); } catch { /* fichier supprimé */ }
        }
        updateStatus(report.score, report.f.length);
        const sec = report.f.filter(f => f.cat !== 'qualite' && ['crit', 'high'].includes(f.sev)).length;
        vscode.window.showInformationMessage(T(`ClawdTrust : score ${report.score}/100, ${report.head}${sec ? ` (${sec} alerte(s) grave(s), voir l'onglet Problèmes)` : ''}`, `ClawdTrust: score ${report.score}/100, ${report.head}${sec ? ` (${sec} serious alert(s), see the Problems tab)` : ''}`), T('Voir les problèmes', 'Show problems')).then(c => c && vscode.commands.executeCommand('workbench.actions.view.problems'));
      } catch { vscode.window.showErrorMessage(T(`ClawdTrust : l'analyse du projet a échoué${err ? ` (${String(err.message).slice(0, 200)})` : ''}.`, `ClawdTrust: the project analysis failed${err ? ` (${String(err.message).slice(0, 200)})` : ''}.`)); }
      resolve();
    });
  }));
}

function activate(ctx) {
  collection = vscode.languages.createDiagnosticCollection('clawdtrust');
  status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  status.command = 'clawdtrust.scanWorkspace';
  updateStatus(undefined, 0);
  const later = (doc, ms) => { clearTimeout(timers.get(doc.uri.toString())); timers.set(doc.uri.toString(), setTimeout(() => scanDocument(ctx, doc, { quiet: true }), ms)); };
  ctx.subscriptions.push(collection, status,
    vscode.languages.registerCodeActionsProvider({ scheme: 'file' }, new FixProvider(), { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }),
    vscode.workspace.onDidSaveTextDocument(doc => cfg().get('scanOnSave') && later(doc, 50)),
    vscode.workspace.onDidOpenTextDocument(doc => cfg().get('scanOnOpen') && later(doc, 300)),
    vscode.workspace.onDidCloseTextDocument(doc => { collection.delete(doc.uri); lastFix.delete(doc.uri.toString()); }),
    vscode.commands.registerCommand('clawdtrust.scanFile', () => vscode.window.activeTextEditor && scanDocument(ctx, vscode.window.activeTextEditor.document)),
    vscode.commands.registerCommand('clawdtrust.scanWorkspace', () => scanWorkspace(ctx)),
    vscode.commands.registerCommand('clawdtrust.fixAll', () => fixAll(ctx)),
    vscode.commands.registerCommand('clawdtrust.clear', () => { collection.clear(); lastFix.clear(); updateStatus(undefined, 0); }),
  );
  if (cfg().get('scanOnOpen')) for (const doc of vscode.workspace.textDocuments) later(doc, 500);
}
function deactivate() { for (const t of timers.values()) clearTimeout(t); }
module.exports = { activate, deactivate, _test: { linesFor, toDiagnostics } };
