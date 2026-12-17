// Adresses imitées : une adresse qui ressemble à celle d'un programme ou d'un jeton Solana officiel
// (même début, fin différente) est le signe classique d'un détournement : les fonds ou les jetons partent
// vers un programme contrôlé par quelqu'un d'autre.
import { F } from './report.js';

const OFFICIAL = {
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL': 'programme Associated Token Account',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': 'programme SPL Token',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb': 'programme Token-2022',
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr': 'programme Memo',
  'ComputeBudget111111111111111111111111111111': 'programme Compute Budget',
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s': 'programme Metaplex Token Metadata',
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4': 'programme Jupiter (agrégateur v6)',
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc': 'programme Orca Whirlpool',
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': 'programme Raydium AMM v4',
  'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK': 'programme Raydium CLMM',
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P': 'programme Pump.fun',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'jeton USDC',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': 'jeton USDT',
  'So11111111111111111111111111111111111111112': 'jeton Wrapped SOL',
};
const PREFIX = 8;
const byPrefix = new Map(Object.keys(OFFICIAL).map(a => [a.slice(0, PREFIX), a]));
const B58 = /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/g;

/** files : [{ path, text }] → constats « adresse imitée ». */
export function lookalikes(files) {
  const hits = new Map(); // adresse imitée -> { real, where }
  for (const { path, text } of files) {
    if (!/[1-9A-HJ-NP-Za-km-z]{32}/.test(text)) continue;
    const lines = text.length > 2_000_000 ? null : text.split(/\r?\n/);
    for (const m of text.matchAll(B58)) {
      const real = byPrefix.get(m[0].slice(0, PREFIX));
      if (!real || real === m[0]) continue;
      // tolérance : les adresses « …1111 » de programmes système peuvent apparaître tronquées
      if (/^1{10,}/.test(m[0].slice(PREFIX))) continue;
      const line = lines ? text.slice(0, m.index).split('\n').length : null;
      const h = hits.get(m[0]) || { real, where: [] };
      if (h.where.length < 5) h.where.push(line ? `${path}:${line}` : path);
      hits.set(m[0], h);
    }
  }
  return [...hits].map(([fake, { real, where }]) => Object.assign(F('crit', `Adresse imitée du ${OFFICIAL[real]}`,
    `Le code utilise ${fake}, qui commence comme l'adresse officielle du ${OFFICIAL[real]} (${real}) mais n'est pas la même. C'est la technique des adresses « sosies » : les transactions semblent normales, mais les comptes ou les fonds sont dirigés vers un programme contrôlé par quelqu'un d'autre.`,
    `Remplacer par l'adresse officielle ${real}, puis chercher qui a introduit l'adresse imitée (historique Git, dépendances). Ne pas signer de transaction avec cette version.`, where), { rule: 'Adresse imitée d\'un programme Solana officiel', agent: 'Agent Contrats' }));
}
