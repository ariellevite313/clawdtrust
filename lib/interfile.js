// Suivi des données ENTRE fonctions et ENTRE fichiers.
// 1. On cartographie toutes les fonctions du projet (parse.js).
// 2. Pour chacune, on regarde si un de ses paramètres finit dans une fonction dangereuse : c'est son « résumé ».
//    (ex. db.js : runQuery(sql) → requête SQL)  On répète pour suivre les chaînes : A appelle B qui appelle C.
// 3. On repère les fonctions qui RENVOIENT une donnée utilisateur (ex. getSearch(req) → req.query.q).
// 4. Dernier passage sur chaque fichier : un appel runQuery(saisieUtilisateur) dans routes.js devient
//    une alerte « entre fichiers », avec le chemin complet jusqu'à la ligne dangereuse de db.js.
import { parseFile } from './parse.js';
import { analyzeTaint, SINKS } from './taint.js';

const STOP = new Set(['get', 'set', 'run', 'main', 'init', 'handle', 'handler', 'render', 'update', 'query', 'execute', 'send', 'call', 'apply', 'bind', 'then', 'catch', 'push', 'map', 'filter', 'reduce', 'log', 'emit', 'on', 'use', 'next', 'resolve', 'reject', 'write', 'read', 'open', 'close', 'start', 'stop', 'test', 'load', 'save', 'create', 'delete', 'remove', 'find', 'parse', 'format', 'toString', 'constructor', 'default', 'index', 'module', 'require']);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// le sink propre au langage du fichier (ex. le conseil Java pour un .java, le conseil général sinon)
const sinkFor = (id, path) => SINKS.find(s => s.id === id && (!s.ext || s.ext.test(path))) || SINKS.find(s => s.id === id && !s.ext) || SINKS.find(s => s.id === id) || {};
const baseTitle = (id, path) => sinkFor(id, path).title || 'Flux dangereux';
const short = t => t.replace(/^Flux dangereux : /, '');

