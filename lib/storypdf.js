// PDF → histoire : texte de chaque page découpé en scènes, avec l'illustration de la page quand il y en a une.
// Lu sur le serveur avec les outils libres Poppler (pdfinfo, pdftotext, pdfimages), rien n'est envoyé ailleurs.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { UserError } from './errors.js';

import { limitedRun } from './sandbox.js';
const run = (bin, args, timeout = 30_000) => new Promise((resolve, reject) => { const [b, a] = limitedRun(bin, args); execFile(b, a, { timeout, maxBuffer: 64e6, encoding: 'buffer', env: { PATH: process.env.PATH } }, (e, out) => e ? reject(e) : resolve(out)); });
const MAX_PAGES = 80, STORY_SECONDS = 290, CHARS_PER_S = 13;
const secondsOf = txt => Math.max(5, txt.length / CHARS_PER_S + 2.2); // durée d'une scène lue

/** Texte brut d'une page → paragraphes propres (coupures de mots réparées, numéros de page retirés). */
export function paragraphs(raw) {
  return raw.replace(/\r/g, '').replace(/\f/g, '\n\n').split(/\n\s*\n/)
    .map(p => p.replace(/-\n(?=\p{Ll})/gu, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(p => p && !/^\d{1,4}$/.test(p) && /\p{L}/u.test(p));
}
/** Paragraphes → scènes de 420 caractères au plus, coupées entre deux phrases. */
export function scenesOf(paras, max = 420) {
  const out = []; let cur = '';
  for (const p of paras) for (const s of p.split(/(?<=[.!?…»])\s+/)) {
    if (cur && (cur + ' ' + s).length > max) { out.push(cur); cur = s; } else cur = (cur ? cur + ' ' : '') + s;
    while (cur.length > max * 1.4) { const k = cur.lastIndexOf(' ', max); out.push(cur.slice(0, k > 0 ? k : max)); cur = cur.slice(k > 0 ? k + 1 : max); }
  }
  if (cur) out.push(cur);
  return out;
}
const captionOf = t0 => { const t = t0.replace(/\[[^\]\n]{1,24}\]\s*/g, ''); const s = t.split(/(?<=[.!?…])\s+/)[0]; return s.length <= 90 ? s : s.slice(0, s.lastIndexOf(' ', 86)) + '…'; };

export async function pdfToStory(buf) {
  if (buf.slice(0, 5).toString() !== '%PDF-') throw new UserError('Ce fichier n\'est pas un PDF.');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ct-pdf-')), file = path.join(dir, 'in.pdf');
  try {
    await fs.writeFile(file, buf);
    let info;
    try { info = (await run('pdfinfo', [file], 15_000)).toString(); }
    catch (e) { if (e.code === 'ENOENT') throw new UserError('La lecture des PDF n\'est pas installée sur ce serveur.', 501); throw new UserError('Ce PDF est illisible ou protégé par un mot de passe.'); }
    const pages = Math.min(MAX_PAGES, Number(/^Pages:\s+(\d+)/m.exec(info)?.[1] || 0));
    if (!pages) throw new UserError('Ce PDF ne contient aucune page.');
    const title = (/^Title:\s+(.+)$/m.exec(info)?.[1] || '').trim();
    // liste des images de chaque page (on ignore les masques de transparence)
    const list = (await run('pdfimages', ['-list', '-l', String(pages), file]).catch(() => Buffer.from(''))).toString().split('\n').slice(2)
      .map(l => l.trim().split(/\s+/)).filter(c => c.length > 5).map(c => ({ page: +c[0], num: +c[1], type: c[2], w: +c[3], h: +c[4] }));
    const scenes = []; let total = 0, truncated = false, firstLine = '';
    for (let p = 1; p <= pages && !truncated; p++) {
      const raw = (await run('pdftotext', ['-f', String(p), '-l', String(p), '-enc', 'UTF-8', file, '-'])).toString('utf8');
      if (p === 1) firstLine = raw.split('\n').map(x => x.trim()).find(Boolean) || '';
      const parts = scenesOf(paragraphs(raw));
      if (!parts.length) continue;
      // image : la plus grande image de la page, sinon le rendu de la page entière
      let image = null;
      const imgs = list.filter(x => x.page === p && x.type === 'image' && x.w >= 160 && x.h >= 160).sort((a, b) => b.w * b.h - a.w * a.h);
      if (imgs.length) {
        const pre = path.join(dir, `p${p}`);
        await run('pdfimages', ['-f', String(p), '-l', String(p), '-j', '-png', file, pre]).catch(() => {});
        const files = (await fs.readdir(dir)).filter(f => f.startsWith(`p${p}-`)).sort();
        const pageAll = list.filter(x => x.page === p), idx = pageAll.indexOf(imgs[0]), f = files[idx];
        if (f) { const b = await fs.readFile(path.join(dir, f)); if (b.length < 6e6) image = `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${b.toString('base64')}`; }
      }
      // page sans illustration : pas de rendu de la page (du texte en image ferait un mauvais plan) ; l'appli reprend l'image voisine
      for (const text of parts) {
        if (total + secondsOf(text) > STORY_SECONDS) { truncated = true; break; }
        total += secondsOf(text); scenes.push({ page: p, text, caption: captionOf(text), image });
      }
    }
    if (!scenes.length) throw new UserError('Aucun texte trouvé dans ce PDF. S\'il s\'agit de pages scannées, utilise d\'abord l\'outil « Image en texte ».');
    const t = title || (firstLine.length <= 60 && !/[.!?]$/.test(firstLine) ? firstLine : '');
    return { pages, title: t, scenes, truncated, seconds: Math.round(total) };
  } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
