// Texte depuis une image (photo, capture, document) avec Tesseract, installé sur le serveur.
// Aucun service externe : l'image est lue sur place puis oubliée.
import { execFile } from 'node:child_process';
import { UserError } from './errors.js';
import { checkImage } from './malware.js';
import { limitedRun } from './sandbox.js';

const BIN = process.env.TESSERACT_BIN || 'tesseract';
const LANGS = process.env.OCR_LANGS || 'fra+eng';
let available = null;
const run = (args, input, timeout = 45_000) => new Promise((resolve, reject) => {
  const [bin, a] = limitedRun(BIN, args); // mémoire, temps et fichiers bornés : une image piégée ne peut pas épuiser le serveur
  const p = execFile(bin, a, { timeout, maxBuffer: 16e6, encoding: 'utf8', env: { PATH: process.env.PATH, OMP_THREAD_LIMIT: '1', TESSDATA_PREFIX: process.env.TESSDATA_PREFIX || '' } }, (err, out, errOut) => err ? reject(Object.assign(err, { stderr: errOut })) : resolve(out));
  if (input) { p.stdin.on('error', () => {}); p.stdin.end(input); }
});
export async function ocrAvailable() {
  if (available !== null) return available;
  try { const l = await run(['--list-langs'], null, 8000); available = LANGS.split('+').filter(x => l.includes(x)); if (!available.length) available = false; }
  catch { available = false; }
  return available;
}
const isImage = b => b.length > 8 && (b[0] === 0x89 && b[1] === 0x50 /* PNG */ || b[0] === 0xff && b[1] === 0xd8 /* JPEG */ || b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' || b.slice(0, 2).toString() === 'BM' || b.slice(0, 4).toString() === 'GIF8' );  // TIFF refusé : format trop permissif pour des fichiers inconnus

/** Image (PNG, JPEG, WebP, GIF, BMP) → texte, mise en page des paragraphes conservée. */
export async function imageToText(buf) {
  if (!isImage(buf)) throw new UserError('Format d\'image non pris en charge. Envoie une image PNG, JPEG ou WebP.');
  checkImage(buf); // vrai format et pas de bombe de pixels
  const langs = await ocrAvailable();
  if (!langs) throw new UserError('La lecture de texte n\'est pas installée sur ce serveur (Tesseract).', 501);
  let out;
  try { out = await run(['stdin', 'stdout', '-l', langs.join('+'), '--psm', '3', '-c', 'preserve_interword_spaces=1'], buf); }
  catch (e) { if (e.killed) throw new UserError('La lecture de l\'image a pris trop de temps. Essaie avec une image plus petite.', 504); throw new UserError('Image illisible : essaie une photo plus nette et bien éclairée.'); }
  const text = out.replace(/\f/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const words = text ? text.split(/\s+/).length : 0;
  return { kind: 'ocr', text, words, lines: text ? text.split('\n').length : 0, langs };
}