export function crossFileTaint(files, { maxFunctions = 4000 } = {}) {
  const parsed = files.map(f => ({ ...f, info: parseFile(f.path, f.text) }));
  const fns = parsed.flatMap(p => p.info.functions.map(fn => ({ ...fn, text: p.text })))
    .filter(fn => fn.name.length >= 4 && !STOP.has(fn.name) && fn.end > fn.start).slice(0, maxFunctions);
  const byName = new Map();
  for (const fn of fns) byName.set(fn.name, [...(byName.get(fn.name) || []), fn]);
  const names = [...byName.keys()].filter(n => byName.get(n).length <= 2); // noms ambigus ignorés

  // Fonctions qui renvoient une donnée utilisateur
  const sourceFns = new Set();
  let extraSources = null;
  for (let round = 0; round < 2; round++) {
    for (const n of names) for (const fn of byName.get(n)) {
      if (sourceFns.has(n)) continue;
      const r = analyzeTaint(fn.text, fn.path, { range: [fn.start, fn.end], returns: true, extraSources });
      if (r.returns.some(x => x.seed === null)) sourceFns.add(n);
    }
    extraSources = sourceFns.size ? new RegExp(`(?<![\\w$.])(${[...sourceFns].map(reEsc).join('|')})\\s*\\(`) : null;
  }

  // Résumés : paramètre i → sink (3 tours pour suivre les chaînes d'appels)
  let summaries = [];
  // puits appris, construits une fois par fichier appelant et par tour (et non pour chaque fonction)
  const sinkCache = new Map();
  const sinksFor = callerPath => { if (!sinkCache.has(callerPath)) sinkCache.set(callerPath, buildSinks(callerPath)); return sinkCache.get(callerPath); };
  const buildSinks = callerPath => summaries.map(s => {
    const cross = s.fn.path !== callerPath;
    return {
      id: `via:${s.fn.name}:${s.argIndex}:${s.sinkId}`, baseId: s.sinkId,
      re: new RegExp(`(?<![\\w$])(?:[A-Za-z_$][\\w$]*\\.)?(${reEsc(s.fn.name)})\\s*\\((.*)$`), argIndex: s.argIndex,
      sev: s.sev, crossFile: cross, fnName: s.fn.name,
      title: cross ? `Flux dangereux entre fichiers : ${short(baseTitle(s.sinkId, s.fn.path))}` : baseTitle(s.sinkId, s.fn.path),
      why: `${sinkFor(s.sinkId, s.fn.path).why || ''} La donnée passe par « ${s.fn.name}() »${cross ? ` dans ${s.fn.path}` : ''}, qui l'utilise sans la contrôler.`,
      fix: sinkFor(s.sinkId, s.fn.path).fix || 'Contrôler la donnée avant de l\'utiliser.',
      via: [`→ ${s.fn.path}:${s.fn.start + 1} ${s.fn.name}(${s.fn.params.join(', ')})`, ...s.via],
    };
  });
  for (let round = 0; round < 3; round++) {
    const next = [];
    for (const n of names) for (const fn of byName.get(n)) {
      if (!fn.params.length) continue;
      const seed = Object.fromEntries(fn.params.map((p, i) => [p, `param:${i}`]));
      const flows = analyzeTaint(fn.text, fn.path, { seed, range: [fn.start, fn.end], extraSources, extraSinks: sinksFor(fn.path).filter(s => s.fnName !== fn.name) });
      for (const fl of flows) {
        if (!fl.seed?.startsWith('param:')) continue;
        const argIndex = Number(fl.seed.split(':')[1]);
        if (next.some(x => x.fn === fn && x.argIndex === argIndex && x.sinkId === fl.sinkId)) continue;
        // chemin : la ligne dangereuse de cette fonction, puis (si elle appelle une autre fonction) la suite
        const own = fl.snippet.filter(x => /^\d+ /.test(x)).pop();
        const deeper = fl.snippet.filter(x => x.startsWith('→'));
        next.push({ fn, argIndex, sinkId: fl.sinkId, sev: fl.sev, via: [`→ ${fn.path}:${fl.line} ${(own || '').replace(/^\d+ /, '')}`, ...deeper] });
      }
    }
    const grew = next.length > summaries.length;
    summaries = next.slice(0, 400); sinkCache.clear();
    if (!grew) break;
  }

  // Fonctions « sans effet » : elles ont des paramètres mais leur résultat n'en dépend jamais (renvoie une constante…)
  const cleanFns = new Set();
  for (const n of names) for (const fn of byName.get(n)) {
    if (!fn.params.length || sourceFns.has(n)) continue;
    const body = fn.text.split(/\r?\n/).slice(fn.start, fn.end + 1).join('\n');
    if (!/\breturn\s+[^;\s]/.test(body)) continue;
    const seed = Object.fromEntries(fn.params.map((p, i) => [p, `param:${i}`]));
    const r = analyzeTaint(fn.text, fn.path, { seed, range: [fn.start, fn.end], returns: true, extraSources });
    if (!r.returns.length) cleanFns.add(n);
  }
  const extraSanitize = cleanFns.size ? new RegExp(`(?<![\\w$])(?:[\\w$]+\\.|new [\\w$.]+\\(\\)\\.)?(${[...cleanFns].map(reEsc).join('|')})\\s*\\(`) : null;

  // Passage final : chaque fichier, avec les sources et sinks appris du reste du projet
  const flows = [];
  for (const f of parsed) {
    const extraSinks = sinksFor(f.path).filter(s => f.text.includes(s.fnName + '('));
    const res = analyzeTaint(f.text, f.path, { extraSources, extraSinks, extraSanitize });
    // à l'intérieur d'une fonction résumée, l'alerte « paramètre → sink » n'est pas une faille en soi : on ne garde que les vraies sources
    flows.push(...res.filter(x => !x.seed));
  }
  return { flows, stats: { functions: fns.length, summaries: summaries.length, sourceFns: sourceFns.size, cleanFns: cleanFns.size } };
}
