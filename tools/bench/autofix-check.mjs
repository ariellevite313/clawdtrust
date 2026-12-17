// Les correctifs automatiques règlent-ils vraiment le problème ? On applique chaque correctif puis on réanalyse.
import { analyzeProject } from '../../lib/project.js';
const cases = (await Promise.all(['cases1', 'cases2', 'cases3', 'holdout', 'holdout2'].map(f => import(`./${f}.mjs`)))).flatMap(m => m.default);
let offered = 0, solved = 0; const bad = [];
for (const c of cases) {
  const file = c.f, code = c.v;
  const r = await analyzeProject({ files: [{ path: file, text: code }], allPaths: [file], checkDepsOnline: false });
  for (const f of r.f.filter(x => x.autofix && !x.autofix.shared && x.autofix.file === file)) {
    offered++;
    const lines = code.split('\n'); lines[f.autofix.line - 1] = f.autofix.after;
    const r2 = await analyzeProject({ files: [{ path: file, text: lines.join('\n') }], allPaths: [file], checkDepsOnline: false });
    const still = r2.f.some(x => x.title === f.title && (x.where || []).some(w => w.endsWith(':' + f.autofix.line)));
    if (still) bad.push(`${c.id} : ${f.title}`); else solved++;
  }
}
console.log(`Correctifs proposés : ${offered} · problème réglé après correctif : ${solved}/${offered}`);
if (bad.length) console.log('Encore signalé après correctif :\n  ' + bad.join('\n  '));
