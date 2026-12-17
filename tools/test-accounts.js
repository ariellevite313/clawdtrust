#!/usr/bin/env node
// Test de bout en bout des comptes : serveur réel + fausse blockchain (Solana et Arc) en local.
//   node tools/test-accounts.js
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { b58encode, b58decode, keccak256, pubToAddress, _test } from '../lib/walletsig.js';
import { ata } from '../lib/soltx.js';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-acc-'));
const rnd = () => b58encode(crypto.randomBytes(32));
const TREASURY_SOL = rnd(), TREASURY_ARC = '0x' + crypto.randomBytes(20).toString('hex'), CLT = rnd();
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };

/* ---------- Fausse blockchain ---------- */
const chain = { sol: new Map(), arc: new Map() };
const mock = http.createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c;
  const j = JSON.parse(raw || '{}'), p = j.params || [];
  let result = null;
  if (req.url === '/sol') {
    if (j.method === 'getLatestBlockhash') result = { value: { blockhash: rnd(), lastValidBlockHeight: 999 } };
    else if (j.method === 'getAccountInfo') result = p[0] === CLT ? { value: { owner: TOKEN, data: { parsed: { info: { decimals: 9 } } } } } : { value: null };
    else if (j.method === 'getTransaction') result = chain.sol.get(p[0]) || null;
  } else if (req.url === '/arc') {
    const t = chain.arc.get(p[0]);
    if (j.method === 'eth_getTransactionReceipt') result = t?.receipt || null;
    else if (j.method === 'eth_getTransactionByHash') result = t?.tx || null;
    else if (j.method === 'eth_getBlockByNumber') result = { timestamp: '0x' + Math.floor(Date.now() / 1000).toString(16) };
  }
  res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ jsonrpc: '2.0', id: j.id, result }));
}).listen(0);
await new Promise(r => mock.once('listening', r));
const mp = mock.address().port;

/* ---------- Serveur ClawdTrust ---------- */
const port = 8200 + Math.floor(Math.random() * 500);
const env = { ...process.env, PORT: String(port), DATA_DIR: data, FREE_WEEKLY: '3', PRO_WEEKLY: '50', TREASURY_SOLANA: TREASURY_SOL, TREASURY_ARC, CLT_MINT: CLT, SOL_PRICE_USD: '160', CLT_PRICE_USD: '0.02',
  SOLANA_RPC: `http://127.0.0.1:${mp}/sol`, ARC_RPC: `http://127.0.0.1:${mp}/arc`, CLAWDTRUST_LEARNING: 'off', CLAWDTRUST_MEMOIRE_DISQUE: 'off' };
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
for (let i = 0; i < 50 && !/ClawdTrust sur/.test(log); i++) await new Promise(r => setTimeout(r, 100));
const base = `http://127.0.0.1:${port}`;

const jar = () => { let cookie = ''; return async (p, { method = 'GET', body, headers = {}, csrf = true } = {}) => {
  const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(csrf && method !== 'GET' ? { 'x-ct': '1' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body && JSON.stringify(body), redirect: 'manual' });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j, cookie };
}; };

