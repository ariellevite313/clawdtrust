// Comprendre le projet : quelle technologie, et quelles protections manquent pour CETTE technologie.
import { F } from './report.js';

const has = (names, ...list) => list.some(n => names.has(n));

export function detectStack(deps, paths) {
  const names = new Set(deps.map(d => d.name.toLowerCase()));
  const p = paths.map(x => x.toLowerCase());
  const stack = [], f = [];
  const on = (cond, label) => { if (cond) stack.push(label); return cond; };

  const express = on(has(names, 'express'), 'Express');
  on(has(names, 'fastify'), 'Fastify');
  on(has(names, 'koa'), 'Koa');
  on(has(names, 'next'), 'Next.js');
  on(has(names, '@nestjs/core'), 'NestJS');
  const django = on(has(names, 'django') || p.some(x => x.endsWith('manage.py')), 'Django');
  const flask = on(has(names, 'flask'), 'Flask');
  on(has(names, 'fastapi'), 'FastAPI');
  on(p.some(x => x.endsWith('artisan')) || has(names, 'laravel/framework'), 'Laravel');
  on(p.some(x => x.endsWith('pom.xml') || x.endsWith('build.gradle')), 'Java / Spring');
  on(p.some(x => x.endsWith('gemfile')) || has(names, 'rails'), 'Ruby on Rails');
  on(has(names, 'github.com/gin-gonic/gin'), 'Go / Gin');
  on(p.some(x => x.endsWith('anchor.toml')), 'Solana / Anchor');
  on(p.some(x => x.endsWith('.sol')), 'Solidity');
  on(p.some(x => /(^|\/)dockerfile$/.test(x)), 'Docker');

  if (express) {
    if (!has(names, 'helmet')) f.push(F('med', 'Express sans en-têtes de sécurité (helmet)', 'Par défaut, Express n\'envoie aucune protection : pas de CSP, pas de HSTS, pas d\'anti-clickjacking.', 'npm install helmet, puis app.use(helmet()) au démarrage.'));
    if (!has(names, 'express-rate-limit', 'rate-limiter-flexible', 'express-slow-down', 'express-brute')) f.push(F('low', 'Pas de limitation de débit (Express)', 'Les routes de connexion peuvent être attaquées par force brute.', 'npm install express-rate-limit, et l\'appliquer au moins sur /login et /api.'));
    if (has(names, 'express-session', 'cookie-session') && !has(names, 'csurf', 'csrf-csrf', 'lusca', 'csrf-sync', 'tiny-csrf')) f.push(F('low', 'Sessions par cookie sans protection CSRF', 'Un site piégé peut faire exécuter des actions à un utilisateur connecté (changer son email, payer).', 'Ajouter une protection CSRF (csrf-csrf ou csrf-sync), ou des cookies SameSite=Strict.'));
  }
  if (flask) {
    if (!has(names, 'flask-talisman')) f.push(F('low', 'Flask sans en-têtes de sécurité (Talisman)', 'Flask n\'envoie aucune protection HTTP par défaut.', 'pip install flask-talisman, puis Talisman(app).'));
    if (!has(names, 'flask-limiter')) f.push(F('low', 'Pas de limitation de débit (Flask)', 'Les routes de connexion peuvent être attaquées par force brute.', 'pip install flask-limiter et limiter /login.'));
  }
  if (django && !has(names, 'django-axes', 'django-ratelimit', 'django-defender')) f.push(F('low', 'Pas de protection contre la force brute (Django)', 'Django ne limite pas les tentatives de connexion par défaut.', 'Installer django-axes ou django-ratelimit.'));
  return { stack, f };
}
