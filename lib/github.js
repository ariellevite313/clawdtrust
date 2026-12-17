// Analyse d'un dépôt GitHub public à partir de son lien. Le code est lu, jamais exécuté.
import { F, finalize } from './report.js';
import { scanText, hitsToFindings, RULES } from './rules.js';
import { analyzeProject, selectFiles, parseIgnore } from './project.js';
import { autofix } from './autofix.js';
import { lookalikes } from './lookalike.js';
import { analyzeTaint } from './taint.js';
import { runAgents } from './agents.js';
import { analyzeQuality, cleanupPatch, unusedFunctions } from './quality.js';
import { pool, fetchRetry, budget } from './net.js';
import { UserError } from './errors.js';
import { githubToken } from './context.js';

const MAX_FILES = 400;

async function gh(path) {
  const headers = { 'user-agent': 'ClawdTrust-Scanner', accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
  const tok = githubToken();
  if (tok) headers.authorization = `Bearer ${tok}`;
  const r = await fetchRetry(`https://api.github.com${path}`, { headers });
  if (r.status === 404) throw new UserError(tok ? 'Dépôt introuvable, ou ton compte GitHub n\'y a pas accès.' : 'Dépôt introuvable ou privé. Pour un dépôt privé, connecte ton compte GitHub.', 404);
  if (r.status === 403 || r.status === 429) throw new UserError('Limite GitHub atteinte. Réessaie dans une heure, ou ajoute un GITHUB_TOKEN au serveur.', 429);
  if (r.status === 409) throw new UserError('Ce dépôt est vide.');
  if (!r.ok) throw new UserError(`GitHub ne répond pas correctement (HTTP ${r.status}). Réessaie plus tard.`, 502);
  return r.json();
}

export function parseRepo(input) {
  const m = String(input || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([^?#]+))?\/?(?:[?#].*)?$/i);
  if (!m) throw new UserError('Lien GitHub non reconnu. Exemple : https://github.com/proprietaire/projet');
  const rest = m[3] ? decodeURIComponent(m[3]).split('/') : [];
  return { owner: m[1], repo: m[2], ref: rest[0] || null, sub: rest.slice(1).join('/') };
}

export async function analyzeRepo(input) {
  const { owner, repo, ref, sub } = parseRepo(input);
  const meta = await gh(`/repos/${owner}/${repo}`);
  const branch = ref || meta.default_branch;
  const tree = await gh(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const blobs = (tree.tree || []).filter(t => t.type === 'blob' && (!sub || t.path.startsWith(sub + '/')));
  if (!blobs.length) throw new UserError(sub ? 'Aucun fichier dans ce dossier.' : 'Ce dépôt est vide.');
  const paths = blobs.map(b => b.path);
  const raw = p => `https://raw.githubusercontent.com/${owner}/${repo}/${branch.split('/').map(encodeURIComponent).join('/')}/${p.split('/').map(encodeURIComponent).join('/')}`;

  // Dépôt privé : les fichiers bruts demandent aussi le jeton
  const rawOpts = githubToken() && meta.private ? { headers: { authorization: `Bearer ${githubToken()}`, 'user-agent': 'ClawdTrust-Scanner' } } : {};
  let ignore = [];
  if (paths.includes('.clawdtrustignore')) {
    const r = await fetchRetry(raw('.clawdtrustignore'), rawOpts, { tries: 2, timeout: 8000 }).catch(() => null);
    if (r?.ok) ignore = parseIgnore(await r.text());
  }
  const sel = selectFiles(blobs.map(b => ({ path: b.path, size: b.size })), ignore);
  const todo = [...sel.dep, ...sel.code.slice(0, MAX_FILES)];

  // Budget : on s'arrête avant la limite de 60 s de l'hébergeur et on rend un résultat partiel.
  const time = budget(34_000);
  let failed = 0, bytes = 0;
  const files = (await pool(todo, 8, async b => {
    const r = await fetchRetry(raw(b.path), rawOpts, { tries: 2, timeout: 10_000 });
    if (!r.ok) { failed++; return null; }
    const text = await r.text();
    bytes += text.length;
    return { path: b.path, text };
  }, () => time.left() < 12_000 || bytes > 25_000_000)).filter(x => x && x.text !== undefined);

  const proj = await analyzeProject({ files, allPaths: paths, ignore, excluded: sel.excluded });
  const f = proj.f;
  const read = files.length;

  // Historique Git : secrets supprimés mais toujours récupérables
  const hist = githubToken() && time.left() > 6_000 ? await scanHistory(owner, repo, branch, time).catch(() => null) : null;
  if (hist?.found.length) f.push(F('crit', 'Secret supprimé mais encore dans l\'historique Git', 'Ce secret a été retiré du code, mais il reste lisible dans un ancien commit. N\'importe qui peut le récupérer.', 'Considérer le secret comme compromis et le changer. Nettoyer l\'historique avec git filter-repo si nécessaire.', hist.found));
  else if (!githubToken()) f.push(F('info', 'Historique Git non vérifié', 'Sans jeton GitHub, le serveur ne peut pas relire les anciens commits.', 'Ajouter un GITHUB_TOKEN au serveur ClawdTrust pour activer cette vérification.'));

  // Contexte du dépôt
  const ageDays = (Date.now() - new Date(meta.created_at)) / 864e5;
  if (ageDays < 14) f.push(F('med', 'Dépôt très récent', `Créé il y a ${Math.max(1, Math.round(ageDays))} jour(s). Les arnaques utilisent souvent des dépôts neufs.`, 'Vérifier l\'historique des commits et l\'identité des auteurs.'));
  if (!meta.license) f.push(F('low', 'Pas de licence', 'Sans licence, les droits d\'utilisation du code ne sont pas clairs.', 'Ajouter un fichier LICENSE (MIT, Apache-2.0…).'));
  if (meta.archived) f.push(F('info', 'Dépôt archivé', 'Le projet n\'est plus maintenu : les failles ne seront plus corrigées.', 'Ne pas utiliser en production sans reprendre la maintenance.'));
  if (!paths.some(p => /(^|\/)SECURITY\.md$/i.test(p))) f.push(F('low', 'Pas de politique de sécurité', 'Les chercheurs ne savent pas comment signaler une faille en privé.', 'Ajouter un fichier SECURITY.md avec un contact.'));
  if (time.over()) f.push(F('info', 'Temps d\'analyse écoulé', `L'analyse s'est arrêtée après ${read} fichiers pour respecter le délai maximal.`, 'Relancer sur un sous-dossier (…/tree/branche/dossier) ou envoyer le projet en ZIP.'));
  if (failed) f.push(F('info', `${failed} fichier(s) illisible(s)`, 'GitHub n\'a pas renvoyé ces fichiers.', 'Relancer l\'analyse un peu plus tard.'));
  if (tree.truncated || sel.code.length > MAX_FILES || read < todo.length) f.push(F('info', 'Analyse partielle', `${read} fichiers lus sur ${blobs.length} (fichiers trop gros, générés ou non textuels ignorés). Les fichiers liés à la sécurité (authentification, paiement, réseau) sont lus en priorité.`, 'Pour un gros projet, envoyer un ZIP : l\'analyse est plus rapide et plus complète.'));

  const facts = [
    ['Dépôt', `${meta.full_name}`], ['Branche', branch + (sub ? ` · ${sub}/` : '')],
    ['Fichiers lus', `${read} / ${blobs.length}`], ['Étoiles', String(meta.stargazers_count)],
    ['Dernière mise à jour', new Date(meta.pushed_at).toLocaleDateString('fr-FR')],
    ...proj.facts,
    ['Historique', hist ? `${hist.commits} commits récents relus` : 'non relu'],
  ];
  return { ...finalize({ kind: 'repo', target: meta.html_url, facts, f }), ...(proj.patch ? { patch: proj.patch } : {}), ...(proj.fixPatch ? { fixPatch: proj.fixPatch } : {}) };
}

export { parseIgnore };

/** Relit les lignes SUPPRIMÉES des derniers commits à la recherche de secrets. */
const SECRET_RULES = RULES.filter(r => (r[0] === 'crit' || r[0] === 'high') && /clé|secret|phrase|mot de passe|webhook|jwt/i.test(r[2]));
async function scanHistory(owner, repo, branch, time) {
  const commits = await gh(`/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(branch)}&per_page=20`);
  const found = [];
  let n = 0;
  await pool(commits, 4, async c => {
    const d = await gh(`/repos/${owner}/${repo}/commits/${c.sha}`);
    n++;
    for (const file of d.files || []) {
      for (const line of String(file.patch || '').split('\n')) {
        if (!line.startsWith('-') || line.startsWith('---')) continue;
        for (const r of SECRET_RULES) {
          const m = r[1].exec(line.slice(1, 3000));
          if (m && (!r[5] || r[5](m)) && found.length < 20) found.push(`${c.sha.slice(0, 7)} · ${file.filename} (${r[2]})`);
        }
      }
    }
  }, () => time.left() < 6_000);
  return { found: [...new Set(found)], commits: n };
}

/** Code collé directement. */
export function analyzeCode(text, name = 'code') {
  const t = String(text || '');
  if (!t.trim()) throw new UserError('Aucun code à analyser.');
  if (t.length > 3_000_000) throw new UserError('Code trop long (3 Mo maximum).');
  // Devine l'extension pour activer les bons agents
  const ext = /<\?php/.test(t) ? '.php' : /^\s*(def |import |from \w+ import)/m.test(t) ? '.py' : /\bOnServerEvent\b|\blocal\s+\w+\s*=/.test(t) ? '.lua' : /\busing UnityEngine|\bnamespace\b.*\{|public class/.test(t) ? '.cs' : /#include\s*</.test(t) ? '.cpp' : /extends Node|func _ready/.test(t) ? '.gd' : '.js';
  const path = name.includes('.') ? name : `${name}${ext}`;
  const flows = analyzeTaint(t, path);
  const flowAt = new Set(flows.flatMap(x => x.where));
  const rules = hitsToFindings(scanText(t, undefined, new Map(), path)).map(x => {
    const rest = (x.where || []).filter(w => !flowAt.has(w.replace(/^ligne /, `${path}:`)));
    return rest.length ? { ...x, where: rest } : null;
  }).filter(Boolean);
  const flagged = new Set([...flowAt, ...rules.flatMap(x => (x.where || []).map(w => w.replace(/^ligne /, `${path}:`)))]);
  const agents = runAgents(path, t, {}, flagged);
  const q = analyzeQuality(path, t);
  const f = [...flows, ...rules, ...agents, ...lookalikes([{ path, text: t }]), ...q.f, ...unusedFunctions([{ path, text: t }])];
  const patch = cleanupPatch(path, t, q.remove);
  const af = autofix(f, [{ path, text: t }], { defaultPath: path });
  return { ...finalize({ kind: 'code', target: `${t.split('\n').length} lignes collées`, f, sub: f.length ? undefined : 'Aucun motif à risque trouvé dans ce code.' }), ...(patch ? { patch } : {}), ...(af.patch ? { fixPatch: af.patch } : {}) };
}
