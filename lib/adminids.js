// Identité des administrateurs du site : uniquement les portefeuilles de ADMIN_WALLETS (.env du serveur).
// Module sans dépendance, pour que la liste des offres (accounts.js) puisse l'utiliser.
import crypto from 'node:crypto';

export const EVM = /^0x[0-9a-fA-F]{40}$/, SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export function walletId(addr) {
  const a = String(addr || '').trim();
  if (EVM.test(a)) return 'w_' + crypto.createHash('sha256').update(`evm:${a.toLowerCase()}`).digest('base64url').slice(0, 18);
  if (SOL.test(a)) return 'w_' + crypto.createHash('sha256').update(`solana:${a}`).digest('base64url').slice(0, 18);
  return null;
}
export const adminIds = () => new Set(String(process.env.ADMIN_WALLETS || '').split(/[,\s]+/).map(walletId).filter(Boolean));
export const isAdmin = u => !!u && !u.banned && u.kind === 'wallet' && adminIds().has(u.id);
