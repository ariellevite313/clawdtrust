import { handler, str } from '../lib/handler.js';
import { analyzeSite } from '../lib/web.js';
import { think } from '../lib/brain.js';
export default handler(
  async (b, { t0 }) => think(await analyzeSite(str(b.url, 'url', 2048), { owner: b.owner === true }), { deadline: t0 + 55_000 }),
  { key: b => 's:' + (b.owner === true) + ':' + String(b.url || '').trim().toLowerCase(), meta: b => ({ kind: 'site', target: String(b.url || '') }) },
);
