// Outils externes (Tesseract, Poppler) lancés sous limites : mémoire, temps de calcul, taille des fichiers écrits,
// nombre de processus. Un fichier piégé ne peut pas épuiser ni encombrer le serveur. Rien ne passe par un shell.
import fs from 'node:fs';
const PRLIMIT = ['/usr/bin/prlimit', '/bin/prlimit'].find(p => { try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; } });
const MEM = Number(process.env.TOOL_MAX_MB || 1536) * 1024 * 1024;
/** Renvoie [programme, arguments] à passer à execFile ou spawn. */
export function limitedRun(bin, args) {
  if (!PRLIMIT || process.platform !== 'linux') return [bin, args];
  return [PRLIMIT, [`--as=${MEM}`, '--cpu=90', `--fsize=${200 * 1024 * 1024}`, '--core=0', '--', bin, ...args]];
}
