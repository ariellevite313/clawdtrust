// Licences des dépendances : repère les licences qui imposent des obligations (GPL, AGPL, SSPL…),
// celles qui interdisent l'usage commercial et les licences inconnues.
// Hors ligne : licences écrites dans les fichiers lock (npm, Composer) et le manifeste du projet.
// En ligne (facultatif) : deps.dev pour les écosystèmes dont le lock n'indique pas la licence.
import { F } from './report.js';
import { fetchRetry, pool } from './net.js';

/* ---------- Classement des identifiants SPDX ---------- */
const CLASS = [
  ['network', /^(AGPL|SSPL)/i],                                  // obligation dès l'usage en ligne
  ['strong', /^(GPL|OSL|EUPL|CECILL(?!-[BC])|RPL|Sleepycat)/i],   // obligation à la distribution
  ['nc', /-NC(-|$)|NonCommercial|BUSL|BSL-1\.1|Commons-Clause|Elastic-2|PolyForm|Prosperity|^UNLICENSED$|Proprietary/i], // usage commercial restreint
  ['weak', /^(LGPL|MPL|EPL|CDDL|CPL|MS-RL|CECILL-C|Artistic|APSL|LPL)/i], // obligations limitées aux fichiers modifiés
  ['permissive', /^(MIT|ISC|BSD|0BSD|Apache|Unlicense|CC0|Zlib|WTFPL|BlueOak|Python|PSF|X11|Boost|BSL-1\.0|CC-BY-[34]|Unicode|OFL|Ruby|PHP|MIT-0|NCSA|HPND|curl|JSON|Beerware|Public[- ]?Domain|W3C|AFL|Imagemagick|ImageMagick|libpng|bzip2)/i],
];
export function classify(id) {
  const s = String(id || '').trim().replace(/^\(|\)$/g, '');
  if (!s || /^(NOASSERTION|NONE|UNKNOWN)$/i.test(s)) return 'unknown';
  if (/^SEE LICEN[CS]E IN/i.test(s)) return 'custom';
  // Expressions SPDX : « A OR B » → la plus souple ; « A AND B » → la plus stricte
  const RANK = ['permissive', 'weak', 'custom', 'unknown', 'strong', 'nc', 'network'];
  if (/ OR /i.test(s)) return s.split(/ OR /i).map(classify).sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b))[0];
  if (/ AND /i.test(s)) return s.split(/ AND /i).map(classify).sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0];
  if (/WITH\s+(Classpath|GCC|LLVM|Autoconf|Bison|Font)/i.test(s)) return 'weak';
  const one = s.replace(/\s+WITH\s+.*$/i, '');
  for (const [c, re] of CLASS) if (re.test(one)) return c;
  return 'custom';
}
const norm = l => Array.isArray(l) ? l.map(x => (typeof x === 'string' ? x : x?.type)).filter(Boolean).join(' OR ') : typeof l === 'object' && l ? l.type || '' : String(l || '');

