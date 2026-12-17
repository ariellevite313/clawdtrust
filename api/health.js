// Vérification de santé : GET /api/health
export default function health(req, res) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify({ ok: true, service: 'clawdtrust', version: '1.0.0', node: process.version, rpc: process.env.SOLANA_RPC ? 'personnalisé' : 'public', github: process.env.GITHUB_TOKEN ? 'authentifié' : 'anonyme', apprentissage: process.env.CLAWDTRUST_LEARNING === 'off' ? 'désactivé' : (process.env.UPSTASH_REDIS_REST_URL ? 'Redis' : 'mémoire') }));
}
