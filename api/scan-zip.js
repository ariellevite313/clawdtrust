// Envoi d'un projet complet : .zip, .tar.gz, .apk ou un fichier de code. Corps brut (application/octet-stream).
import { rawHandler } from '../lib/handler.js';
import { analyzeArchive } from '../lib/upload.js';
import { analyzeApk } from '../lib/apk.js';
import { listZip } from '../lib/archive.js';
import { think } from '../lib/brain.js';

// Vercel limite le corps d'une requête à 4,5 Mo ; ailleurs (Render, serveur perso) on accepte plus.
const MAX = Number(process.env.MAX_UPLOAD_MB || (process.env.VERCEL ? 4.4 : 100)) * 1e6;
const isApk = (buf, name) => /\.apk$/i.test(name) || (buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50 && (() => { try { const e = listZip(buf); return e.some(x => x.name === 'AndroidManifest.xml') && e.some(x => /^classes\d*\.dex$/.test(x.name)); } catch { return false; } })());
export const config = { api: { bodyParser: false } };
export default rawHandler(async (buf, name, { t0 }) => think(await (isApk(buf, name) ? analyzeApk : analyzeArchive)(buf, name), { deadline: t0 + 55_000 }), { maxBytes: MAX });
