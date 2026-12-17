// Serveur local (ou Render/Railway) : sert public/ et les routes /api/*.
// Lancer : node server.js  puis ouvrir http://localhost:3000
import './lib/env.js'; // en premier : lit le fichier .env avant que le reste ne lise ses réglages
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { loadModel, predict } from './lib/ml.js';
import scanAddress from './api/scan-address.js';
import scanRepo from './api/scan-repo.js';
import scanSite from './api/scan-site.js';
import health from './api/health.js';
import scanApi from './api/scan-api.js';
import feedback from './api/feedback.js';
import scanZip from './api/scan-zip.js';
import account from './api/account.js';
import ocr from './api/ocr.js';
import voice from './api/voice.js';
import storyPdf from './api/story-pdf.js';
import imagine from './api/imagine.js';
import admin from './api/admin.js';
import { mcpRoute } from './lib/mcp.js';
import { clientIp, ipBanned } from './lib/guard.js';

const routes = { '/api/admin': admin, '/api/admin/action': admin, '/api/imagine': imagine, '/api/imagine/job': imagine, '/api/imagine/file': imagine, '/api/ocr': ocr, '/api/voice': voice, '/api/story-pdf': storyPdf, '/api/scan-address': scanAddress, '/api/scan-repo': scanRepo, '/api/scan-site': scanSite, '/api/health': health, '/api/scan-api': scanApi, '/api/feedback': feedback, '/api/scan-zip': scanZip };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json' };
const root = path.resolve('public');

const SECURITY = JSON.parse(await fs.readFile('vercel.json', 'utf8')).headers[0].headers;

http.createServer(async (req, res) => {
  for (const h of SECURITY) res.setHeader(h.key, h.value);
  const { pathname } = new URL(req.url, 'http://x');
  if (ipBanned(clientIp(req))) { res.statusCode = 403; res.setHeader('content-type', 'text/plain; charset=utf-8'); return res.end('Accès refusé.'); }
  if (routes[pathname]) return routes[pathname](req, res);
  if (pathname === '/mcp' || pathname.startsWith('/mcp/k/')) return mcpRoute(req, res, pathname);
  if (/^\/api\/(auth|teams|billing|github)\/|^\/api\/(me|history|teams|prefs|keys)$|^\/api\/keys\/delete$/.test(pathname)) return account(req, res);
  if (pathname === '/app') { res.statusCode = 302; res.setHeader('location', '/app.html'); return res.end(); }
  let file;
  try { file = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname)); } catch { res.statusCode = 400; return res.end(); }
  if (!file.startsWith(root + path.sep)) { res.statusCode = 403; return res.end(); }
  let f;
  try { f = await cached(file); } catch { res.statusCode = 404; return res.end('Introuvable'); }
  res.setHeader('content-type', f.type);
  res.setHeader('etag', f.etag);
  res.setHeader('vary', 'Accept-Encoding');
  // images, polices, médias : gardés 7 jours ; pages, scripts et styles : revalidés à chaque visite (réponse 304 quasi vide)
  res.setHeader('cache-control', /\/(fonts|media|brand)\//.test(pathname) || /\.(png|jpe?g|webp|woff2|ico)$/.test(file) ? 'public, max-age=604800' : 'no-cache');
  if (req.headers['if-none-match'] === f.etag) { res.statusCode = 304; return res.end(); }
  const ae = req.headers['accept-encoding'] || '';
  if (f.br && /\bbr\b/.test(ae)) { res.setHeader('content-encoding', 'br'); return res.end(f.br); }
  if (f.gz && /\bgzip\b/.test(ae)) { res.setHeader('content-encoding', 'gzip'); return res.end(f.gz); }
  res.end(f.data);
}).listen(Number(process.env.PORT) || 3000, process.env.HOST || undefined, () => {
  import('./lib/aikeys-sync.js').then(m => m.startAiKeySync()).catch(e => console.warn('[clés IA]', e.message));
  console.log(`ClawdTrust sur http://localhost:${process.env.PORT || 3000}`);
  setImmediate(() => predict(loadModel(), 'a = b(c)')); // modèle chargé et préparé tout de suite : la 1re analyse n'attend pas
});

// Fichiers publics gardés en mémoire avec leurs versions compressées (relus si le fichier change)
const files = new Map();
async function cached(file) {
  const st = await fs.stat(file);
  if (!st.isFile()) throw new Error('pas un fichier');
  const hit = files.get(file);
  if (hit && hit.mtime === st.mtimeMs && hit.size === st.size) return hit;
  const data = await fs.readFile(file), ext = path.extname(file);
  const text = /^\.(html|js|css|svg|json|txt|map)$/.test(ext) && data.length > 600;
  const f = {
    data, mtime: st.mtimeMs, size: st.size, type: types[ext] || 'application/octet-stream',
    etag: `"${crypto.createHash('sha1').update(data).digest('base64url').slice(0, 20)}"`,
    gz: text ? zlib.gzipSync(data, { level: 9 }) : null,
    br: text ? zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }) : null,
  };
  files.set(file, f);
  return f;
}

process.on('unhandledRejection', e => console.error('Promesse rejetée non gérée :', e));
