// Extrait les textes français (littéraux JS) du moteur et du serveur, avec un vrai découpage lexical.
// Usage : node tools/extract-fr.mjs [--missing]   (--missing : seulement ceux absents de i18n/en.json)
import fs from 'node:fs';
const FRW = /\b(le|la|les|des|une|un|du|est|sont|dans|pour|avec|sans|pas|ou|et|au|aux|qui|que|ce|cette|ces|sur|par|peut|doit|ton|ta|tes|n'|d'|l')\b|[éèêàçùôî]/i;

export function literals(src) {
  const out = []; let i = 0, prev = '';
  const regexOk = () => prev === '' || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || /(return|typeof|case|in|of)$/.test(prev);
  const readStr = q => { let s = ''; i++; while (i < src.length && src[i] !== q && src[i] !== '\n') { if (src[i] === '\\') { s += src[i + 1] === 'n' ? '\n' : src[i + 1]; i += 2; } else s += src[i++]; } i++; return s; };
  const readTpl = () => { let s = ''; i++; while (i < src.length && src[i] !== '`') {
    if (src[i] === '\\') { s += src[i + 1] === 'n' ? '\n' : src[i + 1]; i += 2; }
    else if (src[i] === '$' && src[i + 1] === '{') { let d = 1; i += 2; const st = i; while (i < src.length && d) { if (src[i] === '{') d++; else if (src[i] === '}') d--; else if (src[i] === '`') { readTpl(); continue; } else if (src[i] === "'" || src[i] === '"') { readStr(src[i]); continue; } i++; } const inner = src.slice(st, i - 1); literals(inner).forEach(x => out.push(x)); s += '{}'; }
    else s += src[i++]; } i++; return s; };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? src.length : i + 2; continue; }
    if (c === "'" || c === '"') { out.push(readStr(c)); prev = 'x'; continue; }
    if (c === '`') { out.push(readTpl()); prev = 'x'; continue; }
    if (c === '/' && regexOk()) { i++; let cls = false; while (i < src.length && (cls || src[i] !== '/') && src[i] !== '\n') { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; while (/[a-z]/.test(src[i] || '')) i++; prev = 'x'; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (/[\w$]/.test(c)) { let w = ''; while (/[\w$]/.test(src[i] || '')) w += src[i++]; prev = (prev + ' ').slice(-1) === ' ' ? w : w; continue; }
    prev = c; i++;
  }
  return out;
}
export function frenchStrings() {
  const files = [...fs.readdirSync('lib').filter(f => f.endsWith('.js')).map(f => 'lib/' + f), ...fs.readdirSync('api').map(f => 'api/' + f)];
  const set = new Map();
  for (const f of files) for (const s of literals(fs.readFileSync(f, 'utf8'))) {
    if (s.length < 5 || !/\s/.test(s) || !FRW.test(s) || /^[\w./:#-]+$/.test(s)) continue;
    if (!set.has(s)) set.set(s, f);
  }
  return set;
}
if (process.argv[1].endsWith('extract-fr.mjs')) {
  const set = frenchStrings();
  const dict = fs.existsSync('i18n/en.json') ? JSON.parse(fs.readFileSync('i18n/en.json', 'utf8')) : {};
  const rows = [...set].filter(([s]) => !process.argv.includes('--missing') || !dict[s]);
  fs.writeFileSync('/tmp/fr-new.json', JSON.stringify(rows.map(([s, f]) => ({ f, s }))));
  console.log(set.size, 'chaînes françaises,', rows.length, process.argv.includes('--missing') ? 'sans traduction' : 'listées');
}