/* ---------- Lecture hors ligne ---------- */
export function readLicenses(files) {
  const deps = new Map(); // eco:nom -> { ecosystem, name, version, license }
  let project = null, privateProject = false;
  const put = (ecosystem, name, version, license) => { if (!name || !version) return; const k = `${ecosystem}:${name}`; const p = deps.get(k); if (!p || (!p.license && license)) deps.set(k, { ecosystem, name, version: String(version).replace(/^[\^~=v ]+/, ''), license: license || p?.license || '' }); };
  for (const { path, text } of files) {
    const base = path.split('/').pop();
    try {
      if (base === 'package-lock.json') {
        const j = JSON.parse(text);
        for (const [p, d] of Object.entries(j.packages || {})) if (p.startsWith('node_modules/') && d.version && !d.dev) put('npm', p.slice(p.lastIndexOf('node_modules/') + 13), d.version, norm(d.license));
      } else if (base === 'composer.lock') {
        const j = JSON.parse(text);
        for (const p of j.packages || []) put('Packagist', p.name, p.version, norm(p.license));
      } else if (base === 'package.json' && !path.includes('node_modules/')) {
        const j = JSON.parse(text);
        if (!project && path.split('/').length <= 2) { project = norm(j.license) || null; privateProject = !!j.private; }
        for (const [n, v] of Object.entries({ ...j.dependencies, ...j.optionalDependencies })) if (/^[\^~=v]?\d/.test(String(v))) put('npm', n, String(v), '');
      } else if (/^requirements.*\.txt$/.test(base)) {
        for (const l of text.split('\n')) { const m = l.match(/^\s*([A-Za-z0-9_.\-]+)(?:\[[^\]]*\])?\s*==\s*([\w.+-]+)/); if (m) put('PyPI', m[1], m[2], ''); }
      } else if (base === 'Cargo.lock') {
        for (const m of text.matchAll(/\[\[package\]\]\s*name\s*=\s*"([^"]+)"\s*version\s*=\s*"([^"]+)"\s*source\s*=/g)) put('crates.io', m[1], m[2], '');
      } else if (base === 'go.mod') {
        for (const m of text.matchAll(/^\s*(?:require\s+)?([\w.\-/]+\.[\w.\-/]+)\s+v([\w.+-]+)/gm)) put('Go', m[1], 'v' + m[2], '');
      } else if (base === 'pom.xml') {
        for (const m of text.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
          const g = (m[1].match(/<groupId>([^<]+)</) || [])[1], a = (m[1].match(/<artifactId>([^<]+)</) || [])[1], v = (m[1].match(/<version>([\d][^<]*)</) || [])[1];
          if (g && a && v) put('Maven', `${g.trim()}:${a.trim()}`, v.trim(), '');
        }
      } else if (/^(LICEN[CS]E|COPYING)(\.\w+)?$/i.test(base) && path.split('/').length === 1 && !project) {
        const t = text.slice(0, 4000);
        project = /GNU AFFERO/i.test(t) ? 'AGPL-3.0' : /GNU LESSER/i.test(t) ? 'LGPL' : /GNU GENERAL PUBLIC/i.test(t) ? 'GPL-3.0' : /Apache License/i.test(t) ? 'Apache-2.0' : /Mozilla Public/i.test(t) ? 'MPL-2.0' : /Permission is hereby granted, free of charge/i.test(t) ? 'MIT' : /Redistribution and use in source and binary/i.test(t) ? 'BSD' : null;
      }
    } catch { /* illisible */ }
  }
  return { deps: [...deps.values()], project, privateProject };
}

/* ---------- Complément en ligne : deps.dev ---------- */
const SYS = { npm: 'npm', PyPI: 'pypi', 'crates.io': 'cargo', Go: 'go', Maven: 'maven', Packagist: null };
export async function fillOnline(deps, { max = 150, timeout = 8_000 } = {}) {
  const todo = deps.filter(d => !d.license && SYS[d.ecosystem]).slice(0, max);
  let ok = 0;
  await pool(todo, 12, async d => {
    try {
      const r = await fetchRetry(`https://api.deps.dev/v3/systems/${SYS[d.ecosystem]}/packages/${encodeURIComponent(d.name)}/versions/${encodeURIComponent(d.version)}`, {}, { tries: 1, timeout });
      if (r.ok) { const j = await r.json(); if (j.licenses?.length) { d.license = j.licenses.join(' AND '); ok++; } }
    } catch { /* facultatif */ }
  });
  return ok;
}

