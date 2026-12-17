import { handler, str } from '../lib/handler.js';
import { analyzeRepo, analyzeCode } from '../lib/github.js';
import { think } from '../lib/brain.js';
export default handler(
  async (b, { t0 }) => think(b.code ? analyzeCode(str(b.code, 'code', 3_000_000)) : await analyzeRepo(str(b.url, 'url', 500)), { deadline: t0 + 55_000 }),
  { key: b => b.code ? null : 'r:' + String(b.url || '').trim().toLowerCase().replace(/\/+$|\.git$/g, ''), meta: b => (b.code ? { kind: 'code', target: (n => `${n} ligne${n > 1 ? 's' : ''} de code`)(String(b.code).split('\n').length) } : { kind: 'repo', target: String(b.url || '') }) },
);
