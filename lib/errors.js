// Erreurs destinées à l'utilisateur (message affiché tel quel) vs erreurs internes (masquées).
export class UserError extends Error {
  constructor(message, status = 400) { super(message); this.name = 'UserError'; this.status = status; }
}

/** Traduit les erreurs réseau courantes en message compréhensible. */
export function friendly(e) {
  if (e instanceof UserError) return e;
  const code = e?.code || e?.cause?.code || '';
  const name = e?.name || '';
  if (name === 'TimeoutError' || name === 'AbortError' || code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT') return new UserError('Le service distant n\'a pas répondu à temps. Réessaie dans un instant.', 504);
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return new UserError('Nom de domaine introuvable.', 400);
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'EHOSTUNREACH') return new UserError('Connexion refusée par le serveur distant.', 502);
  if (code === 'EPRIVATE') return new UserError('Adresse interne refusée.', 400);
  if (/certificate|SSL|TLS/i.test(e?.message || '')) return new UserError('Problème de certificat HTTPS sur le site analysé.', 502);
  return null; // inconnue : à masquer
}
