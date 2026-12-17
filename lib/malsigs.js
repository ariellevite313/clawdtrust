// Signatures de code malveillant connu, lues comme du texte (sans rien exécuter). Module pur : marche aussi dans le navigateur.
export const SIGS = [
  [/\beval\s*\(\s*(base64_decode|gzinflate|gzuncompress|str_rot13|hex2bin)\s*\(/i, 'Code PHP caché puis exécuté (porte dérobée classique)'],
  [/\b(c99shell|r57shell|wso\s*shell|b374k|FilesMan|IndoXploit|china\s*chopper)\b/i, 'Porte dérobée web connue (webshell)'],
  [/@?\beval\s*\(\s*\$_(POST|GET|REQUEST|COOKIE)\s*\[/i, 'Porte dérobée : exécute ce que l\'attaquant envoie'],
  [/\b(assert|system|passthru|shell_exec)\s*\(\s*\$_(POST|GET|REQUEST|COOKIE)\b/i, 'Porte dérobée : commande envoyée par l\'attaquant'],
  [/stratum\+tcp:\/\/|\bxmrig\b|\bcoinhive\b|cryptonight|minexmr|nanopool\.org/i, 'Mineur de cryptomonnaie caché'],
  [/\bbash\s+-i\s*>&\s*\/dev\/tcp\/|\bnc\s+(-e|-c)\s+\/bin\/(ba)?sh|\/bin\/sh\s+-i\s*2>&1\s*\|\s*nc\b|socket\.socket\([^)]*\).{0,120}subprocess\.call\(\[["']\/bin\/(ba)?sh/i, 'Shell inversé : ouvre l\'accès du serveur à un pirate'],
  [/powershell(\.exe)?\s+[^\n]{0,80}(-enc(odedcommand)?\s+[A-Za-z0-9+/=]{40,}|iex\s*\(|downloadstring\s*\()/i, 'PowerShell caché qui télécharge et exécute du code'],
  [/"(pre|post)?install"\s*:\s*"[^"]*(curl|wget|powershell|node\s+-e|base64)[^"]*"/i, 'Script npm d\'installation qui télécharge ou exécute du code'],
  [/\b(atob|Buffer\.from)\s*\(\s*["'][A-Za-z0-9+/=]{300,}["']/, 'Gros bloc caché en base64 décodé dans le code'],
  [/\bString\.fromCharCode\s*\((\s*\d{2,3}\s*,){80,}/, 'Code JavaScript masqué (caractères codés)'],
  [/\b(keylogger|GetAsyncKeyState|SetWindowsHookEx)\b/, 'Enregistreur de frappes clavier'],
];
const EXEC_IN_PROJECT = /\.(exe|dll|scr|com|bat|cmd|ps1|vbs|vbe|js[ex]|wsf|hta|lnk|msi|jar)$/i;

/** Signatures de code malveillant dans un fichier texte → constats pour le rapport. */
export function malwareFindings(text, path = '') {
  const out = [];
  if (text.length > 6_000_000) return out;
  const lines = text.split('\n');
  for (const [re, title] of SIGS) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].length > 20_000) continue;
      if (re.test(lines[i])) { out.push({ sev: 'crit', cat: 'malware', title: `Code malveillant : ${title}`, where: [`${path || 'code'}:${i + 1}`], why: 'Ce motif est celui de logiciels malveillants connus. S\'il n\'a pas été mis là volontairement, le projet ou une dépendance a été piégé.', fix: 'Supprimer ce code, chercher comment il est arrivé (dépendance, accès volé, contributeur), changer les mots de passe et les clés du projet.' }); break; }
    }
  }
  return out;
}
/** Exécutables cachés dans une archive de code (un projet n'en a normalement pas besoin). */
export function hiddenExecutables(paths) {
  const bad = paths.filter(p => EXEC_IN_PROJECT.test(p) && !/(^|\/)(node_modules|vendor|gradle\/wrapper)\//.test(p) && !/gradle-wrapper\.jar$|mvnw\.cmd$|gradlew\.bat$/.test(p));
  return bad.length ? [{ sev: 'high', cat: 'malware', title: 'Fichiers exécutables cachés dans le projet', where: bad.slice(0, 10), why: 'Un projet de code n\'a pas besoin de programmes Windows ou de scripts exécutables tout faits. C\'est un moyen courant de cacher un virus.', fix: 'Vérifier chaque fichier listé avec un antivirus, et le retirer s\'il n\'est pas indispensable.' }] : [];
}

