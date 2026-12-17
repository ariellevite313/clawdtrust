// Vérification des signatures de portefeuille, sans dépendance :
// - Solana (Phantom, Solflare) : ed25519 via node:crypto
// - EVM (MetaMask, réseau Arc) : personal_sign → keccak256 + récupération secp256k1 (BigInt)
import crypto from 'node:crypto';

/* ---------- Base58 (adresses et signatures Solana) ---------- */
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58decode(s) {
  s = String(s || '');
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(s)) throw new Error('base58 invalide');
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(B58.indexOf(c));
  const bytes = [];
  while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n; }
  for (const c of s) { if (c === '1') bytes.unshift(0); else break; }
  return Buffer.from(bytes);
}
export function b58encode(buf) {
  let n = BigInt('0x' + (Buffer.from(buf).toString('hex') || '0')), out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of buf) { if (b === 0) out = '1' + out; else break; }
  return out;
}
export const isSolanaAddress = a => { try { return b58decode(a).length === 32; } catch { return false; } };
export const isEvmAddress = a => /^0x[0-9a-fA-F]{40}$/.test(String(a || ''));

/* ---------- Keccak-256 ---------- */
const RC = [[0x00000001, 0x00000000], [0x00008082, 0x00000000], [0x0000808a, 0x80000000], [0x80008000, 0x80000000], [0x0000808b, 0x00000000], [0x80000001, 0x00000000], [0x80008081, 0x80000000], [0x00008009, 0x80000000], [0x0000008a, 0x00000000], [0x00000088, 0x00000000], [0x80008009, 0x00000000], [0x8000000a, 0x00000000], [0x8000808b, 0x00000000], [0x0000008b, 0x80000000], [0x00008089, 0x80000000], [0x00008003, 0x80000000], [0x00008002, 0x80000000], [0x00000080, 0x80000000], [0x0000800a, 0x00000000], [0x8000000a, 0x80000000], [0x80008081, 0x80000000], [0x00008080, 0x80000000], [0x80000001, 0x00000000], [0x80008008, 0x80000000]];
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const M64 = (1n << 64n) - 1n;
const rotl = (x, n) => n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64;
function keccakF(s) {
  for (let round = 0; round < 24; round++) {
    const C = [0, 1, 2, 3, 4].map(x => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
    for (let x = 0; x < 5; x++) { const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1); for (let y = 0; y < 25; y += 5) s[y + x] ^= D; }
    const B = new Array(25);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x + 5 * y]);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) s[x + 5 * y] = B[x + 5 * y] ^ (~B[(x + 1) % 5 + 5 * y] & M64 & B[(x + 2) % 5 + 5 * y]);
    s[0] ^= BigInt(RC[round][0] >>> 0) | (BigInt(RC[round][1] >>> 0) << 32n);
  }
}
export function keccak256(data) {
  const msg = Buffer.from(data), rate = 136;
  const padded = Buffer.alloc(Math.ceil((msg.length + 1) / rate) * rate);
  msg.copy(padded); padded[msg.length] ^= 0x01; padded[padded.length - 1] ^= 0x80;
  const s = new Array(25).fill(0n);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) s[i] ^= padded.readBigUInt64LE(off + i * 8);
    keccakF(s);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(s[i], i * 8);
  return out;
}

