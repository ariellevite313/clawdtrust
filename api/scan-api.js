import { handler, str } from '../lib/handler.js';
import { analyzeApi } from '../lib/api.js';
import { think } from '../lib/brain.js';
export default handler(
  async (b, { t0 }) => think(await analyzeApi(str(b.url, 'url', 2048), { spec: str(b.spec, 'spec', 5_000_000, false) || null, owner: b.owner === true }), { deadline: t0 + 55_000 }),
  { key: b => b.spec ? null : 'p:' + (b.owner === true) + ':' + String(b.url || '').trim(), meta: b => ({ kind: 'api', target: String(b.url || '') }) },
);
