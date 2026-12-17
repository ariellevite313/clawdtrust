// Retour d'un utilisateur sur une alerte : « utile » ou « faux positif ». ClawdTrust en apprend.
import { createHash } from 'node:crypto';
import { handler, str } from '../lib/handler.js';
import { recordFeedback } from '../lib/learn.js';
import { UserError } from '../lib/errors.js';
import { mask } from '../lib/knowledge.js';
export default handler(async (b, { ip }) => {
  const rule = str(b.rule, 'rule', 200);
  if (!['fp', 'ok'].includes(b.verdict)) throw new UserError('Verdict invalide.');
  const voter = createHash('sha256').update(ip + (process.env.CLAWDTRUST_SALT || 'clawdtrust')).digest('hex').slice(0, 16);
  const line = typeof b.line === 'string' ? mask(b.line).slice(0, 400) : null;
  const category = typeof b.category === 'string' ? b.category.slice(0, 40) : null;
  return recordFeedback({ rule, verdict: b.verdict, voter, line, category });
});
