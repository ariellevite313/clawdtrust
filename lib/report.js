// Format commun des rapports ClawdTrust.
// Un constat (finding) : { sev, title, why, fix, where? }
// sev : crit | high | med | low | pq | info | ok

export const WEIGHT = { crit: 30, high: 15, med: 7, low: 2, pq: 4, info: 0, ok: 0 };
const ORDER = ['crit', 'high', 'med', 'pq', 'low', 'info', 'ok'];

export const F = (sev, title, why, fix, where) => ({ sev, title, why, fix, ...(where ? { where } : {}) });

/** Poids d'un constat : une simple piste (modèle appris) compte pour moitié. */
const weight = x => x.cat === 'qualite' ? 0 : (WEIGHT[x.sev] || 0) * (x.likelyFp || x.tentative ? 0.5 : 1);

export function finalize({ kind, target, facts = [], f, sub }) {
  f.sort((a, b) => (!!a.likelyFp - !!b.likelyFp) || ORDER.indexOf(a.sev) - ORDER.indexOf(b.sev));
  const score = Math.max(0, Math.round(100 - f.reduce((s, x) => s + weight(x), 0)));
  const crit = f.filter(x => x.sev === 'crit' && !x.likelyFp && x.cat !== 'qualite').length;
  const high = f.filter(x => x.sev === 'high' && !x.likelyFp && !x.tentative && x.cat !== 'qualite').length;
  const head = crit
    ? `${crit} problème${crit > 1 ? 's' : ''} critique${crit > 1 ? 's' : ''}`
    : high ? `${high} problème${high > 1 ? 's' : ''} important${high > 1 ? 's' : ''} à corriger`
    : score >= 80 ? 'Rien de grave repéré' : score >= 50 ? 'Points à renforcer' : 'Risque élevé';
  return {
    kind, target, score, head,
    sub: sub || (() => { const q = f.filter(x => x.cat === 'qualite').length, s = f.length - q; return `${s} constat${s > 1 ? 's' : ''} de sécurité${q ? `, ${q} de qualité du code` : ''}.`; })(),
    facts, f, at: new Date().toISOString(),
  };
}

/** Recalcule score et verdict après l'apprentissage ou l'IA. */
export function rescore(report) {
  const { kind, target, facts, f, sub } = report;
  const keep = { ...report };
  return { ...keep, ...finalize({ kind, target, facts, f, sub }), at: report.at, ...(report.patch ? { patch: report.patch } : {}) };
}
