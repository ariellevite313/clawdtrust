// Met à jour, sur le serveur, la liste des fournisseurs d'IA gratuites qui sert à repérer leurs clés oubliées.
// Source : « awesome-free-ai-apis » de @RitOnchain (données CC BY 4.0), fichier data/providers.json.
// Seuls des noms et des adresses sont lus. Aucune IA n'est contactée, rien n'est exécuté.
// Réglages : AI_PROVIDERS_URL (« off » pour couper), AI_PROVIDERS_EVERY_H (défaut 12).
import fs from 'node:fs';
import path from 'node:path';
import { setProviders, aiKeyStatus } from './aikeys.js';
import { DATA_DIR } from './store.js';

const DEFAULT_URL = 'https://raw.githubusercontent.com/RitOnchain/awesome-free-ai-apis/main/data/providers.json';
const CACHE = path.join(DATA_DIR, 'ai-providers.json');
const SNAPSHOT = path.resolve('memory/ai-providers.json');
const MAX = 3 * 1024 * 1024;

const listOf = j => Array.isArray(j) ? j : Array.isArray(j?.providers) ? j.providers : null;

export function loadLocal() {
  for (const [f, source] of [[CACHE, 'cache'], [SNAPSHOT, 'snapshot']]) {
    try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return setProviders(listOf(j), { source, updated: j.updated || null }); } catch { /* suivant */ }
  }
  return 0;
}

export async function refresh(url = process.env.AI_PROVIDERS_URL || DEFAULT_URL) {
  if (!/^https:\/\//.test(url)) return 0;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'ClawdTrust (liste des cles d IA)' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const len = Number(r.headers.get('content-length') || 0); if (len > MAX) throw new Error('liste trop grosse');
    const text = await r.text(); if (text.length > MAX) throw new Error('liste trop grosse');
    const list = listOf(JSON.parse(text)), updated = new Date().toISOString();
    const n = setProviders(list, { source: 'github', updated });
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const tmp = CACHE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify({ updated, providers: list.slice(0, 500).map(p => ({ id: String(p.id || '').slice(0, 60), name: String(p.name || '').slice(0, 60) })) }), { mode: 0o600 }); fs.renameSync(tmp, CACHE);
    return n;
  } catch (e) { console.warn('[clés IA] mise à jour impossible, liste gardée :', e.message); return 0; }
  finally { clearTimeout(timer); }
}

export function startAiKeySync() {
  loadLocal();
  if ((process.env.AI_PROVIDERS_URL || '').toLowerCase() === 'off') return aiKeyStatus();
  const every = Math.max(1, Number(process.env.AI_PROVIDERS_EVERY_H) || 12) * 3600_000;
  setTimeout(() => refresh(), 5_000).unref?.();
  setInterval(() => refresh(), every).unref?.();
  return aiKeyStatus();
}
