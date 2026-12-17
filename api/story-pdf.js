// PDF → scènes d'histoire : corps brut (PDF), réponse { pages, title, scenes: [{ text, caption, image }], truncated }.
import { clientIp } from '../lib/guard.js';
import { randomUUID } from 'node:crypto';
import { pdfToStory } from '../lib/storypdf.js';
import { friendly } from '../lib/errors.js';
import { currentUser, usage, FREE } from '../lib/accounts.js';

const hits = new Map();
const json = (res, code, obj) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(obj)); };
export default async function storyPdf(req, res) {
  const id = randomUUID().slice(0, 8);
  try {
    if (req.method !== 'POST') return json(res, 405, { err: 'Utilise POST.' });
    const ip = clientIp(req), now = Date.now();
    const list = (hits.get(ip) || []).filter(t => now - t < 60_000); list.push(now); hits.set(ip, list);
    if (list.length > 6) return json(res, 429, { err: 'Trop de PDF en une minute. Patiente un peu.' });
    const pro = usage(currentUser(req), ip).pro, cap = (pro ? 40 : FREE.uploadMb) * 1e6;
    const big = { err: pro ? 'PDF trop gros (40 Mo maximum).' : `PDF trop gros pour l'offre gratuite (${FREE.uploadMb} Mo). ClawdTrust Pro accepte jusqu'à 40 Mo.` };
    if (Number(req.headers['content-length'] || 0) > cap) return json(res, 413, big);
    const parts = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > cap) return json(res, 413, big); parts.push(c); }
    json(res, 200, await pdfToStory(Buffer.concat(parts)));
  } catch (e) {
    const u = friendly(e);
    if (u) return json(res, u.status || 400, { err: u.message });
    console.error(`[${id}]`, e); json(res, 500, { err: `Erreur interne. Code à communiquer : ${id}` });
  }
}
