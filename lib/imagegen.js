// Création d'images sur ton serveur, avec stable-diffusion.cpp (processeur seul, aucune IA extérieure).
// - une création à la fois, file d'attente courte, une seule demande en attente par personne ;
// - chaque image appartient à celui qui l'a demandée : personne d'autre ne peut la lire ;
// - le moteur tourne sous limites (mémoire, temps, taille des fichiers), sans shell, avec un environnement vide ;
// - ses messages d'erreur restent dans les journaux du serveur, l'utilisateur reçoit un message simple.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { DATA_DIR, load, save } from './store.js';
import { NEGATIVE } from './promptguard.js';
import { checkImage } from './malware.js';

const DIR = path.join(DATA_DIR, 'imagine');
const PRLIMIT = ['/usr/bin/prlimit', '/bin/prlimit'].find(p => { try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; } });
const KEEP_MS = 24 * 3600_000;
const QUEUE_MAX = Number(process.env.IMAGE_QUEUE_MAX || 6);

export const FORMATS = { square: [512, 512], landscape: [640, 384], portrait: [384, 640] };
export const QUALITY = { fast: 12, fine: 20 };
export const STYLES = {
  photo: 'professional photograph, natural light, sharp focus, high detail',
  illustration: 'clean digital illustration, flat colors, crisp lines',
  render3d: '3d render, soft studio lighting, smooth materials, high detail',
  poster: 'bold graphic poster design, strong composition, vivid',
  product: 'product shot on a clean background, studio lighting, commercial photography',
  none: '',
};
export const DAILY = { pro: Number(process.env.IMAGE_DAILY_PRO || 10), plus: Number(process.env.IMAGE_DAILY_PLUS || 30), max: Number(process.env.IMAGE_DAILY_MAX || 100) };

export function config() {
  const bin = process.env.SD_CPP_BIN || ['/opt/sd/sd-cli', '/usr/local/bin/sd-cli', '/usr/local/bin/sd'].find(p => fs.existsSync(p)) || '/usr/local/bin/sd-cli';
  const model = process.env.SD_MODEL_PATH || ['/app/models/sd15.q8_0.gguf', '/app/models/v1-5-pruned-emaonly.safetensors', path.resolve('models/sd15.q8_0.gguf'), path.resolve('models/v1-5-pruned-emaonly.safetensors')].find(p => fs.existsSync(p)) || '';
  // « auto » : tous les cœurs sauf un, laissé au site
  const threads = String(process.env.IMAGE_THREADS || process.env.CREATIVE_THREADS || 'auto').toLowerCase() === 'auto'
    ? (n => (n > 2 ? n - 1 : n))(os.availableParallelism?.() || os.cpus().length || 2) : Math.max(1, Number(process.env.IMAGE_THREADS || process.env.CREATIVE_THREADS) || 2);
  const timeoutMs = Math.max(60_000, Number(process.env.IMAGE_TIMEOUT_MIN || 15) * 60_000);
  // modèle complet (safetensors) : il faut plus de mémoire que le modèle allégé (gguf)
  const memMb = Math.max(1024, Number(process.env.IMAGE_MAX_MB || (/\.safetensors$/.test(model) ? 8192 : 4096)));
  let ready = false; try { fs.accessSync(bin, fs.constants.X_OK); ready = !!model && fs.statSync(model).size > 100e6; } catch { /* absent */ }
  return { bin, model, threads, timeoutMs, memMb, ready };
}

// ---- file d'attente
const jobs = new Map(); // id → job
const queue = [];
let running = null;

export function status() {
  const c = config();
  return { ready: c.ready, busy: !!running, waiting: queue.length, formats: Object.keys(FORMATS), styles: Object.keys(STYLES), quality: QUALITY };
}

const dayKey = () => new Date().toISOString().slice(0, 10);
export function quotaOf(user, tier) {
  const all = load('imagine-usage', {}), u = all[user.id];
  const used = u && u.day === dayKey() ? u.n : 0;
  return { used, limit: DAILY[tier] ?? DAILY.pro };
}
function refund(userId) { // une image ratée n'est pas décomptée
  const all = load('imagine-usage', {}), u = all[userId];
  if (u && u.day === dayKey() && u.n > 0) { u.n--; save('imagine-usage'); }
}
async function count(user) {
  const all = load('imagine-usage', {}), d = dayKey();
  const u = all[user.id] && all[user.id].day === d ? all[user.id] : { day: d, n: 0 };
  u.n++; all[user.id] = u; save('imagine-usage');
}

