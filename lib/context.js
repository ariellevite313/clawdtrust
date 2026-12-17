// Contexte de la requête en cours (mode d'analyse), accessible partout sans le passer de fonction en fonction.
import { AsyncLocalStorage } from 'node:async_hooks';
const als = new AsyncLocalStorage();
export const withContext = (ctx, fn) => als.run(ctx, fn);
/** auto (défaut) | fast : règles locales seulement, sans réseau ni IA | deep : tout, y compris les vérifications en ligne (dépendances, licences) */
export const mode = () => als.getStore()?.mode || 'auto';
/** Jeton GitHub de l'utilisateur connecté (dépôts privés), sinon celui du serveur. */
/** L'utilisateur a accepté d'aider ClawdTrust à apprendre (case « Aider à améliorer ClawdTrust »). Refusé par défaut. */
export const learnAllowed = () => als.getStore()?.learn === true;
/** Jeton GitHub de l'utilisateur connecté (dépôts privés), sinon celui du serveur. */
export const githubToken = () => als.getStore()?.ghToken || process.env.GITHUB_TOKEN || '';
