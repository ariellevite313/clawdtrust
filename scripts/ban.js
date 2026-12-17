#!/usr/bin/env node
// Bannir un portefeuille ou une adresse IP, et tous les comptes qui viennent du même réseau.
//   node scripts/ban.js wallet <adresse> [raison]
//   node scripts/ban.js ip <adresse IP> [raison]
//   node scripts/ban.js unban-wallet <adresse> | unban-ip <adresse IP>
//   node scripts/ban.js list
// Effet : sessions fermées, clés MCP supprimées, connexion refusée, compte gelé (l'historique reste pour l'enquête).
// Les mêmes actions existent dans Paramètres > Administration pour le portefeuille administrateur.
import './../lib/env.js';
import { load } from '../lib/store.js';
import { banWalletAll, banIpAll, unban } from '../lib/admin.js';

const [what, value, ...rest] = process.argv.slice(2), why = rest.join(' ') || 'banni par l\'administrateur';
if (what === 'wallet' && value) { const r = await banWalletAll(value, why); console.log(`Portefeuille banni. Comptes gelés : ${r.frozen}, plus ${r.network} compte(s) du même réseau.`); }
else if (what === 'ip' && value) { const r = await banIpAll(value, why); console.log(`Adresse IP bannie. Comptes du même réseau gelés : ${r.frozen}.`); }
else if (what === 'unban-wallet' && value) { await unban('wallet', value); console.log('Portefeuille débanni.'); }
else if (what === 'unban-ip' && value) { await unban('ip', value); console.log('Adresse IP débannie.'); }
else if (what === 'list') { const b = load('bans', {}); console.log(JSON.stringify({ ips: Object.keys(b.ips || {}), wallets: Object.keys(b.wallets || {}), temporaires: Object.entries(b.temp || {}).filter(([, t]) => t > Date.now()).map(([ip]) => ip) }, null, 2)); }
else { console.log('Usage : node scripts/ban.js wallet <adresse> [raison] | ip <adresse IP> [raison] | unban-wallet <adresse> | unban-ip <IP> | list'); process.exit(1); }