export function jobView(job) {
  if (!job) return null;
  const position = job.status === 'queued' ? queue.indexOf(job) + 1 : 0;
  return { id: job.id, status: job.status, progress: job.progress, position, width: job.w, height: job.h, error: job.status === 'error' ? job.error : undefined, prompt: job.prompt };
}
export const findJob = (id, userId) => { const j = jobs.get(id); return j && j.owner === userId ? j : null; };
export function fileOf(id, userId) {
  const j = findJob(id, userId); if (!j || j.status !== 'done') return null;
  return j.file;
}

/** Ajoute une demande. Lève une erreur avec .code si impossible. */
export async function submit(user, { prompt, style = 'none', quality = 'fast', format = 'square', seed = null }) {
  const c = config();
  if (!c.ready) throw Object.assign(new Error('engine_off'), { code: 'engine_off' });
  if ([...jobs.values()].some(j => j.owner === user.id && (j.status === 'queued' || j.status === 'running'))) throw Object.assign(new Error('one_at_a_time'), { code: 'one_at_a_time' });
  if (queue.length >= QUEUE_MAX) throw Object.assign(new Error('queue_full'), { code: 'queue_full' });
  const [w, h] = FORMATS[format] || FORMATS.square, steps = QUALITY[quality] || QUALITY.fast;
  const full = [String(prompt).trim(), STYLES[style] ?? ''].filter(Boolean).join(', ');
  const job = { id: crypto.randomUUID(), owner: user.id, prompt: String(prompt).trim().slice(0, 600), full, w, h, steps, seed: Number.isInteger(seed) ? seed : crypto.randomInt(1, 2 ** 31 - 1),
    status: 'queued', progress: 0, at: Date.now(), file: null };
  jobs.set(job.id, job); queue.push(job); await count(user);
  pump();
  return job;
}

function pump() {
  if (running || !queue.length) return;
  const job = running = queue.shift(); job.status = 'running';
  run(job).then(() => { job.status = 'done'; job.progress = 1; }, e => { job.status = 'error'; job.error = e.code || 'failed'; console.error('[images]', job.id, e.message); refund(job.owner); })
    .finally(() => { job.ended = Date.now(); running = null; purge(); pump(); });
}

async function run(job) {
  const c = config();
  await fsp.mkdir(DIR, { recursive: true, mode: 0o700 });
  const out = path.join(DIR, `${job.id}.png`);
  const args = ['-m', c.model, '-p', job.full, '-n', NEGATIVE, '-o', out, '-W', String(job.w), '-H', String(job.h),
    '--steps', String(job.steps), '--cfg-scale', '7', '--seed', String(job.seed), '--sampling-method', 'euler_a', '-t', String(c.threads)];
  const cpuSec = Math.ceil(c.timeoutMs / 1000) * c.threads;
  const [bin, argv] = PRLIMIT && process.platform === 'linux'
    ? [PRLIMIT, [`--as=${c.memMb * 1024 * 1024}`, `--cpu=${cpuSec}`, `--fsize=${64 * 1024 * 1024}`, '--core=0', '--', c.bin, ...args]] : [c.bin, args];
  await new Promise((resolve, reject) => {
    const child = spawn(bin, argv, { stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: '/usr/local/bin:/usr/bin:/bin', OMP_NUM_THREADS: String(c.threads) } });
    let tail = '';
    const read = d => { const s = d.toString(); tail = (tail + s).slice(-4000); const m = [...s.matchAll(/(\d+)\s*\/\s*(\d+)/g)].pop(); if (m && Number(m[2]) === job.steps) job.progress = Math.min(0.98, Number(m[1]) / job.steps); };
    child.stdout.on('data', read); child.stderr.on('data', read);
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(Object.assign(new Error('délai dépassé'), { code: 'timeout' })); }, c.timeoutMs);
    child.on('error', e => { clearTimeout(timer); reject(Object.assign(new Error('lancement impossible : ' + e.message), { code: 'engine_off' })); });
    child.on('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(Object.assign(new Error(`code ${code} : ${tail.slice(-800)}`), { code: 'failed' })); });
  });
  const buf = await fsp.readFile(out).catch(() => null);
  if (!buf || buf.length < 1000) throw Object.assign(new Error('aucune image produite'), { code: 'failed' });
  checkImage(buf);
  job.file = out;
}

async function purge() {
  const now = Date.now();
  for (const [id, j] of jobs) if (j.ended && now - j.ended > KEEP_MS) { jobs.delete(id); if (j.file) fsp.unlink(j.file).catch(() => {}); }
  try { for (const n of await fsp.readdir(DIR)) { const f = path.join(DIR, n); const st = await fsp.stat(f); if (now - st.mtimeMs > KEEP_MS) await fsp.unlink(f).catch(() => {}); } } catch { /* dossier absent */ }
}

// pour les tests : remplace le moteur
export const _test = { jobs, queue, reset() { jobs.clear(); queue.length = 0; running = null; } };
