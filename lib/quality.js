// Agent Qualité : repère les lignes inutiles et le code qui alourdit un projet.
// Ces constats n'abaissent PAS le score de sécurité : ils sont rangés à part (cat: 'qualite').
// Pour les nettoyages sûrs (imports inutilisés, restes de debug, code commenté), il prépare un correctif.
import { F } from './report.js';
import { mask } from './knowledge.js';

const LIFECYCLE = new Set(['main', 'Start', 'Awake', 'Update', 'FixedUpdate', 'LateUpdate', 'OnEnable', 'OnDisable', 'OnDestroy', 'OnGUI', 'OnTriggerEnter', 'OnCollisionEnter', 'OnTriggerEnter2D', 'OnCollisionEnter2D', 'OnValidate', 'Reset', '_ready', '_process', '_physics_process', '_input', '_unhandled_input', '_init', '_draw', '_enter_tree', '_exit_tree', 'BeginPlay', 'Tick', 'setup', 'teardown', 'handler', 'default', 'render', 'constructor', 'init', 'load', 'unload', 'get', 'post', 'put', 'patch', 'delete']);
const lang = p => /\.(js|mjs|cjs|jsx|ts|tsx)$/i.test(p) ? 'js' : /\.py$/i.test(p) ? 'py' : /\.(cs|java|kt|go|c|cc|cpp|h|hpp|php|rs|swift|dart)$/i.test(p) ? 'c' : /\.luau?$/i.test(p) ? 'lua' : /\.gd$/i.test(p) ? 'gd' : null;
const Q = (sev, title, why, fix, where, extra = {}) => Object.assign(F(sev, title, why, fix, where), { cat: 'qualite', rule: title, agent: 'Agent Qualité', ...extra });
const count = (text, name) => (text.match(new RegExp(`(?<![\\w$])${name.replace(/[$]/g, '\\$')}(?![\\w$])`, 'g')) || []).length;
const isComment = (l, L) => L === 'py' || L === 'gd' ? /^\s*#/.test(l) : L === 'lua' ? /^\s*--/.test(l) : /^\s*(\/\/|\*|\/\*)/.test(l);
const commentBody = l => l.replace(/^\s*(\/\/+|#+|--+|\/?\*+\/?)\s?/, '');
const PROSE = /^[A-Z]?[a-zà-ü]+(\s+[A-Za-zà-ü'’,]+){4,}|copyright|licen[cs]e|spdx|@param|@returns?|warranty|https?:\/\//i;
const looksLikeCode = s => !PROSE.test(s.trim()) && /[;{}]\s*$|^\s*(if|for|while|return|const|let|var|def|function|import|from|print|console\.|await|self\.|this\.)\b|^\s*[\w.$[\]]+\s*(=|\+=|\()/.test(s) && !/^\s*(TODO|FIXME|NOTE|https?:|@\w+|eslint|prettier|type:|-)/i.test(s);

/** Analyse d'un fichier. Retourne { f, remove: Set de numéros de lignes à supprimer sans risque }. */
export function analyzeQuality(path, text) {
  const L = lang(path);
  if (!L || /(^|\/)(tests?|__tests__|spec|examples?|docs?|fixtures?|mocks?)\//i.test(path)) return { f: [], remove: new Set() };
  const lines = String(text).split(/\r?\n/);
  if (lines.length > 30_000) return { f: [], remove: new Set() };
  const f = [], remove = new Set();
  const at = i => `${path}:${i + 1}`;
  const snip = i => lines.slice(Math.max(0, i - 1), i + 2).map((l, j) => `${Math.max(1, i) + j} ${mask(l)}`);

  // 1. Imports inutilisés (JS/TS, Python)
  const unused = [];
  lines.forEach((l, i) => {
    let names = [];
    if (L === 'js') {
      let m = l.match(/^\s*import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?(?:\*\s+as\s+(\w+))?\s+from\s+["'][^"']+["'];?\s*$/);
      if (m) names = [m[1], m[3], ...(m[2] || '').split(',').map(x => x.trim().split(/\s+as\s+/).pop())].filter(Boolean);
      m = l.match(/^\s*(?:const|let|var)\s+(?:(\w+)|\{([^}]*)\})\s*=\s*require\(["'][^"']+["']\);?\s*$/);
      if (m) names = [m[1], ...(m[2] || '').split(',').map(x => x.trim().split(':').pop().trim())].filter(Boolean);
      if (/^\s*import\s+type\b/.test(l)) names = [];
    } else if (L === 'py') {
      let m = l.match(/^(?:from\s+[\w.]+\s+)?import\s+([\w.,\s]+?)(?:\s*#.*)?$/);
      if (m && !/__future__/.test(l)) names = m[1].split(',').map(x => x.trim().split(/\s+as\s+/).pop().split('.')[0]).filter(x => x && x !== '*');
    }
    if (!names.length) return;
    const rest = lines.filter((_, k) => k !== i).join('\n');
    const dead = names.filter(n => /^[A-Za-z_$][\w$]*$/.test(n) && count(rest, n) === 0 && !(L === 'py' && /__all__/.test(rest)) && !(L === 'js' && /^React$/.test(n)));
    if (!dead.length) return;
    unused.push({ i, dead });
    if (dead.length === names.length) remove.add(i + 1); // ligne entière supprimable
  });
  if (unused.length) f.push(Q('low', `${unused.reduce((s, u) => s + u.dead.length, 0)} import(s) inutilisé(s)`, `Importés mais jamais utilisés : ${unused.flatMap(u => u.dead).slice(0, 12).join(', ')}. Ils alourdissent le chargement et brouillent la lecture.`, 'Supprimer ces imports (correctif proposé ci-dessous).', unused.map(u => at(u.i)), { snippet: snip(unused[0].i) }));

  // 2. Restes de debug
  const debug = [];
  lines.forEach((l, i) => {
    if ((L === 'js' && /^\s*(console\.(log|debug|dir|table|trace)\(.*\);?|debugger;?)\s*$/.test(l)) || (L === 'py' && /^\s*(print\(.*\)|breakpoint\(\)|pdb\.set_trace\(\)|import pdb.*)\s*$/.test(l) && !/file\s*=/.test(l)) || (L === 'c' && /^\s*(Debug\.Log\(.*\);|System\.out\.println\(.*\);|var_dump\(.*\);|print_r\(.*\);|dd\(.*\);|UE_LOG\(\s*LogTemp.*\);)\s*$/.test(l)) || (L === 'gd' && /^\s*print\(.*\)\s*$/.test(l)) || (L === 'lua' && /^\s*print\(.*\)\s*$/.test(l))) {
      debug.push(i); remove.add(i + 1);
    }
  });
  // un script en ligne de commande a le droit d'afficher : on ne signale que s'il y en a beaucoup
  const isCli = /^#!|if __name__ == ["']__main__["']|process\.argv/.test(text);
  if (debug.length && !(isCli && debug.length < 20)) f.push(Q('low', `${debug.length} ligne(s) de debug oubliée(s)`, 'Des console.log / print / Debug.Log restent dans le code : ils ralentissent (surtout dans un Update de jeu), polluent les journaux et peuvent afficher des données sensibles.', 'Les supprimer, ou passer par un logger avec niveaux (désactivé en production).', debug.map(at), { snippet: snip(debug[0]) }));

  // 3. Code commenté (blocs de 3 lignes ou plus qui ressemblent à du code)
  for (let i = 0; i < lines.length; i++) {
    if (!isComment(lines[i], L) || !looksLikeCode(commentBody(lines[i]))) continue;
    let j = i;
    while (j + 1 < lines.length && isComment(lines[j + 1], L) && (looksLikeCode(commentBody(lines[j + 1])) || !commentBody(lines[j + 1]).trim())) j++;
    const codeLines = lines.slice(i, j + 1).filter(x => looksLikeCode(commentBody(x))).length;
    if (j - i >= 2 && codeLines >= 2) {
      f.push(Q('info', `Bloc de code commenté (${j - i + 1} lignes)`, 'Du code mis en commentaire « au cas où » : il vieillit, trompe le lecteur, et Git garde déjà l\'historique.', 'Supprimer le bloc (Git permet de le retrouver si besoin).', [at(i)], { snippet: lines.slice(i, Math.min(j + 1, i + 4)).map((l, k) => `${i + 1 + k} ${mask(l)}`) }));
      for (let k = i; k <= j; k++) remove.add(k + 1);
    }
    i = j;
  }

  // 4. Code inatteignable après return / throw / break / continue
  const indent = s => s.match(/^\s*/)[0].replace(/\t/g, '    ').length;
  lines.forEach((l, i) => {
    if (!/^\s*(return\b[^;{]*;?|throw\b.*;?|break;?|continue;?|raise\b.*|exit\(\)|os\.exit\(.*\))\s*$/.test(l)) return;
    if (L === 'js' && /^\s*return\s*$/.test(l)) return; // return suivi d'une valeur à la ligne : ASI, on ne juge pas
    let k = i + 1;
    while (k < lines.length && (!lines[k].trim() || isComment(lines[k], L))) k++;
    const next = lines[k];
    if (!next || indent(next) !== indent(l)) return;
    if (/^\s*([})\]]|case\b|default\b|else\b|elif\b|except\b|catch\b|finally\b|end\b|#|<\/|@|def\b|func\b|function\b|class\b|static\b|public\b|private\b|protected\b|async\b|export\b)/.test(next)) return;
    f.push(Q('med', 'Code inatteignable', `La ligne ${k + 1} ne s'exécutera jamais : elle suit un « ${l.trim().split(/[\s(;]/)[0]} » dans le même bloc. Souvent le signe d'un bug (une vérification qu'on croit active ne l'est pas).`, 'Supprimer ce code, ou le déplacer avant le return/throw si il devait s\'exécuter.', [at(k)], { snippet: [`${i + 1} ${mask(l)}`, `${k + 1} ${mask(next)}`] }));
  });

  // 5. Conditions toujours vraies / fausses, erreurs avalées
  lines.forEach((l, i) => {
    if (/\b(if|while)\s*\(\s*(true|false|0|1)\s*\)|^\s*(if|while)\s+(True|False|0|1)\s*:/.test(l) && !/while\s*\(\s*(true|1)\s*\)|while\s+(True|1)\s*:/.test(l))
      f.push(Q('low', 'Condition toujours identique', 'Cette condition ne dépend de rien : une des deux branches est du code mort.', 'Retirer la condition et la branche qui ne s\'exécute jamais.', [at(i)], { snippet: snip(i) }));
    if (/catch\s*(\([^)]*\))?\s*\{\s*\}|^\s*except(\s+\w+(\s+as\s+\w+)?)?\s*:\s*pass\s*$/.test(l) || (/^\s*except(\s+[\w.]+(\s+as\s+\w+)?)?\s*:\s*$/.test(l) && /^\s*pass\s*$/.test(lines[i + 1] || '')))
      f.push(Q('med', 'Erreur avalée en silence', 'Le bloc catch/except est vide : quand quelque chose échoue (paiement, sauvegarde, connexion), personne ne le saura et les données peuvent rester incohérentes.', 'Au minimum journaliser l\'erreur ; idéalement la traiter ou la remonter.', [at(i)], { snippet: snip(i) }));
  });

  // 6. Complexité : fichiers et fonctions trop longs, imbrication profonde
  if (lines.length > 1500) f.push(Q('info', `Fichier très long (${lines.length} lignes)`, 'Un fichier aussi long est difficile à relire et cache souvent du code mort ou dupliqué.', 'Le découper par responsabilité.', [at(0)]));
  let maxDepth = 0, depthLine = 0, d = 0;
  if (L !== 'py' && L !== 'gd') lines.forEach((l, i) => { if (l.length > 3000) return; for (const c of l.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, '')) { if (c === '{') { d++; if (d > maxDepth) { maxDepth = d; depthLine = i; } } else if (c === '}') d = Math.max(0, d - 1); } });
  if (maxDepth >= 7) f.push(Q('info', `Imbrication très profonde (${maxDepth} niveaux)`, 'Du code imbriqué sur autant de niveaux est difficile à tester et cache des cas oubliés.', 'Sortir tôt des fonctions (return précoce) et extraire des sous-fonctions.', [at(depthLine)], { snippet: snip(depthLine) }));

  // 7. TODO / FIXME
  const todo = lines.map((l, i) => (/\b(TODO|FIXME|HACK|XXX)\b/.test(l) && isComment(l, L) ? i : -1)).filter(i => i >= 0);
  if (todo.length >= 3) f.push(Q('info', `${todo.length} TODO / FIXME en attente`, 'Des tâches notées dans le code et jamais faites : certaines concernent parfois la sécurité.', 'Les relire, les transformer en tickets, ou les traiter.', todo.slice(0, 10).map(at)));

  return { f, remove };
}

/** Fonctions déclarées et jamais appelées dans tout le projet (fonctions de premier niveau seulement). */
export function unusedFunctions(files) {
  const all = files.map(x => x.text).join('\n');
  const out = [];
  for (const { path, text } of files) {
    const L = lang(path);
    if (!L || /(^|\/)(tests?|__tests__|spec|examples?)\//.test(path)) continue;
    const lines = text.split(/\r?\n/);
    lines.forEach((l, i) => {
      const m = L === 'js' ? l.match(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(|^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/) : L === 'py' ? l.match(/^def\s+([A-Za-z_]\w*)\s*\(/) : L === 'lua' ? l.match(/^local\s+function\s+([A-Za-z_]\w*)\s*\(/) : null;
      if (!m) return;
      const name = m[1] || m[2];
      if (LIFECYCLE.has(name) || name.startsWith('_') || /^(test|on[A-Z]|handle[A-Z])/.test(name)) return;
      if (/^\s*@/.test(lines[i - 1] || '')) return; // décorateur (route, tâche…) : appelée par le framework
      if (count(all, name) > 1) return;
      out.push(Q('low', 'Fonction jamais utilisée', `« ${name} » est déclarée mais n'est appelée nulle part dans le projet.`, 'La supprimer si elle n\'est plus utile (vérifier qu\'elle n\'est pas appelée par un outil externe).', [`${path}:${i + 1}`], { snippet: [`${i + 1} ${mask(l)}`] }));
    });
  }
  return out;
}

/** Blocs de 6 lignes ou plus identiques à plusieurs endroits. */
export function duplicates(files) {
  const seen = new Map();
  const W = 6;
  for (const { path, text } of files) {
    if (!lang(path)) continue;
    const lines = text.split(/\r?\n/).map(l => l.trim());
    for (let i = 0; i + W <= lines.length; i++) {
      const win = lines.slice(i, i + W);
      if (win.some(l => l.length < 4) || win.join('').length < 180 || win.every(l => /^[})\]];?$|^(import|from|#include|using)\b/.test(l))) continue;
      const k = win.join('\n');
      const list = seen.get(k) || [];
      if (!list.some(x => x.path === path && Math.abs(x.i - i) < W)) list.push({ path, i });
      seen.set(k, list);
    }
  }
  const out = [], used = new Set();
  for (const [k, list] of seen) {
    if (list.length < 2) continue;
    const id = `${list[0].path}:${Math.floor(list[0].i / W)}`;
    if (used.has(id)) continue;
    used.add(id);
    out.push(Q('info', 'Code dupliqué', `Le même bloc de ${W} lignes ou plus apparaît ${list.length} fois. Une correction faite à un endroit sera oubliée ailleurs (y compris une correction de sécurité).`, 'Regrouper ce code dans une fonction commune.', list.slice(0, 6).map(x => `${x.path}:${x.i + 1}`), { snippet: k.split('\n').slice(0, 4).map((l, j) => `${list[0].i + 1 + j} ${mask(l)}`) }));
    if (out.length >= 15) break;
  }
  return out;
}

/** Correctif « nettoyage » au format diff unifié, pour les suppressions sans risque. */
export function cleanupPatch(path, text, remove) {
  if (!remove.size) return '';
  const lines = String(text).split(/\r?\n/);
  const hunks = [];
  [...remove].sort((a, b) => a - b).forEach(n => {
    const last = hunks[hunks.length - 1];
    if (last && n - last.end <= 3) { last.end = n; last.del.add(n); } else hunks.push({ start: n, end: n, del: new Set([n]) });
  });
  let out = `--- a/${path}\n+++ b/${path}\n`, shift = 0;
  for (const h of hunks) {
    const a = Math.max(1, h.start - 2), b = Math.min(lines.length, h.end + 2);
    const body = [];
    for (let n = a; n <= b; n++) body.push((h.del.has(n) ? '-' : ' ') + lines[n - 1]);
    const oldLen = b - a + 1, newLen = oldLen - h.del.size;
    out += `@@ -${a},${oldLen} +${a - shift},${newLen} @@\n${body.join('\n')}\n`;
    shift += h.del.size;
  }
  return out;
}
