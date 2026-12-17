// Analyse d'une application Android compilée (.apk), sans l'exécuter.
// - AndroidManifest.xml : décodé depuis son format binaire (AXML) puis passé aux règles Android
// - classes*.dex : extraction des chaînes de caractères (clés d'API, adresses http, secrets oubliés)
// - React Native (index.android.bundle), Cordova/Capacitor (assets web) : le JavaScript est analysé
// - Unity / Flutter : chaînes des bibliothèques (global-metadata.dat, libapp.so)
// - Certificat de signature : repère une application signée avec la clé de debug
import { F, finalize } from './report.js';
import { listZip } from './archive.js';
import { analyzeProject } from './project.js';
import { scanText, hitsToFindings } from './rules.js';
import { UserError } from './errors.js';

/* ---------- Décodeur AXML (XML binaire Android) ---------- */
export function decodeAxml(buf) {
  if (buf.length < 8 || buf.readUInt16LE(0) !== 0x0003) throw new Error('pas un AXML');
  let strings = [];
  const lines = [];
  let p = buf.readUInt16LE(2), depth = 0;
  const str = i => (i === 0xffffffff || i >= strings.length ? '' : strings[i]);
  while (p + 8 <= buf.length) {
    const type = buf.readUInt16LE(p), hsize = buf.readUInt16LE(p + 2), size = buf.readUInt32LE(p + 4);
    if (size < 8 || p + size > buf.length) break;
    if (type === 0x0001) { // pool de chaînes
      const count = buf.readUInt32LE(p + 8), flags = buf.readUInt32LE(p + 16), sStart = buf.readUInt32LE(p + 20);
      const utf8 = !!(flags & 0x100);
      strings = [];
      for (let k = 0; k < Math.min(count, 200_000); k++) {
        let o = p + sStart + buf.readUInt32LE(p + hsize + k * 4);
        if (utf8) {
          let n = buf[o++]; if (n & 0x80) o++; // longueur en caractères
          let b = buf[o++]; if (b & 0x80) b = ((b & 0x7f) << 8) | buf[o++];
          strings.push(buf.toString('utf8', o, o + b));
        } else {
          let n = buf.readUInt16LE(o); o += 2;
          if (n & 0x8000) { n = ((n & 0x7fff) << 16) | buf.readUInt16LE(o); o += 2; }
          strings.push(buf.toString('utf16le', o, o + n * 2));
        }
      }
    } else if (type === 0x0102) { // début d'élément
      const name = str(buf.readUInt32LE(p + 20));
      const aStart = buf.readUInt16LE(p + 24), aSize = buf.readUInt16LE(p + 26), aCount = buf.readUInt16LE(p + 28);
      const attrs = [];
      for (let k = 0; k < aCount; k++) {
        const a = p + 16 + aStart + k * aSize;
        const ns = buf.readUInt32LE(a), an = str(buf.readUInt32LE(a + 4)), raw = buf.readUInt32LE(a + 8);
        const dt = buf[a + 15], data = buf.readUInt32LE(a + 16);
        let v;
        if (raw !== 0xffffffff) v = str(raw);
        else if (dt === 0x12) v = data !== 0 ? 'true' : 'false';
        else if (dt === 0x10) v = String(data | 0);
        else if (dt === 0x11) v = '0x' + data.toString(16);
        else if (dt === 0x01) v = '@0x' + data.toString(16);
        else if (dt === 0x03) v = str(data);
        else v = String(data);
        attrs.push(`${ns !== 0xffffffff ? 'android:' : ''}${an}="${String(v).replace(/"/g, '&quot;')}"`);
      }
      lines.push(`${'  '.repeat(depth)}<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}>`);
      depth++;
    } else if (type === 0x0103) { depth = Math.max(0, depth - 1); }
    p += size;
  }
  return lines.join('\n');
}

