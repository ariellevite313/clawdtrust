// Espace administrateur : /api/admin (vue d'ensemble) et /api/admin/action (offrir, retirer, bannir, débannir).
// Réservé aux portefeuilles de ADMIN_WALLETS, connectés en signant. Les actions demandent une connexion
// de moins de 12 heures et l'en-tête anti-CSRF ; chacune part dans le journal de sécurité et en alerte.
import * as A from '../lib/accounts.js';
import * as AD from '../lib/admin.js';
import { clientIp, strike } from '../lib/guard.js';
import { status as imageStatus } from '../lib/imagegen.js';
import { aiKeyStatus } from '../lib/aikeys.js';

const send = (res, code, obj) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(obj)); };
const ERR = { address: 'Adresse de portefeuille invalide.', tier: 'Offre invalide.', days: 'Durée invalide (1 à 366 jours).', self: 'Tu ne peux pas te bannir toi-même.', bad: 'Demande invalide.' };
async function body(req) { let raw = ''; for await (const c of req) { raw += c; if (raw.length > 4000) throw new Error('big'); } const j = JSON.parse(raw || '{}'); if (!j || typeof j !== 'object') throw new Error('bad'); return j; }
const IPV = /^(?:\d{1,3}\.){3}\d{1,3}$|^[0-9a-f:]{2,39}$/i;

export default async function admin(req, res) {
  const ip = clientIp(req), u = A.currentUser(req), p = new URL(req.url, 'http://x').pathname;
  if (!AD.isAdmin(u)) { if (u) await strike(ip, 'admin_probe', { max: 5 }); return send(res, 404, { err: 'Introuvable' }); } // on ne révèle pas que la page existe
  const fresh = AD.sessionAge(req) < AD.FRESH_MS;
  if (p === '/api/admin' && req.method === 'GET') {
    return send(res, 200, { fresh, ...AD.overview(), images: imageStatus(), antivirus: !!process.env.CLAMAV_HOST, aiKeys: aiKeyStatus(), treasury: process.env.TREASURY_SOLANA || null });
  }
  if (p === '/api/admin/action' && req.method === 'POST') {
    if (req.headers['x-ct'] !== '1') return send(res, 403, { err: 'Requête refusée.' });
    if (!fresh) return send(res, 401, { err: 'Pour cette action, reconnecte ton portefeuille (connexion de plus de 12 heures).', relogin: true });
    let b; try { b = await body(req); } catch { return send(res, 400, { err: ERR.bad }); }
    const v = String(b.value || '').trim().slice(0, 64), why = String(b.why || '').slice(0, 120) || 'décision de l\'administrateur';
    try {
      let out;
      if (b.action === 'grant') out = await AD.grantPlan(v, String(b.tier), b.days, u.id);
      else if (b.action === 'revoke') out = await AD.revokePlan(v);
      else if (b.action === 'ban-wallet') { if (AD.walletId(v) === u.id) return send(res, 400, { err: ERR.self }); if (!AD.walletId(v)) return send(res, 400, { err: ERR.address }); out = await AD.banWalletAll(v, why); }
      else if (b.action === 'ban-ip') { if (!IPV.test(v)) return send(res, 400, { err: ERR.bad }); if (v === ip) return send(res, 400, { err: ERR.self }); out = await AD.banIpAll(v, why); }
      else if (b.action === 'unban-wallet') { if (!AD.walletId(v)) return send(res, 400, { err: ERR.address }); await AD.unban('wallet', v); out = { ok: true }; }
      else if (b.action === 'unban-ip') { if (!IPV.test(v)) return send(res, 400, { err: ERR.bad }); await AD.unban('ip', v); out = { ok: true }; }
      else return send(res, 400, { err: ERR.bad });
      AD.logAction(b.action, v, u.id);
      return send(res, 200, { ok: true, ...out });
    } catch (e) { return send(res, 400, { err: ERR[e.code] || ERR.bad }); }
  }
  return send(res, 404, { err: 'Introuvable' });
}