/* ---------- Constats ---------- */
export function licenseFindings({ deps, project, privateProject }) {
  const by = {};
  for (const d of deps) { d.cls = d.license ? classify(d.license) : 'unknown'; (by[d.cls] ||= []).push(d); }
  const projCls = project ? classify(project) : null;
  const closed = privateProject || !project || ['permissive', 'nc', 'custom'].includes(projCls);
  const list = arr => arr.slice(0, 15).map(d => `${d.name}@${d.version} (${d.license || '?'})`);
  const f = [];
  const tag = x => Object.assign(x, { cat: 'licence', rule: x.title.replace(/^\d+ /, '') });
  if (by.network?.length && projCls !== 'network') f.push(tag(F(closed ? 'high' : 'med', `${by.network.length} dépendance(s) sous AGPL ou SSPL`,
    'Ces licences obligent à publier le code source de ton service dès qu\'il est utilisé en ligne par d\'autres, même sans distribuer le logiciel. Pour un produit fermé ou un SaaS, c\'est le risque juridique le plus fort.',
    'Remplacer ces bibliothèques par des alternatives sous licence permissive (MIT, Apache-2.0, BSD), ou acheter une licence commerciale à l\'éditeur.', list(by.network))));
  if (by.strong?.length && !['strong', 'network'].includes(projCls)) f.push(tag(F(closed ? 'med' : 'low', `${by.strong.length} dépendance(s) sous GPL`,
    'La GPL oblige à publier ton code source si tu distribues le logiciel (application installée, APK, binaire). Un service uniquement en ligne n\'est en général pas concerné.',
    'Si le produit est distribué et fermé : remplacer ces bibliothèques ou les isoler dans un programme séparé. Faire valider par un juriste.', list(by.strong))));
  if (by.nc?.length) f.push(tag(F('med', `${by.nc.length} dépendance(s) à usage commercial restreint`,
    'Ces licences (BUSL, Commons Clause, Elastic, PolyForm, non commerciales…) limitent ou interdisent certains usages commerciaux.',
    'Lire les conditions exactes de chaque licence, ou passer à une alternative libre.', list(by.nc))));
  if (by.weak?.length) f.push(tag(F('low', `${by.weak.length} dépendance(s) en copyleft faible`,
    'LGPL, MPL ou EPL : utilisables dans un produit fermé, mais les modifications apportées à ces bibliothèques elles-mêmes doivent être publiées (et pour la LGPL, l\'utilisateur doit pouvoir remplacer la bibliothèque).',
    'Ne pas modifier ces bibliothèques, ou publier les modifications. Garder les liens dynamiques pour la LGPL.', list(by.weak))));
  const unk = [...(by.unknown || []), ...(by.custom || [])];
  if (unk.length) f.push(tag(F('low', `${unk.length} dépendance(s) sans licence claire`,
    'Sans licence connue, rien n\'autorise juridiquement à réutiliser ce code. Une licence non standard doit être lue.',
    'Vérifier la licence sur la page de chaque paquet ; éviter les paquets sans licence.', list(unk))));
  const count = c => (by[c] || []).length;
  const fact = deps.length ? `${count('permissive')} permissives · ${count('weak')} faibles · ${count('strong') + count('network')} fortes · ${count('nc')} restreintes · ${unk.length} inconnues` : 'aucune dépendance';
  return { f, fact, projectLicense: project || (privateProject ? 'privé' : 'non indiquée') };
}

/* ---------- SBOM CycloneDX ---------- */
const PURL = { npm: 'npm', PyPI: 'pypi', 'crates.io': 'cargo', Go: 'golang', Maven: 'maven', Packagist: 'composer' };
export function sbom(deps, { name = 'projet', version = '0.0.0', tool = '1.0.0' } = {}) {
  const purl = d => {
    const t = PURL[d.ecosystem] || 'generic';
    if (t === 'maven') { const [g, a] = d.name.split(':'); return `pkg:maven/${g}/${a}@${d.version}`; }
    if (t === 'npm' && d.name.startsWith('@')) return `pkg:npm/${encodeURIComponent(d.name.split('/')[0])}/${d.name.split('/')[1]}@${d.version}`;
    return `pkg:${t}/${d.name}@${d.version}`;
  };
  return { bomFormat: 'CycloneDX', specVersion: '1.5', version: 1, metadata: { timestamp: new Date().toISOString(), tools: { components: [{ type: 'application', name: 'ClawdTrust', version: tool }] }, component: { type: 'application', name, version } },
    components: deps.map(d => ({ type: 'library', name: d.name, version: d.version, purl: purl(d), ...(d.license ? { licenses: [{ expression: d.license }] } : {}) })) };
}