/* ---------- Chaînes d'un fichier DEX ---------- */
export function dexStrings(buf, max = 150_000) {
  if (buf.length < 0x70 || buf.toString('latin1', 0, 4) !== 'dex\n') return [];
  const n = Math.min(buf.readUInt32LE(0x38), max), off = buf.readUInt32LE(0x3c), out = [];
  for (let k = 0; k < n; k++) {
    let o = buf.readUInt32LE(off + k * 4);
    if (o >= buf.length) continue;
    while (buf[o] & 0x80) o++; // longueur ULEB128
    o++;
    const end = buf.indexOf(0, o);
    if (end < 0) break;
    if (end - o >= 6 && end - o < 2000) out.push(buf.toString('utf8', o, end));
  }
  return out;
}

/** Suites de caractères imprimables (pour les bibliothèques natives et les métadonnées Unity). */
export function printable(buf, min = 16, max = 100_000) {
  const out = []; let cur = '';
  for (let i = 0; i < buf.length && out.length < max; i++) {
    const c = buf[i];
    if (c >= 0x20 && c < 0x7f) cur += String.fromCharCode(c);
    else { if (cur.length >= min) out.push(cur); cur = ''; }
  }
  return out;
}

const SECRETISH = /clé|secret|mot de passe|phrase|jeton|webhook|firebase/i;

