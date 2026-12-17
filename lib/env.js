// Réglages : les variables d'environnement de l'hébergeur passent en premier ; sinon le fichier .env
// à côté de server.js (serveur sans Docker, Windows, cPanel, Plesk…). Importé avant tout le reste.
import fs from 'node:fs';
try {
  for (const line of fs.readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* pas de fichier .env : rien à faire */ }
