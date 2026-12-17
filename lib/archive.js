// Lecture d'archives envoyées par l'utilisateur (.zip, .tar, .tar.gz / .tgz), entièrement en mémoire.
// Rien n'est écrit sur le disque, rien n'est exécuté.
// Protections : bombes zip (taille décompressée bornée fichier par fichier ET au total),
// nombre de fichiers borné, fichiers chiffrés et binaires ignorés.
import zlib from 'node:zlib';
import { UserError } from './errors.js';

// Un fichier envoyé peut faire jusqu'à 100 Mo. Le code lu en mémoire reste borné (total),
// puis le fichier est oublié : seul ce que ClawdTrust a APPRIS du travail est conservé.
export const LIMITS = { files: 40_000, perFile: 12_000_000, total: 200_000_000 };

const BINARY_EXT = /\.(png|jpe?g|gif|webp|bmp|ico|psd|tga|tif|dds|ktx|exr|hdr|mp3|wav|ogg|flac|mp4|mov|avi|webm|fbx|obj|blend|glb|gltf|uasset|umap|unity3d|assets|bundle|pak|ttf|otf|woff2?|zip|gz|7z|rar|pdf|bin|dat|exe|dll|so|dylib|a|lib|o|class|jar|apk|aab|ipa|pyc|wasm|db|sqlite|mdb|mat|asset|prefab|anim|controller|meta)$/i;
export const isBinaryPath = p => BINARY_EXT.test(p);
const looksBinary = buf => buf.subarray(0, 8000).includes(0);

function pushFile(out, state, path, getData, size) {
  path = path.replace(/\\/g, '/').replace(/^\.?\//, '');
  if (!path || path.endsWith('/') || path.split('/').includes('..')) return;
  state.count++;
  if (state.count > LIMITS.files) throw new UserError(`Archive trop grosse : plus de ${LIMITS.files} fichiers.`);
  const entry = { path, size };
  out.all.push(entry);
  if (isBinaryPath(path) || size > LIMITS.perFile) return;
  if (state.total + size > LIMITS.total) { state.truncated = true; return; }
  let buf;
  try { buf = getData(); } catch { state.skipped++; return; } // corrompu ou trop gros une fois décompressé
  if (!buf || looksBinary(buf)) return;
  state.total += buf.length;
  out.files.push({ path, size: buf.length, text: buf.toString('utf8') });
}

/** Liste les entrées d'un ZIP (APK compris) avec un accès paresseux et borné à leur contenu. */
export function listZip(buf, { perFile = LIMITS.perFile } = {}) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new UserError('Fichier ZIP invalide ou endommagé.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (p === 0xffffffff || count === 0xffff) throw new UserError('Archive ZIP64 non prise en charge : recompresse le projet sans les gros fichiers (images, vidéos, dépendances).');
  const out = [];
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new UserError('Répertoire ZIP endommagé.');
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    out.push({
      name, size: usize, encrypted: !!(flags & 1),
      get: (max = perFile) => {
        if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error('local');
        const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        const data = buf.subarray(start, start + csize);
        if (method === 0) return data.subarray(0, max);
        if (method === 8) return zlib.inflateRawSync(data, { maxOutputLength: max });
        throw new Error('méthode');
      },
    });
    if (out.length > LIMITS.files) throw new UserError(`Archive trop grosse : plus de ${LIMITS.files} fichiers.`);
  }
  return out;
}

export function readZip(buf) {
  const out = { files: [], all: [] }, state = { count: 0, total: 0, skipped: 0, truncated: false, encrypted: 0 };
  for (const e of listZip(buf)) {
    if (e.encrypted) { state.encrypted++; continue; }
    pushFile(out, state, e.name, () => e.get(), e.size);
  }
  return { ...out, ...state };
}

export function readTar(buf) {
  const out = { files: [], all: [] }, state = { count: 0, total: 0, skipped: 0, truncated: false, encrypted: 0 };
  let p = 0, longName = null;
  while (p + 512 <= buf.length) {
    const h = buf.subarray(p, p + 512);
    if (h.every(b => b === 0)) break;
    const str = (a, b) => h.toString('utf8', a, b).replace(/\0.*$/s, '');
    const size = parseInt(str(124, 136).trim() || '0', 8) || 0;
    const type = String.fromCharCode(h[156] || 48);
    const prefix = h.toString('utf8', 257, 263).startsWith('ustar') ? str(345, 500) : '';
    let name = longName || (prefix ? `${prefix}/${str(0, 100)}` : str(0, 100));
    longName = null;
    const dataStart = p + 512;
    p = dataStart + Math.ceil(size / 512) * 512;
    if (type === 'L') { longName = buf.toString('utf8', dataStart, dataStart + size).replace(/\0.*$/s, ''); continue; }
    if (type === 'x') { const m = buf.toString('utf8', dataStart, dataStart + size).match(/\d+ path=([^\n]+)\n/); if (m) longName = m[1]; continue; }
    if (type !== '0' && type !== '\0' && type !== '7') continue;
    pushFile(out, state, name, () => buf.subarray(dataStart, dataStart + Math.min(size, LIMITS.perFile)), size);
  }
  return { ...out, ...state };
}

/** Détecte le format et lit l'archive. */
export function readArchive(buf, name = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 4) throw new UserError('Fichier vide.');
  if (buf.readUInt32LE(0) === 0x04034b50 || buf.readUInt32LE(0) === 0x06054b50) return readZip(buf);
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    let raw;
    try { raw = zlib.gunzipSync(buf, { maxOutputLength: LIMITS.total + 50_000_000 }); }
    catch { throw new UserError('Archive .tar.gz trop grosse une fois décompressée, ou endommagée.'); }
    return readTar(raw);
  }
  if (buf.length > 262 && buf.toString('utf8', 257, 262) === 'ustar') return readTar(buf);
  // Un seul fichier texte envoyé tel quel
  if (!looksBinary(buf)) return { files: [{ path: name || 'fichier', size: buf.length, text: buf.toString('utf8') }], all: [{ path: name || 'fichier', size: buf.length }], count: 1, total: buf.length, skipped: 0, truncated: false, encrypted: 0 };
  throw new UserError('Format non pris en charge. Envoie un .zip, un .tar.gz ou un fichier de code.');
}
