// Dépendances vulnérables : lit les manifestes du projet et interroge la base publique OSV.dev
// (failles connues de npm, PyPI, crates.io, Go, Packagist, RubyGems, Maven).
import { F } from './report.js';
import { fetchRetry } from './net.js';

const clean = v => String(v || '').trim().replace(/^[\^~=v>< ]+/, '').split(/\s|,|\|\|/)[0];
const exact = v => /^\d+(\.\d+){0,3}([-.+][\w.]+)?$/.test(v);

/** Extrait { name, version, ecosystem, exact } de chaque fichier connu. */
export function parseManifests(files) {
  const out = new Map(); // clé eco:nom -> dépendance (le lockfile, exact, gagne)
  let from = '';
  const add = (ecosystem, name, raw, isLock) => {
    const version = clean(raw);
    if (!name || !version || !exact(version)) return;
    const k = `${ecosystem}:${name}`;
    const prev = out.get(k);
    if (prev && prev.exact && !isLock) return;
    out.set(k, { ecosystem, name, version, exact: !!isLock || /^\d/.test(String(raw).trim()), from });
  };
  for (const { path, text } of files) {
    const base = path.split('/').pop();
    from = path;
    try {
      if (base === 'pom.xml') {
        const props = {};
        for (const m of text.matchAll(/<properties>([\s\S]*?)<\/properties>/g)) for (const p of m[1].matchAll(/<([\w.-]+)>([^<]+)<\/\1>/g)) props[p[1]] = p[2].trim();
        const parent = text.match(/<parent>[\s\S]*?<version>([^<]+)<\/version>[\s\S]*?<\/parent>/);
        if (parent) props['project.parent.version'] = parent[1].trim();
        for (const m of text.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
          const g = (m[1].match(/<groupId>([^<]+)<\/groupId>/) || [])[1], a = (m[1].match(/<artifactId>([^<]+)<\/artifactId>/) || [])[1];
          let v = (m[1].match(/<version>([^<]+)<\/version>/) || [])[1];
          if (v) v = v.trim().replace(/^\$\{([^}]+)\}$/, (_, k) => props[k] || '');
          if (g && a && v) add('Maven', `${g.trim()}:${a.trim()}`, v.replace(/\.RELEASE$|\.Final$/, ''), true);
        }
        continue;
      }
      if (/^build\.gradle(\.kts)?$/.test(base)) {
        for (const m of text.matchAll(/["']([\w.-]+):([\w.-]+):([\w.-]+)["']/g)) add('Maven', `${m[1]}:${m[2]}`, m[3].replace(/\.RELEASE$/, ''), true);
        continue;
      }
      if (base === 'package-lock.json') {
        const j = JSON.parse(text);
        for (const [p, d] of Object.entries(j.packages || {})) if (p.startsWith('node_modules/') && d.version && !d.dev) add('npm', p.slice(p.lastIndexOf('node_modules/') + 13), d.version, true);
        for (const [n, d] of Object.entries(j.dependencies || {})) if (d.version && !d.dev) add('npm', n, d.version, true);
      } else if (base === 'package.json') {
        const j = JSON.parse(text);
        for (const [n, v] of Object.entries({ ...j.dependencies, ...j.optionalDependencies })) add('npm', n, v, false);
      } else if (/^requirements.*\.txt$/.test(base)) {
        for (const l of text.split('\n')) { const m = l.match(/^\s*([A-Za-z0-9_.\-[\]]+?)\s*==\s*([\w.+-]+)/); if (m) add('PyPI', m[1].replace(/\[.*\]/, ''), m[2], true); }
      } else if (base === 'Cargo.lock') {
        for (const m of text.matchAll(/\[\[package\]\]\s*name\s*=\s*"([^"]+)"\s*version\s*=\s*"([^"]+)"/g)) add('crates.io', m[1], m[2], true);
      } else if (base === 'go.mod') {
        for (const m of text.matchAll(/^\s*(?:require\s+)?([\w.\-/]+\.[\w.\-/]+)\s+v([\w.+-]+)/gm)) add('Go', m[1], m[2], true);
      } else if (base === 'composer.lock') {
        const j = JSON.parse(text);
        for (const p of j.packages || []) add('Packagist', p.name, p.version, true);
      } else if (base === 'Gemfile.lock') {
        for (const m of text.matchAll(/^ {4}([\w.-]+) \(([\d.]+)\)$/gm)) add('RubyGems', m[1], m[2], true);
      }
    } catch { /* fichier illisible : ignoré */ }
  }
  return [...out.values()];
}

export const DEP_FILES = /(^|\/)(package-lock\.json|package\.json|requirements[\w.-]*\.txt|Cargo\.lock|go\.mod|composer\.lock|Gemfile\.lock|pom\.xml|build\.gradle(\.kts)?)$/;

function sevOf(v) {
  const s = String(v.database_specific?.severity || '').toUpperCase();
  if (s === 'CRITICAL') return 'crit';
  if (s === 'HIGH') return 'high';
  if (s === 'LOW') return 'low';
  return 'med';
}
const fixedIn = (v, name) => {
  for (const a of v.affected || []) if (!name || a.package?.name === name)
    for (const r of a.ranges || []) for (const e of r.events || []) if (e.fixed) return e.fixed;
  return null;
};

/** Interroge OSV et renvoie des constats, un par dépendance vulnérable. */
export async function checkDeps(deps, { max = 600 } = {}) {
  const list = deps.slice(0, max);
  if (!list.length) return { findings: [], checked: 0, vulnerable: 0 };
  const res = await fetchRetry('https://api.osv.dev/v1/querybatch', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ queries: list.map(d => ({ package: { name: d.name, ecosystem: d.ecosystem }, version: d.version })) }),
  }, { tries: 2, timeout: 15_000 });
  if (!res.ok) throw new Error(`OSV HTTP ${res.status}`);
  const j = await res.json();
  const hit = list.map((d, i) => ({ d, ids: (j.results?.[i]?.vulns || []).map(v => v.id) })).filter(x => x.ids.length);

  // Détails (gravité, version corrigée) pour les premières dépendances touchées
  const ids = [...new Set(hit.flatMap(x => x.ids))].slice(0, 40);
  const details = new Map();
  await Promise.all(ids.map(async id => {
    try { const r = await fetchRetry(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, {}, { tries: 2, timeout: 10_000 }); if (r.ok) details.set(id, await r.json()); } catch { /* détail facultatif */ }
  }));

  const rank = { crit: 0, high: 1, med: 2, low: 3 };
  const findings = hit.map(({ d, ids: vids }) => {
    const vs = vids.map(id => details.get(id)).filter(Boolean);
    const worst = vs.map(sevOf).sort((a, b) => rank[a] - rank[b])[0] || 'med';
    const fixes = vs.map(v => fixedIn(v, d.name)).filter(Boolean).sort((a, b) => cmpVer(b, a));
    const sample = vs[0]?.summary ? ` Exemple : ${vs[0].summary}` : '';
    return Object.assign(F(worst,
      `${d.name} ${d.version} : ${vids.length} faille${vids.length > 1 ? 's' : ''} connue${vids.length > 1 ? 's' : ''}`,
      `Bibliothèque ${d.ecosystem} avec des failles publiées.${sample}${d.exact ? '' : ' (Version déduite du manifeste : à confirmer avec le fichier lock.)'}`,
      fixes[0] ? `Mettre à jour vers la version ${fixes[0]} ou plus récente.` : 'Mettre à jour vers la dernière version, ou remplacer la bibliothèque si elle n\'est plus maintenue.',
      vids.slice(0, 6)), { rule: 'Dépendance avec failles connues' });
  });
  return { findings, checked: list.length, vulnerable: hit.length };
}

export function cmpVer(a, b) {
  const pa = String(a).split(/[.+-]/).map(x => parseInt(x, 10) || 0), pb = String(b).split(/[.+-]/).map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}