/* ---------- Signatures de test ---------- */
const solKey = () => { const k = crypto.generateKeyPairSync('ed25519'); return { address: b58encode(k.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)), sign: m => b58encode(crypto.sign(null, Buffer.from(m), k.privateKey)) }; };
function evmKey() {
  const d = BigInt('0x' + crypto.randomBytes(32).toString('hex')) % (_test.N - 1n) + 1n;
  const [x, y] = _test.mulG(d);
  const address = pubToAddress(Buffer.from(x.toString(16).padStart(64, '0') + y.toString(16).padStart(64, '0'), 'hex'));
  const sign = msg => {
    const m = Buffer.from(msg), z = BigInt('0x' + keccak256(Buffer.concat([Buffer.from(`\x19Ethereum Signed Message:\n${m.length}`), m])).toString('hex'));
    for (;;) {
      const k = BigInt('0x' + crypto.randomBytes(32).toString('hex')) % (_test.N - 1n) + 1n, [rx, ry] = _test.mulG(k), r = rx % _test.N;
      let s = _test.inv(k, _test.N) * (z + r * d) % _test.N; let v = Number(ry & 1n);
      if (s > _test.N / 2n) { s = _test.N - s; v ^= 1; }
      if (r && s) return '0x' + r.toString(16).padStart(64, '0') + s.toString(16).padStart(64, '0') + (27 + v).toString(16);
    }
  };
  return { address, sign };
}
async function login(c, chain, key, wallet) {
  const n = await c('/api/auth/nonce', { method: 'POST', body: { chain, address: key.address } });
  return c('/api/auth/verify', { method: 'POST', body: { chain, address: key.address, nonce: n.body.nonce, signature: key.sign(n.body.message), wallet } });
}