/* ---------- secp256k1 : récupération de la clé publique ---------- */
const P = 2n ** 256n - 2n ** 32n - 977n;
const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
const mod = (a, m = P) => ((a % m) + m) % m;
function inv(a, m = P) { let [x, y, r0, r1] = [0n, 1n, m, mod(a, m)]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [x, y] = [y, x - q * y]; } return mod(x, m); }
function powmod(b, e, m = P) { let r = 1n; b = mod(b, m); while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
// Coordonnées jacobiennes (X, Y, Z)
function jDouble([X, Y, Z]) {
  if (Y === 0n) return [0n, 1n, 0n];
  const S = mod(4n * X * Y * Y), M = mod(3n * X * X), X2 = mod(M * M - 2n * S);
  return [X2, mod(M * (S - X2) - 8n * Y ** 4n), mod(2n * Y * Z)];
}
function jAdd(p, q) {
  if (p[2] === 0n) return q; if (q[2] === 0n) return p;
  const [X1, Y1, Z1] = p, [X2, Y2, Z2] = q;
  const U1 = mod(X1 * Z2 * Z2), U2 = mod(X2 * Z1 * Z1), S1 = mod(Y1 * Z2 ** 3n), S2 = mod(Y2 * Z1 ** 3n);
  if (U1 === U2) return S1 === S2 ? jDouble(p) : [0n, 1n, 0n];
  const H = mod(U2 - U1), R = mod(S2 - S1), H2 = H * H, H3 = H2 * H, X3 = mod(R * R - H3 - 2n * U1 * H2);
  return [X3, mod(R * (U1 * H2 - X3) - S1 * H3), mod(H * Z1 * Z2)];
}
function jMul(pt, k) { let r = [0n, 1n, 0n], a = [pt[0], pt[1], 1n]; while (k > 0n) { if (k & 1n) r = jAdd(r, a); a = jDouble(a); k >>= 1n; } return r; }
const toAffine = ([X, Y, Z]) => { if (Z === 0n) return null; const zi = inv(Z), z2 = zi * zi % P; return [X * z2 % P, Y * z2 % P * zi % P]; };

/** Récupère la clé publique (64 octets X||Y) depuis l'empreinte et la signature r,s,recid. */
export function recoverPublicKey(hash, r, s, recid) {
  if (r <= 0n || r >= N || s <= 0n || s >= N) throw new Error('signature hors limites');
  const x = r + (recid & 2 ? N : 0n);
  if (x >= P) throw new Error('signature invalide');
  let y = powmod(mod(x ** 3n + 7n), (P + 1n) / 4n);
  if (mod(y * y) !== mod(x ** 3n + 7n)) throw new Error('point invalide');
  if ((y & 1n) !== BigInt(recid & 1)) y = P - y;
  const z = BigInt('0x' + Buffer.from(hash).toString('hex')) % N, ri = inv(r, N);
  const Q = toAffine(jAdd(jMul([x, y], mod(s * ri, N)), jMul(G, mod(-z * ri, N))));
  if (!Q) throw new Error('clé invalide');
  return Buffer.from(Q[0].toString(16).padStart(64, '0') + Q[1].toString(16).padStart(64, '0'), 'hex');
}
export const pubToAddress = pub => '0x' + keccak256(pub).subarray(12).toString('hex');

/** personal_sign (EIP-191) : renvoie l'adresse qui a signé le message. */
export function recoverEvmSigner(message, signature) {
  const sig = Buffer.from(String(signature).replace(/^0x/, ''), 'hex');
  if (sig.length !== 65) throw new Error('signature EVM invalide');
  const m = Buffer.from(message, 'utf8');
  const hash = keccak256(Buffer.concat([Buffer.from(`\x19Ethereum Signed Message:\n${m.length}`), m]));
  let v = sig[64]; if (v >= 27) v -= 27;
  const s = BigInt('0x' + sig.subarray(32, 64).toString('hex'));
  if (s > N / 2n) throw new Error('signature non canonique');
  return pubToAddress(recoverPublicKey(hash, BigInt('0x' + sig.subarray(0, 32).toString('hex')), s, v));
}
export function verifyEvm(address, message, signature) {
  try { return recoverEvmSigner(message, signature).toLowerCase() === String(address).toLowerCase(); } catch { return false; }
}

/* ---------- Solana : ed25519 ---------- */
const ED_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
export function verifySolana(address, message, signature) {
  try {
    const pub = b58decode(address);
    const sig = /^[0-9a-f]{128}$/i.test(signature) ? Buffer.from(signature, 'hex') : /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(signature) ? b58decode(signature) : Buffer.from(signature, 'base64');
    if (pub.length !== 32 || sig.length !== 64) return false;
    const key = crypto.createPublicKey({ key: Buffer.concat([ED_PREFIX, pub]), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(message, 'utf8'), key, sig);
  } catch { return false; }
}

/** Réservé aux tests : multiplication par le point de base et inverse modulaire. */
export const _test = { mulG: k => toAffine(jMul(G, k)), inv, N };
