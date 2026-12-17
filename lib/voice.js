// Voix off lue par la machine, sur le serveur : moteur libre Piper (aucun service extérieur).
// Les fichiers de voix (.onnx + .onnx.json) sont rangés dans VOICES_DIR, installés par tools/install-voices.sh.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { UserError } from './errors.js';
import { PRESETS, applyVoice } from './voicefx.js';
export { PRESETS, presetOf } from './voicefx.js';

const BIN = process.env.PIPER_BIN || 'piper';
const DIR = process.env.VOICES_DIR || path.resolve('voices');
const CACHE = path.join(process.env.DATA_DIR || 'data', 'voice-cache');
// voix proposées : langue → { femme, homme } (noms de fichiers sans .onnx), modifiables par la variable VOICES
const DEFAULT = { fr: { f: 'fr_FR-siwis-medium', m: 'fr_FR-tom-medium' }, en: { f: 'en_US-lessac-medium', m: 'en_US-ryan-medium' } };
const VOICES = (() => { try { return { ...DEFAULT, ...JSON.parse(process.env.VOICES || '{}') }; } catch { return DEFAULT; } })();

let running = 0; const queue = [];
const slot = () => new Promise(r => { if (running < 2) { running++; r(); } else queue.push(r); });
const free = () => { const n = queue.shift(); if (n) n(); else running--; };

/** Voix réellement installées sur ce serveur. */
export async function voicesAvailable() {
  const out = {};
  for (const [lang, v] of Object.entries(VOICES)) for (const [who, name] of Object.entries(v)) {
    try { await fs.access(path.join(DIR, name + '.onnx')); await fs.access(path.join(DIR, name + '.onnx.json')); (out[lang] ||= {})[who] = name; } catch { /* pas installée */ }
  }
  return out;
}
// texte nettoyé : pas de balises ni de caractères de contrôle, espaces simples
export const cleanText = s => String(s || '').replace(/<\/?[^>]{0,40}>/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
const wav = (pcm, rate) => { // en-tête WAV 16 bits mono
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]);
};

/** Texte → fichier WAV. lang : fr | en ; voice : une des voix de PRESETS (ou who : f | m) ; speed : 0.7 à 1.3. */
export async function speak(text, { lang = 'fr', who = 'm', voice = '', speed = 1 } = {}) {
  const preset = PRESETS[voice] ? voice : (who === 'f' ? 'femme' : 'homme'), P = PRESETS[preset];
  who = P.base;
  text = cleanText(text);
  if (!text) throw new UserError('Texte vide.');
  if (text.length > 700) throw new UserError('Texte trop long pour une seule phrase lue (700 caractères au maximum).');
  const have = await voicesAvailable(), l = have[lang] ? lang : Object.keys(have)[0];
  if (!l) throw new UserError('La voix off n\'est pas installée sur ce serveur.', 501);
  const name = have[l][who] || Object.values(have[l])[0];
  const sp = Math.min(1.3, Math.max(0.7, Number(speed) || 1)) * (P.speed || 1), pitch = P.pitch || 1;
  const key = crypto.createHash('sha256').update(`${name}|${preset}|${sp}|${text}`).digest('hex').slice(0, 32), file = path.join(CACHE, key + '.wav');
  try { return await fs.readFile(file); } catch { /* pas encore lue */ }
  const meta = JSON.parse(await fs.readFile(path.join(DIR, name + '.onnx.json'), 'utf8'));
  const rate = meta.audio?.sample_rate || 22050;
  await slot();
  let pcm;
  try {
    pcm = await new Promise((resolve, reject) => {
      const p = spawn(BIN, ['--model', path.join(DIR, name + '.onnx'), '--output_raw', '--length_scale', String(pitch / sp), '--sentence_silence', '0.35'], { stdio: ['pipe', 'pipe', 'ignore'] });
      const parts = []; let size = 0;
      const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new UserError('La voix a mis trop de temps. Essaie une phrase plus courte.', 504)); }, 60_000);
      p.stdout.on('data', c => { size += c.length; if (size > 40e6) p.kill('SIGKILL'); else parts.push(c); });
      p.on('error', e => { clearTimeout(timer); reject(e.code === 'ENOENT' ? new UserError('La voix off n\'est pas installée sur ce serveur.', 501) : e); });
      p.on('close', code => { clearTimeout(timer); code === 0 && size ? resolve(Buffer.concat(parts)) : reject(new UserError('La voix n\'a pas pu lire ce texte.')); });
      p.stdin.on('error', () => {}); p.stdin.end(text + '\n');
    });
  } finally { free(); }
  const out = wav(applyVoice(pcm.length % 2 ? pcm.subarray(0, pcm.length - 1) : pcm, rate, preset), rate);
  await fs.mkdir(CACHE, { recursive: true }).then(() => fs.writeFile(file, out)).catch(() => {});
  return out;
}
