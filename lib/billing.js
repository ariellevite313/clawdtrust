// Abonnements ClawdTrust (Pro 6 $, Plus 10 $ = 3 × Pro, Max 30 $ = 10 × Plus) par mois, payés en crypto, vérifié directement sur la blockchain.
// Moyens : USDC sur Arc, USDC sur Solana, SOL, et jeton CLT (Solana) avec 20 % de réduction.
// Aucune donnée de paiement n'est confiée à un tiers : le serveur relit la transaction publique.
import crypto from 'node:crypto';
import { fetchRetry } from './net.js';
import { load, update, newId } from './store.js';
import { b58encode, isSolanaAddress, isEvmAddress } from './walletsig.js';
import { UserError } from './errors.js';
import { ata, serializeUnsigned, solTransfer, tokenTransferChecked, createAtaIdempotent } from './soltx.js';

// Offres payantes : prix mensuel et multiplicateur d'usage par rapport à Pro (comme les offres de Claude)
export const TIERS = {
  pro: { usd: Number(process.env.PRICE_PRO || process.env.PRICE_USD || 6), mult: 1, name: 'Pro' },
  plus: { usd: Number(process.env.PRICE_PLUS || 10), mult: 3, name: 'Plus' },
  max: { usd: Number(process.env.PRICE_MAX || 30), mult: 30, name: 'Max' },
};
export const PRICE_USD = TIERS.pro.usd;
export const tierOf = t => (TIERS[t] ? t : 'pro');
export const PLAN_DAYS = Number(process.env.PLAN_DAYS || 30);
export const CLT_DISCOUNT = Number(process.env.CLT_DISCOUNT ?? 0.2);
const USDC_SOL = process.env.USDC_MINT || 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'; // USDC_MINT : autre mint pour tester sur devnet
const WSOL = 'So11111111111111111111111111111111111111112';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const ARC = { chainId: 5042, hex: '0x13b2', name: 'Arc', rpc: process.env.ARC_RPC || 'https://rpc.mainnet.arc.io', explorer: 'https://explorer.arc.io', usdc: '0x3600000000000000000000000000000000000000', system: '0xfffffffffffffffffffffffffffffffffffffffe' };
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const SOL_RPC = () => process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
const cfg = () => ({ sol: process.env.TREASURY_SOLANA || '', arc: (process.env.TREASURY_ARC || '').toLowerCase(), clt: process.env.CLT_MINT || '' });

