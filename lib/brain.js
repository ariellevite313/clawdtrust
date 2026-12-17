// Le « cerveau » de ClawdTrust, local : aucune API externe.
// 1. Connaissances (CWE / OWASP)  2. Modèle appris (memory/model.json)  3. Retours des utilisateurs
import { enrich } from './knowledge.js';
import { applyLearning, learnFromReport } from './learn.js';
import { modelConfidence } from './agents.js';
import { loadModel } from './ml.js';
import { rescore } from './report.js';
import { simulate } from './attack.js';
import { learnAllowed } from './context.js';

export async function think(report) {
  for (const f of report.f) {
    enrich(f);
    if (f.snippet && f.sev !== 'ok' && f.sev !== 'info' && !f.tentative && f.cat !== 'qualite') {
      const c = modelConfidence(f);
      if (c !== null) f.ml = c; // ressemblance avec les failles apprises (0-100)
    }
  }
  await applyLearning(report);
  const out = rescore(report);
  const m = loadModel();
  // Garder ce qui a été appris du travail, puis oublier le fichier (seules de courtes lignes masquées restent)
  try { await learnFromReport(out); } catch { /* apprentissage best-effort */ }
  out.brain = { model: m.trainedOn ? { exemples: m.trainedOn, date: m.at, categories: Object.keys(m.labels).length - 1 } : null, learning: process.env.CLAWDTRUST_LEARNING !== 'off' && learnAllowed() };
  out.attack = simulate(out); // ce qu'un pirate ferait avec ces failles
  return out;
}
