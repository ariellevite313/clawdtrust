// Petite base de données en fichiers JSON (aucune dépendance) pour les comptes, équipes et paiements.
// Écritures atomiques (fichier temporaire puis renommage), une file d'écriture par fichier.
// Dossier : DATA_DIR (défaut ./data), à monter sur un volume persistant en production.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
const cache = new Map(), queues = new Map();

function ensure(dir) { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); }
const file = name => { if (!/^[\w./-]+$/.test(name) || name.includes('..')) throw new Error('nom de collection invalide'); return path.join(DATA_DIR, name + '.json'); };

export function load(name, def = {}) {
  if (cache.has(name)) return cache.get(name);
  let v = def;
  try { v = JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { /* absent : valeur par défaut */ }
  cache.set(name, v);
  return v;
}
export function save(name) {
  const v = cache.get(name), f = file(name);
  const prev = queues.get(name) || Promise.resolve();
  const next = prev.then(() => {
    ensure(path.dirname(f));
    const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 });
    fs.renameSync(tmp, f);
  }).catch(e => console.error('Écriture impossible', name, e.message));
  queues.set(name, next);
  return next;
}
/** Modifie une collection et l'enregistre. */
export async function update(name, def, fn) { const v = load(name, def); const out = fn(v); await save(name); return out; }

/** Journal en ajout seul (une ligne JSON par événement). */
export function append(name, obj) {
  const f = path.join(DATA_DIR, name + '.jsonl');
  ensure(path.dirname(f));
  fs.appendFileSync(f, JSON.stringify(obj) + '\n', { mode: 0o600 });
}
export function readLines(name, max = 5000) {
  try { return fs.readFileSync(path.join(DATA_DIR, name + '.jsonl'), 'utf8').split('\n').filter(Boolean).slice(-max).map(l => JSON.parse(l)); } catch { return []; }
}

/** Secret de signature des sessions : SESSION_SECRET, sinon généré une fois et gardé dans DATA_DIR. */
let secret = null;
export function serverSecret() {
  if (secret) return secret;
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) return (secret = Buffer.from(process.env.SESSION_SECRET));
  const f = path.join(DATA_DIR, '.secret');
  try { secret = fs.readFileSync(f); } catch { ensure(DATA_DIR); secret = crypto.randomBytes(48); fs.writeFileSync(f, secret, { mode: 0o600 }); }
  return secret;
}
export const newId = (p = '') => p + crypto.randomBytes(9).toString('base64url');