export async function analyzeApk(buf, name = 'application.apk') {
  const entries = listZip(buf, { perFile: 40_000_000 });
  const get = n => entries.find(e => e.name === n);
  const man = get('AndroidManifest.xml');
  if (!man) throw new UserError('Ce fichier ne contient pas d\'AndroidManifest.xml : ce n\'est pas un APK.');
  const f = [], facts = [['Application', name]], files = [];

  let manifest = '';
  try { manifest = decodeAxml(man.get(2_000_000)); } catch { f.push(F('info', 'Manifeste illisible', 'Le fichier AndroidManifest.xml n\'a pas pu être décodé (format inattendu ou protégé).', 'Analyser le projet source (dossier Android) pour vérifier sa configuration.')); }
  if (manifest) {
    files.push({ path: 'AndroidManifest.xml', text: manifest });
    const pkg = manifest.match(/<manifest[^>]*\bpackage="([^"]+)"/); if (pkg) facts.push(['Paquet', pkg[1]]);
    const min = manifest.match(/android:minSdkVersion="(\d+)"/); if (min) { facts.push(['Android minimum', `API ${min[1]}`]); if (+min[1] < 23) f.push(F('low', `Fonctionne sur des Android très anciens (API ${min[1]})`, 'Ces versions n\'ont plus de correctifs de sécurité et manquent de protections modernes (permissions à l\'exécution, chiffrement par défaut).', 'Relever minSdkVersion à 23 ou plus si ton public le permet.')); }
    const perms = [...manifest.matchAll(/<uses-permission[^>]*android:name="android\.permission\.([A-Z_]+)"/g)].map(m => m[1]);
    const risky = perms.filter(p => /READ_SMS|RECEIVE_SMS|SEND_SMS|READ_CALL_LOG|READ_CONTACTS|RECORD_AUDIO|CAMERA|ACCESS_FINE_LOCATION|ACCESS_BACKGROUND_LOCATION|READ_EXTERNAL_STORAGE|MANAGE_EXTERNAL_STORAGE|SYSTEM_ALERT_WINDOW|REQUEST_INSTALL_PACKAGES|BIND_ACCESSIBILITY_SERVICE|QUERY_ALL_PACKAGES/.test(p));
    facts.push(['Permissions', `${perms.length} (dont ${risky.length} sensibles)`]);
    if (risky.length) f.push(F('info', `${risky.length} permission(s) sensible(s) demandée(s)`, 'Chaque permission sensible doit être justifiée : les magasins d\'applications et les utilisateurs se méfient des SMS, de l\'accessibilité ou de la localisation en arrière-plan.', 'Retirer les permissions non indispensables.', risky));
  }
  const nsc = entries.find(e => /^res\/xml\/.*network_security_config.*\.xml$/.test(e.name));
  if (nsc) { try { files.push({ path: 'network_security_config.xml', text: decodeAxml(nsc.get(500_000)) }); } catch { /* ignoré */ } }

  // Technologies
  const has = re => entries.some(e => re.test(e.name));
  const tech = [];
  if (has(/libunity\.so$|libil2cpp\.so$/)) tech.push('Unity');
  if (has(/libflutter\.so$/)) tech.push('Flutter');
  if (has(/index\.android\.bundle$/)) tech.push('React Native');
  if (has(/^assets\/(www|public)\/index\.html$/)) tech.push('Cordova / Capacitor');
  if (has(/^classes\d*\.dex$/) && !tech.length) tech.push('Java / Kotlin');
  facts.push(['Technologies', tech.join(', ')]);

  // Code JavaScript embarqué (React Native, Cordova, Capacitor)
  for (const e of entries.filter(e => /^assets\/.*\.(js|html|json)$|index\.android\.bundle$/.test(e.name)).slice(0, 80)) {
    try { files.push({ path: e.name, text: e.get(8_000_000).toString('utf8') }); } catch { /* trop gros */ }
  }

  // Chaînes de caractères du code compilé
  const strs = [];
  for (const e of entries.filter(e => /^classes\d*\.dex$/.test(e.name))) { try { strs.push(...dexStrings(e.get(60_000_000))); } catch { /* ignoré */ } }
  for (const e of entries.filter(e => /global-metadata\.dat$|libapp\.so$/.test(e.name))) { try { strs.push(...printable(e.get(60_000_000), 16)); } catch { /* ignoré */ } }
  facts.push(['Chaînes analysées', String(strs.length)]);
  if (strs.length) {
    const hits = scanText(strs.join('\n'), 'code compilé (chaînes)', new Map(), 'strings.txt');
    f.push(...hitsToFindings(hits).filter(x => SECRETISH.test(x.title)).map(x => ({ ...x, where: undefined, snippet: undefined })));
    const http = [...new Set(strs.filter(s => /^http:\/\/(?!localhost|127\.|10\.|192\.168\.|schemas\.android|www\.w3\.org|ns\.adobe|xml\.org|apache\.org)[\w.-]+\.[a-z]{2,}/i.test(s)).map(s => s.slice(0, 120)))];
    if (http.length) f.push(F('med', `${http.length} adresse(s) appelée(s) en http non chiffré`, 'L\'application contient des adresses en http : les échanges avec ces serveurs peuvent être lus et modifiés sur un réseau public.', 'Passer ces serveurs en https.', http.slice(0, 10)));
    const fb = [...new Set(strs.filter(s => /^https:\/\/[\w-]+\.firebaseio\.com\/?$|\.firebasedatabase\.app\/?$/.test(s)))];
    if (fb.length) f.push(F('info', 'Base Firebase utilisée', 'L\'adresse de la base Firebase est publique dans l\'application (c\'est normal) : sa sécurité repose entièrement sur ses règles d\'accès.', 'Vérifier que les règles Firebase n\'autorisent pas la lecture/écriture à tous (envoie aussi firestore.rules à ClawdTrust).', fb));
  }

  // Certificat de signature
  const cert = entries.find(e => /^META-INF\/.*\.(RSA|DSA|EC)$/i.test(e.name));
  if (cert) {
    try { if (/Android Debug/.test(cert.get(200_000).toString('latin1'))) f.push(F('high', 'Application signée avec la clé de debug', 'Cette clé est la même sur tous les ordinateurs de développement : n\'importe qui peut publier une fausse mise à jour de l\'application.', 'Signer la version publiée avec ta propre clé de release, gardée en lieu sûr.')); } catch { /* ignoré */ }
  } else if (has(/^META-INF\/MANIFEST\.MF$/)) facts.push(['Signature', 'schéma v2/v3']);

  // Règles et agents sur le manifeste et le JavaScript
  const proj = await analyzeProject({ files, allPaths: entries.map(e => e.name), checkDepsOnline: false });
  f.push(...proj.f.filter(x => !/Fichiers compilés dans le dépôt/.test(x.title)));
  facts.push(...proj.facts.filter(([k]) => /Flux|Fonctions|Bundles/.test(k)));
  return finalize({ kind: 'apk', target: name, facts, f, sub: 'Analyse statique de l\'application compilée : rien n\'est exécuté.' });
}
