// Analyseur de structure : retrouve les fonctions d'un fichier (nom, paramètres, début, fin, exportée ou non)
// et les imports, sans dépendance externe. C'est la « carte » du code qui permet de suivre une donnée
// d'une fonction à l'autre et d'un fichier à l'autre.
// Langages : JavaScript/TypeScript, Python, PHP, Go, C#, Java, Lua, GDScript.

export const langOf = p => /\.sol$/i.test(p) ? 'sol' : /\.(js|mjs|cjs|jsx|ts|tsx)$/i.test(p) ? 'js' : /\.py$/i.test(p) ? 'py' : /\.php$/i.test(p) ? 'php' : /\.go$/i.test(p) ? 'go' : /\.(cs|java|kt)$/i.test(p) ? 'cs' : /\.luau?$/i.test(p) ? 'lua' : /\.gd$/i.test(p) ? 'gd' : null;

const cleanParams = s => String(s || '').split(',').map(p => p.trim()
  .replace(/=.*$/, '').replace(/^\.\.\./, '').replace(/^(self|cls)$/, '').replace(/^&|^\*+/, '')
  .replace(/\s*:\s*[^,]+$/, '') // annotations TS/Python
  .split(/\s+/).pop().replace(/^\$/, '$')).filter(x => /^[$A-Za-z_][\w$]*$/.test(x));

// Fin d'un bloc à accolades : compte { } hors chaînes et commentaires
function braceEnd(lines, start) {
  let depth = 0, opened = false;
  for (let i = start; i < lines.length && i < start + 3000; i++) {
    const l = lines[i].replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, '""').replace(/\/\/.*$/, '');
    for (const c of l) {
      if (c === '{') { depth++; opened = true; } else if (c === '}') { depth--; if (opened && depth <= 0) return i; }
    }
    if (!opened && i > start + 3) return start; // fonction sans corps (déclaration)
  }
  return Math.min(lines.length - 1, start + 3000);
}
// Fin d'un bloc indenté (Python, GDScript)
function indentEnd(lines, start) {
  const base = lines[start].match(/^\s*/)[0].length;
  let last = start;
  for (let i = start + 1; i < lines.length; i++) {
    if (!lines[i].trim() || /^\s*#/.test(lines[i])) continue;
    if (lines[i].match(/^\s*/)[0].length <= base) break;
    last = i;
  }
  return last;
}
// Fin d'un bloc Lua (function … end)
function luaEnd(lines, start) {
  let depth = 0;
  for (let i = start; i < lines.length; i++) {
    const l = lines[i].replace(/--.*$/, '').replace(/(["'])(?:\\.|(?!\1)[^\\])*\1/g, '""');
    depth += (l.match(/\b(function|do|then)\b/g) || []).length - (l.match(/\belseif\b/g) || []).length;
    depth -= (l.match(/\bend\b/g) || []).length;
    if (depth <= 0 && i > start) return i;
    if (depth <= 0 && /\bend\b/.test(l)) return i;
  }
  return lines.length - 1;
}

export function parseFile(path, text) {
  const L = langOf(path);
  const out = { lang: L, functions: [], imports: [] };
  if (!L) return out;
  const lines = String(text).split(/\r?\n/);
  const add = (name, params, i, end, exported) => out.functions.push({ name, params: cleanParams(params), start: i, end, exported, path });

  lines.forEach((l, i) => {
    let m;
    if (L === 'js') {
      if ((m = l.match(/^\s*(export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/))) add(m[2], m[3], i, braceEnd(lines, i), !!m[1]);
      else if ((m = l.match(/^\s*(export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\s*\(([^)]*)\)|\(([^)]*)\)\s*(?::\s*[^=]+)?=>|([A-Za-z_$][\w$]*)\s*=>)/))) add(m[2], m[3] ?? m[4] ?? m[5], i, /=>\s*[^{\s]/.test(l) && !/\{\s*$/.test(l) ? i : braceEnd(lines, i), !!m[1]);
      else if ((m = l.match(/^\s*(?:static\s+|async\s+|public\s+|private\s+)*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*\{\s*$/)) && !/^(if|for|while|switch|catch|function|return)$/.test(m[1])) add(m[1], m[2], i, braceEnd(lines, i), false);
      else if ((m = l.match(/^\s*(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\s*\w*\s*\(([^)]*)\)|\(([^)]*)\)\s*=>)/))) add(m[1], m[2] ?? m[3], i, braceEnd(lines, i), true);
      if ((m = l.match(/^\s*import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s+["']([^"']+)["']/))) out.imports.push({ names: [m[1], ...(m[2] || '').split(',').map(x => x.trim().split(/\s+as\s+/).pop())].filter(Boolean), from: m[3] });
      if ((m = l.match(/(?:const|let|var)\s+(?:(\w+)|\{([^}]*)\})\s*=\s*require\(\s*["']([^"']+)["']\s*\)/))) out.imports.push({ names: [m[1], ...(m[2] || '').split(',').map(x => x.trim().split(':').pop().trim())].filter(Boolean), from: m[3] });
    } else if (L === 'py' || L === 'gd') {
      if ((m = l.match(/^(\s*)(?:async\s+)?(?:static\s+)?(?:def|func)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/))) add(m[2], m[3], i, indentEnd(lines, i), !m[2].startsWith('_'));
      if ((m = l.match(/^\s*from\s+([\w.]+)\s+import\s+([\w, ]+)/))) out.imports.push({ names: m[2].split(',').map(x => x.trim().split(/\s+as\s+/).pop()), from: m[1] });
    } else if (L === 'php') {
      if ((m = l.match(/^\s*(?:public|private|protected|static|\s)*function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/))) add(m[1], m[2], i, braceEnd(lines, i), true);
    } else if (L === 'go') {
      if ((m = l.match(/^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(([^)]*)\)/))) add(m[1], m[2].replace(/(\w+)\s+[\w.*[\]]+/g, '$1'), i, braceEnd(lines, i), /^[A-Z]/.test(m[1]));
    } else if (L === 'cs') {
      if ((m = l.match(/^\s*(?:\[[^\]]*\]\s*)*(?:(?:public|private|protected|internal|static|async|override|virtual|final|synchronized)\s+)*[\w<>[\],.?]+\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:throws [\w, ]+)?\s*\{?\s*$/)) && !/^(if|for|while|switch|catch|using|return|new)$/.test(m[1])) add(m[1], m[2].replace(/\[[^\]]*\]/g, '').replace(/@\w+(\([^)]*\))?/g, ''), i, braceEnd(lines, i), /public/.test(l));
    } else if (L === 'sol') {
      if ((m = l.match(/^\s*function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)([^{;]*)/))) { const f = { name: m[1], params: cleanParams(m[2].replace(/\b(memory|calldata|storage|payable)\b/g, '')), start: i, end: braceEnd(lines, i), exported: /public|external/.test(m[3]), path, modifiers: m[3] }; out.functions.push(f); }
    } else if (L === 'lua') {
      if ((m = l.match(/^\s*(local\s+)?function\s+([\w.:]+)\s*\(([^)]*)\)/))) add(m[2].split(/[.:]/).pop(), m[3], i, luaEnd(lines, i), !m[1]);
    }
  });
  return out;
}

/** Découpe les arguments d'un appel au premier niveau (gère chaînes, parenthèses, accolades). */
export function splitArgs(s) {
  const args = []; let depth = 0, q = null, cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\') { cur += s[++i] || ''; } else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; cur += c; continue; }
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) { if (depth === 0) { args.push(cur); return args; } depth--; }
    if (c === ',' && depth === 0) { args.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) args.push(cur);
  return args;
}
