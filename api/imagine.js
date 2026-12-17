// Création d'images : /api/imagine (état, nouvelle demande), /api/imagine/job (avancement), /api/imagine/file (l'image).
// Réservé aux offres payantes. Chaque image n'est lisible que par celui qui l'a demandée.
// Protection CSRF comme le reste du site : en-tête « x-ct: 1 » obligatoire pour créer.
import fs from 'node:fs';
import { clientIp, strike, alert } from '../lib/guard.js';
import * as A from '../lib/accounts.js';
import * as G from '../lib/imagegen.js';
import { checkPrompt, REFUSAL } from '../lib/promptguard.js';
import { langOf } from '../lib/i18n.js';

const MSG = {
  fr: { login: 'Connecte-toi pour créer des images.', pro: 'La création d\'images fait partie des offres payantes (dès Pro).', engine_off: 'La création d\'images n\'est pas encore installée sur ce serveur.',
    one_at_a_time: 'Ta demande précédente n\'est pas finie. Attends-la, puis lance la suivante.', queue_full: 'Beaucoup de demandes en ce moment. Réessaie dans quelques minutes.',
    quota: n => `Tu as créé tes ${n} images du jour. Le compteur repart demain.`, timeout: 'L\'image a pris trop de temps et a été arrêtée. Essaie la qualité Rapide.',
    failed: 'L\'image n\'a pas pu être créée. Réessaie avec une autre description.', notfound: 'Image introuvable.', bad: 'Demande invalide.', long: 'Ta description est trop longue (600 caractères au plus).', slow: 'Trop de requêtes, patiente une minute.', csrf: 'Requête refusée.' },
  en: { login: 'Sign in to create images.', pro: 'Image creation is part of the paid plans (from Pro).', engine_off: 'Image creation is not installed on this server yet.',
    one_at_a_time: 'Your previous request isn\'t done. Wait for it, then start the next one.', queue_full: 'Lots of requests right now. Try again in a few minutes.',
    quota: n => `You've made your ${n} images for today. The counter resets tomorrow.`, timeout: 'The image took too long and was stopped. Try the Fast quality.',
    failed: 'The image could not be created. Try again with another description.', notfound: 'Image not found.', bad: 'Invalid request.', long: 'Your description is too long (600 characters max).', slow: 'Too many requests, wait a minute.', csrf: 'Request refused.' },
};

const hits = new Map();
const limited = (key, n) => { const now = Date.now(), l = (hits.get(key) || []).filter(t => now - t < 60_000); l.push(now); hits.set(key, l); if (hits.size > 10_000) hits.clear(); return l.length > n; };
const send = (res, code, obj) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(obj)); };
async function body(req) {
  let raw = ''; for await (const c of req) { raw += c; if (raw.length > 8000) throw Object.assign(new Error('big'), { status: 413 }); }
  const j = JSON.parse(raw || '{}'); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('bad'); return j;
}

export default async function imagine(req, res) {
  const lang = langOf(req) === 'en' ? 'en' : 'fr', M = MSG[lang];
  const url = new URL(req.url, 'http://x'), p = url.pathname, ip = clientIp(req);
  try {
    if (limited(ip, 90)) return send(res, 429, { err: M.slow });
    const user = A.currentUser(req), plan = user ? A.planOf(user) : null;
    const quota = user && plan?.pro ? G.quotaOf(user, plan.tier) : null;

    if (p === '/api/imagine' && req.method === 'GET') return send(res, 200, { ...G.status(), pro: !!plan?.pro, quota });

    if (p === '/api/imagine' && req.method === 'POST') {
      if (req.headers['x-ct'] !== '1') return send(res, 403, { err: M.csrf });
      if (!user) return send(res, 401, { err: M.login });
      if (!plan.pro) return send(res, 402, { err: M.pro, pro: false });
      let b; try { b = await body(req); } catch { return send(res, 400, { err: M.bad }); }
      const prompt = typeof b.prompt === 'string' ? b.prompt.trim() : '';
      if (prompt.length > 600) return send(res, 400, { err: M.long });
      const why = checkPrompt(prompt);
      if (why) {
        if (why !== 'empty') { await strike(ip, 'image_prompt', { max: 6, windowMs: 60 * 60_000 }); if (why === 'minor') alert('image_minor', { user: user.id }); }
        return send(res, 422, { err: REFUSAL[lang][why], refused: why });
      }
      if (quota.used >= quota.limit) return send(res, 429, { err: M.quota(quota.limit) });
      try {
        const job = await G.submit(user, { prompt, style: String(b.style || 'none'), quality: String(b.quality || 'fast'), format: String(b.format || 'square') });
        return send(res, 202, { job: G.jobView(job), quota: G.quotaOf(user, plan.tier) });
      } catch (e) { return send(res, e.code === 'engine_off' ? 503 : 429, { err: M[e.code] || M.failed }); }
    }

    if (p === '/api/imagine/job' && req.method === 'GET') {
      if (!user) return send(res, 401, { err: M.login });
      const job = G.findJob(String(url.searchParams.get('id') || ''), user.id);
      if (!job) return send(res, 404, { err: M.notfound });
      const v = G.jobView(job);
      return send(res, 200, { job: { ...v, error: v.error ? (M[v.error] || M.failed) : undefined, url: v.status === 'done' ? `/api/imagine/file?id=${v.id}` : undefined } });
    }

    if (p === '/api/imagine/file' && req.method === 'GET') {
      if (!user) return send(res, 401, { err: M.login });
      const f = G.fileOf(String(url.searchParams.get('id') || ''), user.id);
      if (!f) return send(res, 404, { err: M.notfound });
      const st = await fs.promises.stat(f).catch(() => null); if (!st) return send(res, 404, { err: M.notfound });
      res.statusCode = 200; res.setHeader('content-type', 'image/png'); res.setHeader('content-length', st.size);
      res.setHeader('cache-control', 'private, no-store'); res.setHeader('content-disposition', 'inline; filename="clawdtrust-image.png"');
      return fs.createReadStream(f).pipe(res);
    }
    return send(res, 404, { err: M.notfound });
  } catch (e) { console.error('[images]', e.message); return send(res, 500, { err: M.failed }); }
}
