// Voix off : POST { text, lang, who, speed } → audio/wav ; GET → voix installées.
import { clientIp } from '../lib/guard.js';
import { randomUUID } from 'node:crypto';
import { speak, voicesAvailable, PRESETS, presetOf } from '../lib/voice.js';
import { friendly } from '../lib/errors.js';
import { currentUser, usage } from '../lib/accounts.js';

const per = new Map(); // phrases lues par jour et par personne
const LIMIT = { free: Number(process.env.VOICE_FREE_DAILY || 30), pro: Number(process.env.VOICE_PRO_DAILY || 800) };
const json = (res, code, obj) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(obj)); };

export default async function voice(req, res) {
  const id = randomUUID().slice(0, 8);
  try {
    if (req.method === 'GET') { const v = await voicesAvailable(); return json(res, 200, { voices: v, presets: Object.keys(v).length ? Object.entries(PRESETS).map(([id, p]) => ({ id, fr: p.fr, en: p.en })) : [] }); }
    if (req.method !== 'POST') return json(res, 405, { err: 'Utilise POST.' });
    let raw = ''; for await (const c of req) { raw += c; if (raw.length > 8000) return json(res, 413, { err: 'Texte trop long.' }); }
    let body; try { body = JSON.parse(raw || '{}'); } catch { return json(res, 400, { err: 'Requête invalide.' }); }
    const ip = clientIp(req);
    const user = currentUser(req), us = usage(user, ip), pro = us.pro, who = user?.id || ip, day = new Date().toISOString().slice(0, 10);
    const k = `${day}|${who}`, n = per.get(k) || 0;
    if (n >= (pro ? LIMIT.pro * (us.mult || 1) : LIMIT.free)) return json(res, 429, { err: pro ? 'Limite de voix du jour atteinte.' : `L'offre gratuite permet ${LIMIT.free} phrases lues par jour. ClawdTrust Pro en permet bien plus.` });
    const out = await speak(body.text, { lang: body.lang === 'en' ? 'en' : 'fr', who: body.who === 'f' ? 'f' : 'm', voice: typeof body.voice === 'string' ? (PRESETS[body.voice] ? body.voice : presetOf(body.voice.slice(0, 30)) || '') : '', speed: body.speed });
    per.set(k, n + 1); if (per.size > 20000) for (const key of per.keys()) if (!key.startsWith(day)) per.delete(key);
    res.statusCode = 200; res.setHeader('content-type', 'audio/wav'); res.setHeader('cache-control', 'private, max-age=86400'); res.end(out);
  } catch (e) {
    const u = friendly(e);
    if (u) return json(res, u.status || 400, { err: u.message });
    console.error(`[${id}]`, e); json(res, 500, { err: `Erreur interne. Code à communiquer : ${id}` });
  }
}
