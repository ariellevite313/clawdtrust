import { handler, str } from '../lib/handler.js';
import { analyzeAddress } from '../lib/solana.js';
import { think } from '../lib/brain.js';
export default handler(async (b, { t0 }) => think(await analyzeAddress(str(b.address, 'address', 120)), { deadline: t0 + 55_000 }), { key: b => 'a:' + String(b.address || '').trim(), meta: b => ({ kind: 'address', target: String(b.address || '') }) });
