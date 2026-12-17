// Analyse en direct d'une adresse Solana : portefeuille, jeton (mint) ou programme.
import { F, finalize } from './report.js';
import { UserError } from './errors.js';
import { fetchRetry } from './net.js';
import { isPda, KNOWN, PQ_SOL_WALLET, PQ_SOL_PDA, otherChain, isSolana } from './chains.js';

const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com';
const UPGRADEABLE = 'BPFLoaderUpgradeab1e11111111111111111111111';
const INCINERATOR = '1nc1nerator11111111111111111111111111111111';
// SOLANA_RPC peut contenir plusieurs adresses séparées par des virgules : on bascule si l'une tombe.
const endpoints = () => [...new Set([...(process.env.SOLANA_RPC || '').split(',').map(s => s.trim()).filter(Boolean), PUBLIC_RPC])];

export async function rpc(method, params) {
  let lastErr;
  for (const url of endpoints()) {
    try {
      const res = await fetchRetry(url, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }, { tries: 2, timeout: 12_000 });
      const j = await res.json().catch(() => null);
      if (!j) throw new Error(`réponse illisible (HTTP ${res.status})`);
      if (j.error) {
        // Erreur liée à la demande elle-même : inutile d'essayer un autre RPC.
        if (j.error.code === -32602) throw new UserError('Adresse refusée par le réseau Solana.');
        throw new Error(j.error.message || 'erreur RPC');
      }
      return j.result;
    } catch (e) {
      if (e instanceof UserError) throw e;
      lastErr = e;
    }
  }
  console.error('RPC Solana indisponible :', lastErr?.message);
  throw new UserError('Le réseau Solana ne répond pas pour le moment. Réessaie dans une minute.', 503);
}

const short = a => a ? `${a.slice(0, 4)}…${a.slice(-4)}` : 'aucune';
const fmt = n => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** Qui détient une autorité : portefeuille simple (exposé) ou programme/multisig (PDA). */
function authorityNote(addr) {
  return isPda(addr)
    ? 'Elle est détenue par une adresse de programme (multisig, DAO ou contrat), ce qui est mieux qu\'un portefeuille simple.'
    : 'Elle est détenue par un portefeuille simple : une seule clé Ed25519, donc un seul point de défaillance, et exposée au quantique à long terme.';
}