try {
  console.log('Connexion');
  const anon = jar();
  const me0 = await anon('/api/me');
  ok(me0.status === 200 && me0.body.user === null && me0.body.methods.length === 4, `visiteur : ${me0.body.methods?.map(m => m.id).join(', ')}`);
  ok(me0.body.methods.find(m => m.id === 'clt')?.usd === 25.6, 'CLT : 32 $ − 20 % = 25,60 $');
  const alice = jar(), ka = solKey();
  const la = await login(alice, 'solana', ka, 'phantom');
  ok(la.status === 200 && la.body.user?.address === ka.address && /HttpOnly/.test(la.cookie + '') !== null, 'Phantom (Solana) : signature vérifiée, session ouverte');
  const bad = jar(), kb2 = solKey();
  const n2 = await bad('/api/auth/nonce', { method: 'POST', body: { chain: 'solana', address: kb2.address } });
  ok((await bad('/api/auth/verify', { method: 'POST', body: { chain: 'solana', address: kb2.address, nonce: n2.body.nonce, signature: solKey().sign(n2.body.message) } })).status === 401, 'signature d\'une autre clé refusée');
  ok((await bad('/api/auth/verify', { method: 'POST', body: { chain: 'solana', address: kb2.address, nonce: n2.body.nonce, signature: kb2.sign(n2.body.message) } })).status === 401, 'nonce à usage unique (rejeu refusé)');
  const bob = jar(), kb = evmKey();
  const lb = await login(bob, 'evm', kb, 'metamask');
  ok(lb.status === 200 && lb.body.user?.chain === 'evm', 'MetaMask (EVM) : signature personal_sign vérifiée');
  ok((await alice('/api/teams', { method: 'POST', body: { name: 'x' }, csrf: false })).status === 403, 'CSRF : requête sans en-tête de sécurité refusée');

  console.log('Limite hebdomadaire (gratuit : 3 points)');
  const code = 'const k = "sk_live_51HabcdefghijklmnopqrstuvwxABCDEFGHIJKL";';
  let last;
  for (let i = 0; i < 4; i++) last = await alice('/api/scan-repo', { method: 'POST', body: { code: code + ' //' + i } });
  ok(last.status === 429 && last.body.usage?.used === 3, `4e analyse bloquée : « ${String(last.body.err).slice(0, 60)}… »`);
  const h = await alice('/api/history');
  ok(h.body.items?.length === 3 && h.body.items[0].counts && !JSON.stringify(h.body).includes('sk_live'), 'historique : 3 résumés, aucun code ni secret conservé');
  const priv = await bob('/api/scan-repo', { method: 'POST', body: { code: code + '//p', private: true } });
  ok(priv.status === 200 && !(await bob('/api/history')).body.items.length, 'mode privé : rien dans l\'historique');

  console.log('Paiement USDC sur Solana');
  ok((await alice('/api/teams', { method: 'POST', body: { name: 'Acme' } })).status === 402, 'créer une équipe sans abonnement : refusé');
  const q = (await alice('/api/billing/quote', { method: 'POST', body: { method: 'usdc-sol', payer: ka.address } })).body.quote;
  ok(q?.amount === '32000000' && q.reference, `devis : ${q?.display}`);
  const txr = await alice('/api/billing/tx', { method: 'POST', body: { quoteId: q.id } });
  const raw = Buffer.from(txr.body.transaction || '', 'base64');
  ok(raw.length > 300 && raw.includes(b58decode(q.reference)) && raw.includes(b58decode(ata(TREASURY_SOL, USDC, TOKEN))), 'transaction préparée : référence + compte USDC du trésor inclus');
  const sig = b58encode(crypto.randomBytes(64));
  const ownerBal = (owner, amt) => ({ accountIndex: 1, mint: USDC, owner, uiTokenAmount: { amount: String(amt), decimals: 6 } });
  chain.sol.set(sig, { blockTime: Math.floor(Date.now() / 1000), meta: { err: null, preTokenBalances: [ownerBal(TREASURY_SOL, 0)], postTokenBalances: [ownerBal(TREASURY_SOL, 32000000)], preBalances: [], postBalances: [] }, transaction: { message: { accountKeys: [ka.address, q.reference].map(k => ({ pubkey: k })) } } });
  const conf = await alice('/api/billing/confirm', { method: 'POST', body: { quoteId: q.id, tx: sig } });
  ok(conf.status === 200 && conf.body.user?.plan?.pro && conf.body.usage?.limit === 50, `paiement vérifié → Pro jusqu'au ${new Date(conf.body.user?.plan?.until || 0).toISOString().slice(0, 10)}, limite 50`);
  const q2 = (await alice('/api/billing/quote', { method: 'POST', body: { method: 'usdc-sol', payer: ka.address } })).body.quote;
  ok((await alice('/api/billing/confirm', { method: 'POST', body: { quoteId: q2.id, tx: sig } })).status === 409, 'même transaction réutilisée : refusée');
  const q3 = (await alice('/api/billing/quote', { method: 'POST', body: { method: 'sol', payer: ka.address } })).body.quote;
  const sig3 = b58encode(crypto.randomBytes(64));
  chain.sol.set(sig3, { blockTime: Math.floor(Date.now() / 1000), meta: { err: null, preBalances: [5e9, 0], postBalances: [4e9, 1e6], preTokenBalances: [], postTokenBalances: [] }, transaction: { message: { accountKeys: [ka.address, TREASURY_SOL, q3.reference].map(k => ({ pubkey: k })) } } });
  ok((await alice('/api/billing/confirm', { method: 'POST', body: { quoteId: q3.id, tx: sig3 } })).status === 400, `SOL : montant insuffisant détecté (devis ${q3.display})`);
  const qc = (await alice('/api/billing/quote', { method: 'POST', body: { method: 'clt', payer: ka.address } })).body.quote;
  ok(qc?.amount === String(1280n * 10n ** 9n) && qc.decimals === 9, `CLT : ${qc?.display} (25,60 $ à 0,02 $)`);

  console.log('Paiement USDC sur Arc (MetaMask)');
  const qa = (await bob('/api/billing/quote', { method: 'POST', body: { method: 'usdc-arc', payer: kb.address } })).body.quote;
  const hash = '0x' + crypto.randomBytes(32).toString('hex'), pad = a => '0x' + a.slice(2).padStart(64, '0');
  chain.arc.set(hash, { receipt: { status: '0x1', blockNumber: '0x10', logs: [{ address: '0xfffffffffffffffffffffffffffffffffffffffe', topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', pad(kb.address), pad(TREASURY_ARC)], data: '0x' + (32n * 10n ** 18n).toString(16) }] }, tx: { from: kb.address, chainId: '0x13b2' } });
  const ca = await bob('/api/billing/confirm', { method: 'POST', body: { quoteId: qa.id, tx: hash } });
  ok(ca.status === 200 && ca.body.user?.plan?.pro, 'Arc : 32 USDC reçus (journal système 18 décimales) → Pro');
  const qa2 = (await alice('/api/billing/quote', { method: 'POST', body: { method: 'usdc-arc', payer: kb.address } })).body.quote;
  ok(qa2 && (await alice('/api/billing/confirm', { method: 'POST', body: { quoteId: qa2.id, tx: hash } })).status === 409, 'transaction Arc déjà utilisée : refusée');

  console.log('Équipes, rôles, audit');
  const t = (await alice('/api/teams', { method: 'POST', body: { name: 'Acme Security' } })).body.team;
  ok(t?.role === 'owner', 'équipe créée (propriétaire)');
  const inv = await alice(`/api/teams/${t.id}/invite`, { method: 'POST', body: { role: 'viewer' } });
  const carol = jar(), kc = solKey(); await login(carol, 'solana', kc, 'solflare');
  const j = await carol('/api/teams/join', { method: 'POST', body: { code: inv.body.code } });
  ok(j.status === 200 && j.body.team.role === 'viewer', 'Solflare : invitation acceptée (lecteur)');
  ok((await carol('/api/teams/join', { method: 'POST', body: { code: inv.body.code } })).status !== 200, 'invitation à usage unique');
  const meC = await carol('/api/me');
  ok(meC.body.user.plan.pro && /équipe/.test(meC.body.user.plan.via), `membre : Pro via « ${meC.body.user.plan.via} »`);
  ok((await carol('/api/scan-repo', { method: 'POST', body: { code: 'eval(x)', team: t.id } })).status === 403, 'lecteur : ne peut pas analyser au nom de l\'équipe');
  ok((await carol(`/api/teams/${t.id}/audit`)).status === 403, 'lecteur : pas accès au journal d\'audit');
  ok((await carol(`/api/teams/${t.id}/invite`, { method: 'POST', body: { role: 'admin' } })).status === 403, 'lecteur : ne peut pas inviter');
  const carolId = meC.body.user.id;
  await alice(`/api/teams/${t.id}/role`, { method: 'POST', body: { uid: carolId, role: 'member' } });
  const ts = await carol('/api/scan-repo', { method: 'POST', body: { code: 'eval(req.query.x)', team: t.id } });
  ok(ts.status === 200 && (await alice(`/api/history?team=${t.id}`)).body.items.length === 1, 'membre : analyse partagée dans l\'historique de l\'équipe');
  const au = await alice(`/api/teams/${t.id}/audit`);
  ok(au.body.intact && au.body.entries.map(e => e.action).join(',') === 'scan,role_change,member_join,invite_create,team_create', `journal : ${au.body.entries.map(e => e.action).reverse().join(' → ')} (chaîne intacte)`);
  const csv = await alice(`/api/teams/${t.id}/audit?format=csv`);
  ok(typeof csv.body === 'string' && csv.body.split('\n').length === 6, 'export CSV du journal');
  const f = path.join(data, 'audit', `team_${t.id}.jsonl`);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"viewer"', '"admin"'));
  ok((await alice(`/api/teams/${t.id}/audit`)).body.intact === false, 'journal modifié à la main : falsification détectée');
  await alice('/api/auth/logout-all', { method: 'POST' });
  ok((await alice('/api/me')).body.user === null, '« se déconnecter partout » : session invalidée');
} catch (e) { fail++; console.error(e); }
finally {
  srv.kill(); mock.close(); fs.rmSync(data, { recursive: true, force: true });
  if (/Erreur|Error/.test(log)) console.log(log.split('\n').filter(l => /Erreur|Error/.test(l)).slice(0, 5).join('\n'));
  console.log(`\n${pass} vérifications réussies, ${fail} en échec.`);
  process.exitCode = fail ? 1 : 0;
}
