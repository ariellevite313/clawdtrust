// Portefeuilles et compte, partagé par l'accueil et l'application.
// Solana : Wallet Standard (Phantom, Solflare) avec repli sur leurs anciens fournisseurs.
// EVM : MetaMask via EIP-6963 (repli window.ethereum), réseau Arc pour l'USDC.
// Rien n'est chargé depuis un autre site : la transaction Solana est préparée par le serveur ClawdTrust.

/* ---------- Utilitaires ---------- */
export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const short = a => a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '';
export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(path, { method, credentials: 'same-origin', headers: { 'x-ct-lang': getLang(), ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-ct': '1' } : {}) }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({ err: getLang() === 'fr' ? 'Réponse illisible du serveur.' : 'Unreadable server response.' }));
  if (!r.ok || j.err) throw Object.assign(new Error(j.err || (getLang() === 'fr' ? `Erreur ${r.status}` : `Error ${r.status}`)), { status: r.status, data: j });
  return j;
}
export function toast(msg, ms = 3200) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t);
  setTimeout(() => t.remove(), ms);
}
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58(bytes) {
  let n = 0n; for (const b of bytes) n = n * 256n + BigInt(b);
  let s = ''; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = '1' + s; else break; }
  return s;
}
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = s => '0x' + [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join('');
export const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/* ---------- Thème (système / clair / sombre) ---------- */
export function applyTheme(t = localStorage.getItem('ct-theme') || 'system') {
  if (t === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('ct-theme', t); } catch { /* navigation privée */ }
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#000000' : '#ffffff');
  return t;
}
export function getLang() { try { const s = localStorage.getItem('ct-lang'); if (s) return s; } catch { /* */ } return /^fr/i.test(navigator.language) ? 'fr' : 'en'; }
export function setLang(l) { try { localStorage.setItem('ct-lang', l); } catch { /* */ } document.documentElement.lang = l; }

/* ---------- Découverte des portefeuilles ---------- */
const standard = new Set();
const registerApi = Object.freeze({ register: (...ws) => { ws.forEach(w => standard.add(w)); return () => ws.forEach(w => standard.delete(w)); } });
window.addEventListener('wallet-standard:register-wallet', e => { try { e.detail(registerApi); } catch { /* portefeuille défaillant */ } });
try { window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: registerApi })); } catch { /* */ }
const eip6963 = [];
window.addEventListener('eip6963:announceProvider', e => { if (e.detail?.info && !eip6963.some(p => p.info.uuid === e.detail.info.uuid)) eip6963.push(e.detail); });
window.dispatchEvent(new Event('eip6963:requestProvider'));

export const WALLETS = {
  phantom: { name: 'Phantom', chain: 'solana', logo: 'lg lg-glyph lg-phantom', install: 'https://phantom.com/download', deeplink: u => `https://phantom.app/ul/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent(location.origin)}` },
  solflare: { name: 'Solflare', chain: 'solana', logo: 'lg lg-glyph lg-solflare', install: 'https://solflare.com/download', deeplink: u => `https://solflare.com/ul/v1/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent(location.origin)}` },
  metamask: { name: 'MetaMask', chain: 'evm', logo: 'lg lg-metamask', install: 'https://metamask.io/download/', deeplink: u => `https://metamask.app.link/dapp/${u.replace(/^https?:\/\//, '')}` },
};
const stdWallet = name => [...standard].find(w => w.name?.toLowerCase().startsWith(name) && w.features?.['standard:connect']);
const legacySol = name => name === 'phantom' ? (window.phantom?.solana?.isPhantom ? window.phantom.solana : window.solana?.isPhantom ? window.solana : null)
  : (window.solflare?.isSolflare ? window.solflare : window.solana?.isSolflare ? window.solana : null);
const evmProvider = () => eip6963.find(p => p.info.rdns === 'io.metamask')?.provider || (window.ethereum?.providers || []).find(p => p.isMetaMask) || (window.ethereum?.isMetaMask ? window.ethereum : null);
export const detected = name => WALLETS[name].chain === 'evm' ? !!evmProvider() : !!(stdWallet(name) || legacySol(name));