export async function analyzeAddress(input) {
  const a = String(input || '').trim();
  const other = otherChain(a);
  if (other) return finalize({ kind: 'address', target: `${other.chain} · ${a}`, f: other.f, sub: 'Analyse du format d\'adresse (Bitcoin et Ethereum en direct : version suivante).' });
  if (!a || a.length > 100) throw new UserError('Adresse vide ou trop longue.');
  if (!isSolana(a)) throw new UserError('Adresse non reconnue. Formats acceptés : Solana, Bitcoin (1…, 3…, bc1q…, bc1p…) et Ethereum (0x…).');

  const facts = [['Réseau', 'Solana']], f = [];
  if (KNOWN[a]) f.push(F('info', `Adresse connue : ${KNOWN[a]}`, 'C\'est une adresse officielle du réseau Solana, pas un portefeuille personnel.', 'Rien à faire de ce côté.'));

  const acc = await rpc('getAccountInfo', [a, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  if (acc?.value && !acc.value.data?.parsed && Array.isArray(acc.value.data) && acc.value.data[0]?.length > 2_000_000) throw new UserError('Compte trop volumineux à analyser.');
  const v = acc?.value;

  if (!v) {
    facts.push(['Compte', 'inexistant ou vide']);
    f.push(isPda(a) ? PQ_SOL_PDA : PQ_SOL_WALLET);
    return finalize({ kind: 'address', target: a, facts, f, sub: 'Aucun compte actif à cette adresse.' });
  }

  const parsed = v.data?.parsed;
  if (parsed?.type === 'mint') return analyzeMint(a, v, parsed, facts, f);
  if (v.executable) return analyzeProgram(a, v, facts, f);

  // Portefeuille ou compte de données
  facts.push(['Solde', `${fmt(v.lamports / 1e9)} SOL`], ['Propriétaire', KNOWN[v.owner] || short(v.owner)]);
  if (parsed?.type === 'account' && parsed.info?.mint) {
    facts.push(['Type', 'Compte de jeton'], ['Jeton', short(parsed.info.mint)], ['Montant', fmt(parsed.info.tokenAmount?.uiAmount ?? 0)]);
    if (parsed.info.state === 'frozen') f.push(F('high', 'Ce compte de jeton est gelé', 'Le détenteur ne peut plus envoyer ni vendre ses jetons.', 'Seule l\'autorité de gel du jeton peut le débloquer : la contacter, et se méfier de ce jeton.'));
    if (parsed.info.delegate) f.push(F('med', 'Un tiers peut dépenser ces jetons', `Une délégation est active vers ${short(parsed.info.delegate)}.`, 'Révoquer la délégation si elle n\'est plus utile (bouton « Revoke » des portefeuilles ou revoke.cash).'));
  }
  const sigs = await rpc('getSignaturesForAddress', [a, { limit: 1000 }]).catch(() => null);
  if (sigs) {
    facts.push(['Transactions', sigs.length >= 1000 ? '1000 ou plus' : String(sigs.length)]);
    const failed = sigs.filter(s => s.err).length;
    if (sigs.length >= 50 && failed / sigs.length > 0.5) f.push(F('info', 'Beaucoup de transactions échouées', `${failed} sur ${sigs.length} récentes ont échoué : typique d'un bot.`, 'Rien d\'alarmant en soi, à mettre en contexte.'));
    if (sigs[0]?.blockTime) facts.push(['Dernière activité', new Date(sigs[0].blockTime * 1000).toLocaleDateString('fr-FR')]);
  }
  f.push(isPda(a) ? PQ_SOL_PDA : PQ_SOL_WALLET);
  return finalize({ kind: 'address', target: a, facts, f });
}

async function analyzeMint(a, v, parsed, facts, f) {
  const info = parsed.info, dec = info.decimals ?? 0;
  const supply = Number(BigInt(info.supply || '0')) / 10 ** dec;
  const program = v.data?.program === 'spl-token-2022' ? 'Token-2022' : 'SPL Token';
  facts.push(['Type', `Jeton (${program})`], ['Offre totale', fmt(supply)], ['Décimales', String(dec)],
    ['Autorité de mint', info.mintAuthority ? short(info.mintAuthority) : 'révoquée'],
    ['Autorité de gel', info.freezeAuthority ? short(info.freezeAuthority) : 'révoquée']);

  if (info.mintAuthority) f.push(F('high', 'Le créateur peut créer de nouveaux jetons', `L'autorité de mint est active. Elle peut imprimer des jetons à volonté et faire chuter le prix. ${authorityNote(info.mintAuthority)}`, 'Révoquer l\'autorité de mint (spl-token authorize <MINT> mint --disable) si l\'offre est censée être fixe.'));
  else f.push(F('ok', 'Offre fixe : autorité de mint révoquée', 'Personne ne peut créer de nouveaux jetons.', 'Rien à faire.'));

  if (info.freezeAuthority) f.push(F('high', 'Le créateur peut geler les portefeuilles', `L'autorité de gel est active : elle peut bloquer n'importe quel détenteur, qui ne pourra plus vendre (piège « honeypot »). ${authorityNote(info.freezeAuthority)}`, 'Révoquer l\'autorité de gel (spl-token authorize <MINT> freeze --disable), sauf obligation réglementaire expliquée publiquement.'));
  else f.push(F('ok', 'Autorité de gel révoquée', 'Personne ne peut bloquer les portefeuilles des détenteurs.', 'Rien à faire.'));

  // Extensions Token-2022 : c'est là que se cachent les pièges
  for (const ext of info.extensions || []) {
    const s = ext.state || {};
    switch (ext.extension) {
      case 'permanentDelegate':
        if (s.delegate) f.push(F('crit', 'Délégué permanent : quelqu\'un peut prendre les jetons de tout le monde', `L'adresse ${short(s.delegate)} peut transférer ou brûler les jetons de n'importe quel détenteur, sans leur accord.`, 'Retirer cette extension n\'est pas possible après création : à éviter absolument pour un jeton grand public, ou expliquer publiquement pourquoi elle existe.'));
        break;
      case 'transferHook':
        if (s.programId) f.push(F('high', 'Programme appelé à chaque transfert', `Le programme ${short(s.programId)} s'exécute à chaque transfert. Il peut bloquer les ventes ou prélever en cachette.`, 'Publier et faire auditer le code de ce programme, ou retirer le hook (authority).'));
        break;
      case 'transferFeeConfig': {
        const bps = Number(s.newerTransferFee?.transferFeeBasisPoints ?? s.olderTransferFee?.transferFeeBasisPoints ?? 0);
        facts.push(['Taxe de transfert', `${bps / 100} %`]);
        if (bps > 0) f.push(F(bps > 500 ? 'high' : 'med', `Taxe de ${bps / 100} % sur chaque transfert`, `Chaque achat, vente ou envoi est taxé.${s.transferFeeConfigAuthority ? ' L\'autorité peut encore changer ce taux.' : ''}`, 'Afficher clairement la taxe, et révoquer l\'autorité de configuration pour qu\'elle ne puisse pas augmenter.'));
        break;
      }
      case 'defaultAccountState':
        if (s.accountState === 'frozen') f.push(F('high', 'Nouveaux comptes gelés par défaut', 'Tout nouveau détenteur est bloqué tant que le créateur ne le débloque pas.', 'Justifier publiquement (liste blanche réglementaire) ou désactiver.'));
        break;
      case 'nonTransferable':
        f.push(F('crit', 'Jeton non transférable', 'Ce jeton ne peut ni être envoyé ni être vendu. Normal pour un badge, anormal pour un jeton échangé.', 'Ne pas lister ce jeton sur un marché.'));
        break;
      case 'mintCloseAuthority':
        if (s.closeAuthority) f.push(F('med', 'Le mint peut être fermé', 'Une autorité peut fermer le compte du jeton (si l\'offre tombe à zéro).', 'Révoquer l\'autorité de fermeture.'));
        break;
      case 'pausableConfig':
        if (s.authority) f.push(F('high', 'Le jeton peut être mis en pause', 'Une autorité peut suspendre tous les transferts.', 'Révoquer l\'autorité de pause ou l\'expliquer publiquement.'));
        break;
      case 'metadataPointer': case 'tokenMetadata':
        if (s.updateAuthority) f.push(F('low', 'Métadonnées modifiables', 'Nom, symbole et image du jeton peuvent encore être changés.', 'Rendre les métadonnées immuables une fois le projet lancé.'));
        if (s.name) facts.push(['Nom', `${s.name}${s.symbol ? ` (${s.symbol})` : ''}`]);
        break;
    }
  }

  // Concentration des détenteurs : on regarde QUI possède chaque gros compte
  // (portefeuille, programme/pool, adresse de destruction) pour éviter les fausses alertes.
  const largest = await rpc('getTokenLargestAccounts', [a, { commitment: 'confirmed' }]).catch(() => null);
  if (largest?.value?.length && supply > 0) {
    const top = largest.value.slice(0, 10);
    const owners = await rpc('getMultipleAccounts', [top.map(x => x.address), { encoding: 'jsonParsed' }]).catch(() => null);
    const rows = top.map((x, i) => {
      const owner = owners?.value?.[i]?.data?.parsed?.info?.owner || null;
      const kind = !owner ? 'inconnu' : owner === INCINERATOR ? 'détruit' : isPda(owner) ? 'programme' : 'portefeuille';
      return { address: x.address, owner, kind, pct: Number(x.uiAmount || 0) / supply * 100 };
    });
    const wallets = rows.filter(r => r.kind === 'portefeuille' || r.kind === 'inconnu');
    const top1 = wallets[0]?.pct || 0, top10 = wallets.reduce((s, r) => s + r.pct, 0);
    const progPct = rows.filter(r => r.kind === 'programme').reduce((s, r) => s + r.pct, 0);
    facts.push(['Plus gros portefeuille', `${fmt(top1)} %`], ['10 plus gros portefeuilles', `${fmt(top10)} %`]);
    if (progPct > 0) facts.push(['Détenu par des programmes (pools, verrous)', `${fmt(progPct)} %`]);
    const creator = rows.find(r => r.owner && (r.owner === info.mintAuthority || r.owner === info.freezeAuthority));
    if (creator) f.push(F('high', `L'autorité du jeton détient elle-même ${fmt(creator.pct)} %`, 'Le portefeuille qui contrôle le jeton en possède aussi une grosse part : il peut imprimer et vendre.', 'Verrouiller ces jetons publiquement (vesting) et révoquer les autorités.', [creator.address]));
    if (top1 > 20) f.push(F('high', `Un seul portefeuille détient ${fmt(top1)} % de l'offre`, 'S\'il vend, le prix peut s\'effondrer. Les pools et comptes de programme sont déjà exclus de ce calcul.', 'Vérifier ce portefeuille sur un explorateur (Solscan). S\'il appartient à l\'équipe : verrouiller ces jetons publiquement (vesting).', [wallets[0].owner || wallets[0].address]));
    else if (top10 > 50) f.push(F('med', `Les 10 plus gros portefeuilles détiennent ${fmt(top10)} %`, 'L\'offre est concentrée entre peu de mains (pools et programmes exclus).', 'Publier la répartition (équipe, liquidité, communauté) et verrouiller les parts de l\'équipe.'));
    else f.push(F('ok', 'Répartition des détenteurs raisonnable', `Les 10 plus gros portefeuilles détiennent ${fmt(top10)} % de l'offre (pools et programmes exclus).`, 'Rien à faire.'));
  }

  f.push(F('pq', 'Autorités et détenteurs exposés au quantique', 'Les autorités (mint, gel, mise à jour) et les portefeuilles des détenteurs sont des clés Ed25519. À long terme, un ordinateur quantique pourrait les usurper.', 'Révoquer les autorités inutiles : une autorité révoquée ne peut plus être volée.'));
  f.push(F('info', 'Liquidité : à vérifier', 'Le verrouillage ou la destruction des jetons LP n\'est pas encore vérifié automatiquement.', 'Vérifier sur la page du pool (Raydium, Meteora) que les LP sont brûlés ou verrouillés.'));
  return finalize({ kind: 'token', target: a, facts, f, sub: `Analyse en direct du jeton (${program}).` });
}

async function analyzeProgram(a, v, facts, f) {
  facts.push(['Type', 'Programme (smart contract)'], ['Chargeur', KNOWN[v.owner] || short(v.owner)]);
  if (v.owner === UPGRADEABLE) {
    const pd = v.data?.parsed?.info?.programData;
    const pdAcc = pd ? await rpc('getAccountInfo', [pd, { encoding: 'jsonParsed' }]).catch(() => null) : null;
    const auth = pdAcc?.value?.data?.parsed?.info?.authority;
    facts.push(['Autorité de mise à jour', auth ? short(auth) : 'aucune (immuable)']);
    if (auth) f.push(F(isPda(auth) ? 'med' : 'high', 'Le programme peut être modifié', `Le code de ce programme peut être remplacé à tout moment. ${authorityNote(auth)}`, 'Confier l\'autorité à un multisig (Squads) avec délai, ou la révoquer une fois le programme audité.'));
    else f.push(F('ok', 'Programme immuable', 'Personne ne peut plus modifier ce code.', 'Rien à faire.'));
  } else {
    f.push(F('info', 'Programme non modifiable (ancien chargeur)', 'Ce programme a été déployé avec un chargeur qui ne permet pas de mise à jour.', 'Rien à faire.'));
  }
  f.push(F('info', 'Code source : à vérifier', 'Un programme vérifié publie son code et prouve qu\'il correspond à ce qui est déployé.', 'Publier le code et faire une « verified build » (solana-verify).'));
  return finalize({ kind: 'program', target: a, facts, f, sub: 'Analyse en direct du programme.' });
}
