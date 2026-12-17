// Construction des transactions Solana de paiement, sans bibliothèque :
// adresses dérivées (PDA / comptes de jetons associés), instructions SOL et SPL, sérialisation « legacy ».
// Le serveur prépare la transaction ; le portefeuille de l'utilisateur la signe et l'envoie (Wallet Standard).
import crypto from 'node:crypto';
import { b58decode, b58encode } from './walletsig.js';

export const SYSTEM = '11111111111111111111111111111111';
export const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';

/* ---------- Ed25519 : un point est-il sur la courbe ? (une PDA ne doit PAS l'être) ---------- */
const P = 2n ** 255n - 19n;
const D = (-121665n * modInv(121666n)) % P;
function modPow(b, e) { let r = 1n; b %= P; if (b < 0n) b += P; while (e > 0n) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; }
function modInv(a) { return modPow(((a % P) + P) % P, P - 2n); }
export function isOnCurve(bytes) {
  const b = Buffer.from(bytes); if (b.length !== 32) return false;
  const c = Buffer.from(b); c[31] &= 0x7f;
  const y = BigInt('0x' + Buffer.from(c).reverse().toString('hex'));
  if (y >= P) return false;
  const y2 = y * y % P, u = (y2 - 1n + P) % P, v = (((D + P) % P) * y2 + 1n) % P;
  const x2 = u * modInv(v) % P;
  if (x2 === 0n) return (b[31] & 0x80) === 0;
  return modPow(x2, (P - 1n) / 2n) === 1n;
}

/* ---------- Adresses dérivées ---------- */
export function findProgramAddress(seeds, programId) {
  const prog = b58decode(programId);
  for (let bump = 255; bump >= 0; bump--) {
    const h = crypto.createHash('sha256').update(Buffer.concat([...seeds.map(x => Buffer.from(x)), Buffer.from([bump]), prog, Buffer.from('ProgramDerivedAddress')])).digest();
    if (!isOnCurve(h)) return [b58encode(h), bump];
  }
  throw new Error('aucune adresse dérivée valide');
}
export const ata = (owner, mint, tokenProgram) => findProgramAddress([b58decode(owner), b58decode(tokenProgram), b58decode(mint)], ATA_PROGRAM)[0];

/* ---------- Sérialisation ---------- */
const compact = n => { const out = []; for (;;) { let b = n & 0x7f; n >>= 7; if (n) { out.push(b | 0x80); } else { out.push(b); return Buffer.from(out); } } };
const u64 = v => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; };

/** instructions : [{ programId, keys: [{ pubkey, isSigner, isWritable }], data: Buffer }] */
export function compileMessage({ feePayer, recentBlockhash, instructions }) {
  const metas = new Map();
  const touch = (k, s, w) => { const m = metas.get(k) || { s: false, w: false }; m.s ||= s; m.w ||= w; metas.set(k, m); };
  touch(feePayer, true, true);
  for (const ix of instructions) { for (const k of ix.keys) touch(k.pubkey, k.isSigner, k.isWritable); touch(ix.programId, false, false); }
  const rank = ([k, m]) => (k === feePayer ? -1 : m.s && m.w ? 0 : m.s ? 1 : m.w ? 2 : 3);
  const ordered = [...metas].sort((a, b) => rank(a) - rank(b));
  const keys = ordered.map(([k]) => k);
  const numSigners = ordered.filter(([, m]) => m.s).length;
  const header = Buffer.from([numSigners, ordered.filter(([, m]) => m.s && !m.w).length, ordered.filter(([, m]) => !m.s && !m.w).length]);
  const ixBytes = instructions.map(ix => Buffer.concat([Buffer.from([keys.indexOf(ix.programId)]), compact(ix.keys.length), Buffer.from(ix.keys.map(k => keys.indexOf(k.pubkey))), compact(ix.data.length), ix.data]));
  const message = Buffer.concat([header, compact(keys.length), ...keys.map(b58decode), b58decode(recentBlockhash), compact(instructions.length), ...ixBytes]);
  return { message, numSigners };
}
/** Transaction complète, signatures vides : le portefeuille remplit la sienne. */
export function serializeUnsigned(tx) {
  const { message, numSigners } = compileMessage(tx);
  return Buffer.concat([compact(numSigners), Buffer.alloc(64 * numSigners), message]);
}

/* ---------- Instructions de paiement ---------- */
export function solTransfer({ from, to, lamports, reference }) {
  return { programId: SYSTEM, data: Buffer.concat([Buffer.from([2, 0, 0, 0]), u64(lamports)]),
    keys: [{ pubkey: from, isSigner: true, isWritable: true }, { pubkey: to, isSigner: false, isWritable: true }, ...(reference ? [{ pubkey: reference, isSigner: false, isWritable: false }] : [])] };
}
export function createAtaIdempotent({ payer, owner, mint, tokenProgram }) {
  return { programId: ATA_PROGRAM, data: Buffer.from([1]), keys: [
    { pubkey: payer, isSigner: true, isWritable: true }, { pubkey: ata(owner, mint, tokenProgram), isSigner: false, isWritable: true },
    { pubkey: owner, isSigner: false, isWritable: false }, { pubkey: mint, isSigner: false, isWritable: false },
    { pubkey: SYSTEM, isSigner: false, isWritable: false }, { pubkey: tokenProgram, isSigner: false, isWritable: false }] };
}
export function tokenTransferChecked({ owner, to, mint, amount, decimals, tokenProgram, reference }) {
  return { programId: tokenProgram, data: Buffer.concat([Buffer.from([12]), u64(amount), Buffer.from([decimals])]), keys: [
    { pubkey: ata(owner, mint, tokenProgram), isSigner: false, isWritable: true }, { pubkey: mint, isSigner: false, isWritable: false },
    { pubkey: ata(to, mint, tokenProgram), isSigner: false, isWritable: true }, { pubkey: owner, isSigner: true, isWritable: false },
    ...(reference ? [{ pubkey: reference, isSigner: false, isWritable: false }] : [])] };
}