/** Ouvre le portefeuille. Renvoie { name, chain, address, signMessage(text) → signature, sendSolana(bytes), sendArc(tx) } */
export async function connect(name) {
  const w = WALLETS[name];
  if (!detected(name)) {
    await new Promise(r => setTimeout(r, 400)); // certaines extensions s'annoncent un peu après le chargement
    if (!detected(name)) {
      if (isMobile()) { location.href = w.deeplink(location.href); throw Object.assign(new Error('redirect'), { silent: true }); }
      window.open(w.install, '_blank', 'noopener');
      throw new Error(getLang() === 'fr' ? `${w.name} n'est pas installé dans ce navigateur.` : `${w.name} is not installed in this browser.`);
    }
  }
  if (w.chain === 'evm') {
    const p = evmProvider();
    const [address] = await p.request({ method: 'eth_requestAccounts' });
    return { name, chain: 'evm', address,
      signMessage: text => p.request({ method: 'personal_sign', params: [hex(text), address] }),
      sendArc: async ({ chain, to, valueWei }) => {
        try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chain.hex }] }); }
        catch (e) { if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
          await p.request({ method: 'wallet_addEthereumChain', params: [{ chainId: chain.hex, chainName: chain.name, nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 }, rpcUrls: [chain.rpc], blockExplorerUrls: [chain.explorer] }] }); }
        return p.request({ method: 'eth_sendTransaction', params: [{ from: address, to, value: '0x' + BigInt(valueWei).toString(16) }] });
      } };
  }
  const sw = stdWallet(name);
  if (sw) {
    const { accounts } = await sw.features['standard:connect'].connect();
    const account = accounts.find(a => a.chains?.some(c => c.startsWith('solana:'))) || accounts[0];
    return { name, chain: 'solana', address: account.address,
      signMessage: async text => { const [r] = await sw.features['solana:signMessage'].signMessage({ account, message: new TextEncoder().encode(text) }); return b58(r.signature); },
      sendSolana: async bytes => { const [r] = await sw.features['solana:signAndSendTransaction'].signAndSendTransaction({ account, transaction: bytes, chain: 'solana:mainnet' }); return b58(r.signature); } };
  }
  const p = legacySol(name);
  const res = await p.connect();
  const address = (res?.publicKey || p.publicKey).toString();
  return { name, chain: 'solana', address,
    signMessage: async text => { const r = await p.signMessage(new TextEncoder().encode(text), 'utf8'); return b58(r.signature || r); },
    // Anciens fournisseurs : on transmet le message de la transaction (sans la zone des signatures)
    sendSolana: async bytes => { const r = await p.request({ method: 'signAndSendTransaction', params: { message: b58(bytes.slice(1 + 64 * bytes[0])) } }); return r.signature; } };
}

/* ---------- Connexion au compte ClawdTrust ---------- */
export async function login(name) {
  const w = await connect(name);
  const { message, nonce } = await api('/api/auth/nonce', { method: 'POST', body: { chain: w.chain, address: w.address } });
  const signature = await w.signMessage(message);
  const r = await api('/api/auth/verify', { method: 'POST', body: { chain: w.chain, address: w.address, nonce, signature, wallet: name } });
  return { ...r, wallet: w };
}
export const logout = () => api('/api/auth/logout', { method: 'POST' });

/* ---------- Paiement de l'abonnement ---------- */
export async function pay(method, wallet, onStep = () => {}, tier = 'pro') {
  onStep('quote');
  const { quote } = await api('/api/billing/quote', { method: 'POST', body: { method, payer: wallet.address, tier } });
  let tx;
  if (quote.chain) { onStep('sign'); tx = await wallet.sendArc({ chain: quote.chain, to: quote.to, valueWei: quote.valueWei }); }
  else {
    const { transaction } = await api('/api/billing/tx', { method: 'POST', body: { quoteId: quote.id } });
    onStep('sign'); tx = await wallet.sendSolana(fromB64(transaction));
  }
  onStep('confirm');
  for (let i = 0; ; i++) {
    try { return await api('/api/billing/confirm', { method: 'POST', body: { quoteId: quote.id, tx } }); }
    catch (e) { if (e.status !== 409 || i >= 6 || /déjà|already/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 4000)); }
  }
}