/* ---------- Appels RPC ---------- */
async function rpc(url, method, params, { timeout = 12_000 } = {}) {
  const r = await fetchRetry(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, { tries: 2, timeout });
  if (!r.ok) throw new Error(`RPC ${method} HTTP ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(`RPC ${method} : ${j.error.message || 'erreur'}`);
  return j.result;
}
export const solRpc = (m, p) => rpc(SOL_RPC(), m, p);
const arcRpc = (m, p) => rpc(ARC.rpc, m, p);

/* ---------- Prix (Jupiter, CoinGecko en secours, ou fixés par l'administrateur) ---------- */
const priceCache = new Map();
async function usdPrice(mint) {
  const fixed = mint === WSOL ? process.env.SOL_PRICE_USD : mint === cfg().clt ? process.env.CLT_PRICE_USD : null;
  if (fixed) return Number(fixed);
  const c = priceCache.get(mint);
  if (c && Date.now() - c.at < 60_000) return c.v;
  let v = null;
  try { const r = await fetchRetry(`https://lite-api.jup.ag/price/v3?ids=${mint}`, {}, { tries: 2, timeout: 8_000 }); if (r.ok) v = Number((await r.json())?.[mint]?.usdPrice) || null; } catch { /* secours */ }
  if (!v && mint === WSOL) { try { const r = await fetchRetry('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', {}, { tries: 2, timeout: 8_000 }); if (r.ok) v = Number((await r.json())?.solana?.usd) || null; } catch { /* indisponible */ } }
  if (!v) throw new UserError('Prix indisponible pour le moment : réessaie dans une minute ou paie en USDC.', 503);
  priceCache.set(mint, { v, at: Date.now() });
  return v;
}
const mintInfo = new Map();
async function tokenInfo(mint) {
  if (mintInfo.has(mint)) return mintInfo.get(mint);
  const r = await solRpc('getAccountInfo', [mint, { encoding: 'jsonParsed' }]);
  const info = { decimals: r?.value?.data?.parsed?.info?.decimals, program: r?.value?.owner };
  if (typeof info.decimals !== 'number' || ![TOKEN, TOKEN22].includes(info.program)) throw new UserError('Jeton de paiement mal configuré sur le serveur.', 503);
  mintInfo.set(mint, info);
  return info;
}
const units = (usd, price, dec) => { const x = usd / price; return BigInt(Math.ceil(x * 10 ** dec)); };

/* ---------- Moyens de paiement disponibles ---------- */
export function methods(tier = 'pro') {
  const c = cfg(), m = [], PRICE_USD = TIERS[tierOf(tier)].usd;
  if (c.arc && isEvmAddress(c.arc)) m.push({ id: 'usdc-arc', label: 'USDC', network: 'Arc', wallet: 'evm', usd: PRICE_USD });
  if (c.sol && isSolanaAddress(c.sol)) {
    m.push({ id: 'usdc-sol', label: 'USDC', network: 'Solana', wallet: 'solana', usd: PRICE_USD });
    m.push({ id: 'sol', label: 'SOL', network: 'Solana', wallet: 'solana', usd: PRICE_USD });
    if (c.clt && isSolanaAddress(c.clt)) m.push({ id: 'clt', label: 'CLT', network: 'Solana', wallet: 'solana', usd: +(PRICE_USD * (1 - CLT_DISCOUNT)).toFixed(2), discount: CLT_DISCOUNT });
  }
  return m;
}

/* ---------- Devis : montant figé 15 minutes, lié au compte et à une référence unique ---------- */
export async function makeQuote(user, method, payer, tier = 'pro') {
  tier = tierOf(tier);
  const m = methods(tier).find(x => x.id === method);
  if (!m) throw new UserError('Moyen de paiement indisponible.');
  const c = cfg(), q = { id: newId('q_'), uid: user.id, method, tier, usd: m.usd, createdAt: Date.now(), exp: Date.now() + 15 * 60_000 };
  if (m.wallet === 'evm') {
    if (!isEvmAddress(payer)) throw new UserError('Connecte MetaMask pour payer sur Arc.');
    Object.assign(q, { payer: payer.toLowerCase(), to: c.arc, chain: ARC, valueWei: (BigInt(Math.round(m.usd * 1e6)) * 10n ** 12n).toString(), display: `${m.usd} USDC` });
  } else {
    if (!isSolanaAddress(payer)) throw new UserError('Connecte Phantom ou Solflare pour payer sur Solana.');
    q.payer = payer; q.to = c.sol; q.reference = b58encode(crypto.randomBytes(32));
    if (method === 'sol') { const p = await usdPrice(WSOL); q.lamports = units(m.usd, p, 9).toString(); q.price = p; q.display = `${(Number(q.lamports) / 1e9).toFixed(4)} SOL`; }
    else {
      const mint = method === 'clt' ? c.clt : USDC_SOL;
      const info = method === 'clt' ? await tokenInfo(mint) : { decimals: 6, program: TOKEN };
      const p = method === 'clt' ? await usdPrice(mint) : 1;
      Object.assign(q, { mint, decimals: info.decimals, program: info.program, price: p, amount: units(m.usd, p, info.decimals).toString() });
      q.display = `${(Number(q.amount) / 10 ** info.decimals).toLocaleString('en-US', { maximumFractionDigits: 4 })} ${method === 'clt' ? 'CLT' : 'USDC'}`;
    }
  }
  await update('quotes', {}, all => { for (const [k, v] of Object.entries(all)) if (v.exp < Date.now() - 3600_000) delete all[k]; all[q.id] = q; });
  return q;
}

/* ---------- Vérification sur la blockchain ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function verifySolanaPayment(q, sig) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(sig)) throw new UserError('Identifiant de transaction Solana invalide.');
  let tx = null;
  for (let i = 0; i < 12 && !tx; i++) { tx = await solRpc('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]).catch(() => null); if (!tx) await sleep(2500); }
  if (!tx) throw new UserError('Transaction pas encore confirmée : réessaie la vérification dans un instant.', 409);
  if (tx.meta?.err) throw new UserError('La transaction a échoué sur la blockchain.');
  const keys = tx.transaction.message.accountKeys.map(k => (typeof k === 'string' ? k : k.pubkey));
  if (!keys.includes(q.reference)) throw new UserError('Cette transaction ne correspond pas à ce paiement (référence absente).');
  if (tx.blockTime && tx.blockTime * 1000 < q.createdAt - 120_000) throw new UserError('Transaction antérieure au devis.');
  if (q.method === 'sol') {
    const i = keys.indexOf(q.to);
    const got = i < 0 ? 0n : BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i]);
    if (got < BigInt(q.lamports)) throw new UserError('Montant reçu insuffisant.');
    return { got: got.toString() };
  }
  const bal = (list) => (list || []).filter(b => b.mint === q.mint && b.owner === q.to).reduce((s, b) => s + BigInt(b.uiTokenAmount.amount), 0n);
  const got = bal(tx.meta.postTokenBalances) - bal(tx.meta.preTokenBalances);
  if (got < BigInt(q.amount)) throw new UserError('Montant reçu insuffisant.');
  return { got: got.toString() };
}
async function verifyArcPayment(q, hash) {
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new UserError('Identifiant de transaction Arc invalide.');
  let rc = null;
  for (let i = 0; i < 12 && !rc; i++) { rc = await arcRpc('eth_getTransactionReceipt', [hash]).catch(() => null); if (!rc) await sleep(2000); }
  if (!rc) throw new UserError('Transaction pas encore confirmée : réessaie la vérification dans un instant.', 409);
  if (rc.status !== '0x1') throw new UserError('La transaction a échoué sur la blockchain.');
  const tx = await arcRpc('eth_getTransactionByHash', [hash]);
  if (Number(tx?.chainId) !== ARC.chainId) throw new UserError('Cette transaction n\'est pas sur le réseau Arc.');
  if (String(tx.from).toLowerCase() !== q.payer) throw new UserError('Cette transaction ne vient pas du portefeuille connecté.');
  const block = await arcRpc('eth_getBlockByNumber', [rc.blockNumber, false]);
  if (Number(block?.timestamp) * 1000 < q.createdAt - 120_000) throw new UserError('Transaction antérieure au devis.');
  const pad = '0x' + q.to.slice(2).padStart(64, '0');
  let got = 0n;
  // Journal système natif (18 décimales) : couvre les envois natifs ET les transferts ERC-20 ; on ne compte que lui pour éviter le double comptage
  for (const l of rc.logs || []) if (String(l.address).toLowerCase() === ARC.system && l.topics?.[0] === TRANSFER && String(l.topics[2]).toLowerCase() === pad) got += BigInt(l.data);
  if (got === 0n) for (const l of rc.logs || []) if (String(l.address).toLowerCase() === ARC.usdc && l.topics?.[0] === TRANSFER && String(l.topics[2]).toLowerCase() === pad) got += BigInt(l.data) * 10n ** 12n;
  if (got < BigInt(q.valueWei)) throw new UserError('Montant reçu insuffisant.');
  return { got: got.toString() };
}

/** Vérifie un paiement et renvoie le reçu ; une transaction ne peut servir qu'une fois. */
export async function confirmPayment(user, quoteId, txid) {
  const q = load('quotes', {})[quoteId];
  if (!q || q.uid !== user.id) throw new UserError('Devis introuvable : recommence le paiement.', 404);
  if (q.paid) throw new UserError('Ce devis est déjà payé.');
  if (q.exp < Date.now() - 10 * 60_000) throw new UserError('Devis expiré : recommence le paiement.', 410);
  // Une transaction ne sert qu'une fois, quel que soit le moyen de paiement ou le devis
  // (les hash Arc sont en hexadécimal : comparés en minuscules ; les signatures Solana gardent leur casse)
  const tx = q.chain ? String(txid).toLowerCase() : String(txid), key = `tx:${tx}`;
  const seen = all => all[key] || Object.keys(all).some(k => k.endsWith(':' + tx) || (q.chain && k.toLowerCase().endsWith(':' + tx)));
  if (seen(load('payments', {}))) throw new UserError('Cette transaction a déjà été utilisée.', 409);
  const r = q.chain ? await verifyArcPayment(q, txid) : await verifySolanaPayment(q, txid);
  await update('payments', {}, all => { if (seen(all)) throw new UserError('Cette transaction a déjà été utilisée.', 409); all[key] = { uid: user.id, quote: q.id, method: q.method, tier: q.tier || 'pro', usd: q.usd, at: Date.now(), got: r.got }; });
  await update('quotes', {}, all => { if (all[q.id].paid) throw new UserError('Ce devis est déjà payé.'); all[q.id].paid = tx; });
  return { method: q.method, tier: q.tier || 'pro', usd: q.usd, display: q.display, tx: txid, days: PLAN_DAYS };
}

/** Prépare la transaction Solana du devis (blockhash récent) : le portefeuille n'a plus qu'à signer et envoyer. */
export async function solanaTransaction(user, quoteId) {
  const q = load('quotes', {})[quoteId];
  if (!q || q.uid !== user.id || q.chain) throw new UserError('Devis introuvable.', 404);
  if (q.exp < Date.now()) throw new UserError('Devis expiré : recommence le paiement.', 410);
  const { value } = await solRpc('getLatestBlockhash', [{ commitment: 'confirmed' }]);
  const instructions = [];
  if (q.method === 'sol') instructions.push(solTransfer({ from: q.payer, to: q.to, lamports: BigInt(q.lamports), reference: q.reference }));
  else {
    const dest = ata(q.to, q.mint, q.program);
    const exists = (await solRpc('getAccountInfo', [dest, { encoding: 'base64' }]))?.value;
    if (!exists) instructions.push(createAtaIdempotent({ payer: q.payer, owner: q.to, mint: q.mint, tokenProgram: q.program }));
    instructions.push(tokenTransferChecked({ owner: q.payer, to: q.to, mint: q.mint, amount: BigInt(q.amount), decimals: q.decimals, tokenProgram: q.program, reference: q.reference }));
  }
  const tx = serializeUnsigned({ feePayer: q.payer, recentBlockhash: value.blockhash, instructions });
  return { transaction: tx.toString('base64'), lastValidBlockHeight: value.lastValidBlockHeight };
}

/** Relais RPC Solana limité (lecture seule) pour que la page prépare la transaction. */
const ALLOWED = new Set(['getLatestBlockhash', 'getAccountInfo', 'getMinimumBalanceForRentExemption', 'getSignatureStatuses', 'getFeeForMessage']);
export async function relay(body) {
  if (!body || !ALLOWED.has(body.method)) throw new UserError('Méthode non autorisée.', 403);
  return { jsonrpc: '2.0', id: body.id ?? 1, result: await solRpc(body.method, Array.isArray(body.params) ? body.params.slice(0, 3) : []) };
}
export const publicQuote = q => { const { uid, ...rest } = q; return rest; };
