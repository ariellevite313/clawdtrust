// Outils hors ligne : base58, test de courbe Ed25519, reconnaissance d'adresses.
import { F } from './report.js';

const P = 2n ** 255n - 19n;
const md = a => ((a % P) + P) % P;
const pw = (b, e) => { let r = 1n; b = md(b); while (e > 0n) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; };
const D = md(-121665n * pw(121666n, P - 2n));

/** Vrai si les 32 octets décompressent en point Ed25519 valide (comme curve25519-dalek). */
export function onCurve(by) {
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(by[i]);
  y = md(y & ((1n << 255n) - 1n));
  const u = md(y * y - 1n), v = md(D * y * y + 1n);
  const v3 = v * v % P * v % P, v7 = v3 * v3 % P * v % P;
  const x = md(u * v3 % P * pw(u * v7 % P, (P - 5n) / 8n));
  const vx = md(v * x % P * x);
  return vx === u || vx === md(-u);
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58(s) {
  let n = 0n;
  for (const c of s) { const i = B58.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); }
  const o = [];
  while (n > 0n) { o.unshift(Number(n & 255n)); n >>= 8n; }
  for (const c of s) { if (c === '1') o.unshift(0); else break; }
  return o;
}

export const isSolana = a => { const b = b58(a); return !!b && b.length === 32; };
export const isPda = a => { const b = typeof a === 'string' && b58(a); return !!b && b.length === 32 && !onCurve(b); };

export const KNOWN = {
  '11111111111111111111111111111111': 'System Program',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': 'SPL Token Program',
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL': 'Associated Token Program',
  'So11111111111111111111111111111111111111112': 'Wrapped SOL',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC',
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr': 'Memo Program',
  'BPFLoaderUpgradeab1e11111111111111111111111': 'BPF Upgradeable Loader',
};

export const PQ_SOL_WALLET = F('pq', 'Clé publique Ed25519 exposée par construction',
  'Sur Solana, l\'adresse EST la clé publique : elle est visible depuis la création du portefeuille. Un ordinateur quantique suffisamment puissant pourrait en déduire la clé privée.',
  'Aucun ordinateur quantique n\'en est capable aujourd\'hui. Pour se préparer : coffre post-quantique optionnel (Solana Winternitz Vault) pour l\'épargne longue, et suivre la migration de Solana.');

export const PQ_SOL_PDA = F('ok', 'Adresse dérivée (PDA) : aucune clé privée',
  'Cette adresse est hors de la courbe Ed25519. Aucune clé privée n\'existe, donc un ordinateur quantique n\'a rien à casser directement.',
  'Rien à corriger sur l\'adresse. Vérifier en revanche qui contrôle le programme propriétaire.');

/** Bitcoin et Ethereum : analyse de format (sans réseau). */
export function otherChain(a) {
  if (/^0x[0-9a-fA-F]{40}$/.test(a)) return {
    chain: 'Ethereum', f: [
      F('pq', 'Clé publique révélée dès la première transaction envoyée', 'L\'adresse Ethereum est un hash de la clé publique, mais dès que le portefeuille signe une transaction, la clé devient lisible sur la blockchain (secp256k1, vulnérable à Shor).', 'Garder l\'épargne longue sur une adresse qui n\'a jamais rien envoyé, et suivre les propositions de migration post-quantique d\'Ethereum.'),
      F('info', 'Si c\'est un contrat, il n\'a pas de clé privée', 'Un smart contract ne peut pas être cassé ainsi, mais son propriétaire (owner, admin, proxy) est souvent un portefeuille classique.', 'Vérifier qui contrôle le contrat et s\'il peut être mis à jour.')]
  };
  if (/^bc1p[02-9ac-hj-np-z]{58}$/i.test(a)) return {
    chain: 'Bitcoin Taproot', f: [
      F('crit', 'Clé publique visible dans l\'adresse elle-même', 'Les adresses Taproot (bc1p…) contiennent directement une clé publique : elle est exposée avant même la première dépense.', 'Pour l\'épargne longue, préférer une adresse bc1q… neuve jamais réutilisée. Suivre BIP-360 (P2MR), qui vise à corriger ce point.')]
  };
  if (/^bc1q[02-9ac-hj-np-z]{38}([02-9ac-hj-np-z]{20})?$/i.test(a) || (/^[13]/.test(a) && b58(a)?.length === 25)) return {
    chain: 'Bitcoin', f: [
      F('ok', 'Clé publique cachée derrière un hash', 'Ce type d\'adresse ne montre qu\'un résumé de la clé : elle reste protégée tant que l\'adresse n\'a jamais dépensé.', 'Ne jamais réutiliser une adresse après une dépense : envoyer la monnaie vers une adresse neuve.'),
      F('med', 'À vérifier : l\'adresse a-t-elle déjà dépensé ?', 'Après une première dépense, la clé publique est publiée et les fonds restants deviennent exposés.', 'Consulter l\'historique de l\'adresse sur un explorateur (mempool.space).')]
  };
  return null;
}
