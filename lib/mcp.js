// Serveur MCP de ClawdTrust : Claude, ChatGPT, Cursor, Windsurf, VS Code… appellent ClawdTrust eux-mêmes.
// Transport « Streamable HTTP » (JSON-RPC 2.0 en POST sur /mcp), réponses JSON simples.
// Authentification : clé personnelle « ct_… » dans l'en-tête Authorization: Bearer, ou dans l'adresse /mcp/k/<clé>
// (pour les applications qui ne permettent pas d'ajouter un en-tête).
// Rien ne part vers une IA extérieure : c'est l'IA de l'utilisateur qui vient chercher ClawdTrust.
import { userByKey, usage, consume, scanCost, recordScan, history, githubTokenOf, planOf } from './accounts.js';
import { withContext } from './context.js';
import { think } from './brain.js';
import { analyzeCode, analyzeRepo } from './github.js';
import { analyzeSite } from './web.js';
import { analyzeApi } from './api.js';
import { analyzeAddress } from './solana.js';
import { recordFeedback, ruleKey } from './learn.js';
import { localize } from './i18n.js';
import { friendly } from './errors.js';
import { clientIp, strike } from './guard.js';
import { imageToText } from './ocr.js';
import { parseColors, PALETTES } from '../public/motion/palette.js';
import { IDEAS } from '../public/motion/ideas.js';
import { checkUpload } from './malware.js';

export const MCP_VERSION = '1.2.0';
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const LANG = { type: 'string', enum: ['fr', 'en'], description: 'Report language (fr or en). Default: en.' };

const TOOLS = [
  { name: 'scan_code', title: 'Scan code', kind: 'code',
    description: 'Scan source code for security flaws (SQL/command injection, XSS, leaked secrets, broken access control, payment logic, smart contracts, AI agent files). Returns a score, each flaw with where, why and how to fix it, and ready-made fixes. Call it again after fixing to confirm the flaws are gone.',
    inputSchema: { type: 'object', properties: { code: { type: 'string', description: 'The code to scan (up to 3 MB).' }, filename: { type: 'string', description: 'File name with extension, e.g. api/orders.js. Helps pick the right checks.' }, lang: LANG }, required: ['code'] } },
  { name: 'scan_repo', title: 'Scan a GitHub repository', kind: 'repo',
    description: 'Scan a whole GitHub repository by URL. Private repositories work if the user connected GitHub in ClawdTrust.',
    inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'https://github.com/owner/repo' }, lang: LANG }, required: ['url'] } },
  { name: 'scan_site', title: 'Check a website', kind: 'site',
    description: 'Check a live website from the outside: HTTPS, security headers, cookies, exposed files, keys visible in the page, open databases called from the browser.',
    inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'https://example.com' }, lang: LANG }, required: ['url'] } },
  { name: 'scan_api', title: 'Check an API', kind: 'api',
    description: 'Check an HTTP API: authentication, CORS, error leaks, OpenAPI spec issues.',
    inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'Base URL or OpenAPI URL of the API.' }, spec: { type: 'string', description: 'Optional OpenAPI/Swagger document (JSON or YAML).' }, lang: LANG }, required: ['url'] } },
  { name: 'scan_address', title: 'Check a Solana address', kind: 'address',
    description: 'Check a Solana token, program or wallet address for rug-pull and drainer signs.',
    inputSchema: { type: 'object', properties: { address: { type: 'string' }, lang: LANG }, required: ['address'] } },
  { name: 'list_reports', title: 'Recent reports', kind: null,
    description: "List the user's most recent ClawdTrust reports (no code is ever stored, only the summary).",
    inputSchema: { type: 'object', properties: { limit: { type: 'number', description: '1 to 30, default 10' }, lang: LANG } } },
  { name: 'get_report', title: 'Open a report', kind: null,
    description: 'Get the summary of a past report by its id (from scan results or list_reports).',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, lang: LANG }, required: ['id'] } },
  { name: 'report_feedback', title: 'Tell ClawdTrust if an alert was right', kind: null,
    description: 'After checking a flaw, tell ClawdTrust whether it was real ("ok") or a false alarm ("fp"). This only helps ClawdTrust learn if the user allowed it in Settings; no code is sent.',
    inputSchema: { type: 'object', properties: { rule: { type: 'string', description: 'The flaw title exactly as reported.' }, verdict: { type: 'string', enum: ['ok', 'fp'] } }, required: ['rule', 'verdict'] } },
  { name: 'read_image_text', title: 'Read the text in an image', kind: null,
    description: 'Read the text in a screenshot or photo (OCR, done on the ClawdTrust server). Send the image as base64 (PNG, JPEG or WebP, up to 15 MB).',
    inputSchema: { type: 'object', properties: { image_base64: { type: 'string', description: 'The image, base64 encoded (a data: URL also works).' } }, required: ['image_base64'] } },
  { name: 'color_palette', title: 'Turn words into colours', kind: null,
    description: 'Turn a colour description into exact colours, like a designer: solid or gradient background, named palettes (pastel, neon, black and gold luxury, ocean, sunset, forest, nordic, holidays…), lighter or darker shades, and a text colour that stays readable (WCAG contrast). Leave description empty to list the palettes.',
    inputSchema: { type: 'object', properties: { description: { type: 'string', description: 'e.g. "navy to purple gradient background", "solid red background", "pastel palette", "black background, gold text".' }, lang: LANG } } },
  { name: 'make_video_link', title: 'Prepare a motion video', kind: null,
    description: 'Prepare a motion video in the ClawdTrust studio and return a link for the user. They open it, add their photos or clips, and the video is made on their own device, silent by default (they add their own sound, or put one later in CapCut or Canva). Use the answers you got from the user.',
    inputSchema: { type: 'object', properties: {
      goal: { type: 'string', enum: ['sell', 'launch', 'story', 'other'], description: 'sell products, announce a launch, tell a story, or other.' },
      format: { type: 'string', enum: ['16:9', '9:16', '1:1'], description: '16:9 desktop and YouTube, 9:16 TikTok and Reels, 1:1 Instagram.' },
      lines: { type: 'array', items: { type: 'string' }, description: 'One line per photo or scene (for sell: the product names).' },
      brand: { type: 'string' }, contact: { type: 'string', description: 'For sellers: WhatsApp, Instagram…' }, end: { type: 'string', description: 'Closing line.' }, number: { type: 'string', description: 'Optional key number that climbs during the music break, e.g. "$100,000 prize pool" (used by the evenement idea).' },
      background: { type: 'string', description: 'Background in words, e.g. "solid red background" or "pastel palette".' },
      idea: { type: 'string', enum: IDEAS.map(x => x.id), description: 'Optional popular video idea: ' + IDEAS.map(x => `${x.id} (${x.en[0]})`).join(', ') + '. Sets the style, format and length.' }, lang: LANG }, required: ['goal'] } },
].map(t => ({ ...t, annotations: { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: ['repo', 'site', 'api', 'address'].includes(t.kind) } }));

const SEV = { crit: ['CRITIQUE', 'CRITICAL'], high: ['HAUTE', 'HIGH'], med: ['MOYENNE', 'MEDIUM'], low: ['FAIBLE', 'LOW'], pq: ['QUANTIQUE', 'QUANTUM'] };
const L = (lang, fr, en) => (lang === 'fr' ? fr : en);
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
class ToolError extends Error {}

const RUN = {
  code: a => { const code = str(a.code, 3_000_001); if (!code.trim()) throw new ToolError('code is empty'); return { target: str(a.filename, 200) || 'code', run: () => analyzeCode(code, str(a.filename, 200) || 'code') }; },
  repo: a => { const url = str(a.url, 500).trim(); if (!/^https?:\/\/(www\.)?github\.com\/[\w.-]+\/[\w.-]+/i.test(url)) throw new ToolError('url must be a GitHub repository URL'); return { target: url, run: () => analyzeRepo(url) }; },
  site: a => { const url = str(a.url, 2048).trim(); if (!url) throw new ToolError('url is required'); return { target: url, run: () => analyzeSite(url, { owner: false }) }; },
  api: a => { const url = str(a.url, 2048).trim(); if (!url) throw new ToolError('url is required'); return { target: url, run: () => analyzeApi(url, { spec: str(a.spec, 5_000_000) || null, owner: false }) }; },
  address: a => { const ad = str(a.address, 120).trim(); if (!ad) throw new ToolError('address is required'); return { target: ad, run: () => analyzeAddress(ad) }; },
};

/** Lance une analyse au nom de l'utilisateur : limite de son offre, historique, et apprentissage seulement s'il l'a accepté. */
export async function runScan(user, kind, args) {
  const job = RUN[kind](args), ip = 'mcp:' + user.id, cost = scanCost({ kind, mode: 'auto' });
  if (kind === 'code') await checkUpload(Buffer.from(String(args.code || '')), { ip });
  const before = usage(user, ip);
  if (before.used + cost > before.limit) await consume(user, ip, cost); // lève l'erreur de limite
  const learn = user.prefs?.learn === true;
  const report = await withContext({ mode: 'auto', ghToken: githubTokenOf(user), learn }, async () => think(await job.run()));
  const use = await consume(user, ip, cost);
  const prev = history(user).find(h => h.kind === kind && h.target === job.target);
  const id = await recordScan(user, { kind, target: job.target, report }).catch(() => null);
  // Une faille vue la dernière fois et disparue maintenant : elle était réelle et la correction a marché.
  let confirmed = 0;
  if (learn && prev) {
    const now = new Set((report.f || []).map(f => f.title));
    for (const t of prev.top || []) if (!now.has(t.title)) { await recordFeedback({ rule: ruleKey({ title: t.title }), verdict: 'ok', voter: 'mcp:' + user.id }); confirmed++; }
  }
  return { report, usage: use, id, prev, confirmed, target: job.target };
}

function reportText(r, { id, usage: u, prev, confirmed, target }, lang) {
  const fr = { ...localize(r, lang), ...(target ? { target } : {}) }, list = (fr.f || []).filter(f => !['ok', 'info'].includes(f.sev) && f.cat !== 'qualite');
  const out = [`ClawdTrust · ${L(lang, 'Score', 'Score')} ${fr.score}/100 · ${fr.head}`];
  if (fr.target) out.push(`${L(lang, 'Cible', 'Target')}: ${fr.target}`);
  if (prev) out.push(L(lang, `Avant : ${prev.score}/100. Maintenant : ${fr.score}/100.`, `Before: ${prev.score}/100. Now: ${fr.score}/100.`) + (confirmed ? ' ' + L(lang, `${confirmed} faille(s) corrigée(s) confirmée(s).`, `${confirmed} fix(es) confirmed.`) : ''));
  if (!list.length) out.push(L(lang, 'Aucune faille trouvée par les vérifications de ClawdTrust.', 'No flaws found by ClawdTrust checks.'));
  list.slice(0, 25).forEach((f, i) => {
    out.push('', `${i + 1}. [${(SEV[f.sev] || ['INFO', 'INFO'])[lang === 'fr' ? 0 : 1]}] ${f.title}${f.where?.length ? ` (${f.where.slice(0, 3).join(', ')})` : ''}`);
    if (f.why) out.push(`   ${L(lang, 'Pourquoi', 'Why')}: ${f.why}`);
    if (f.fix) out.push(`   ${L(lang, 'Correction', 'Fix')}: ${f.fix}`);
    if (f.autofix?.after) { const secret = f.autofix.kind === 'secret-env'; if (f.autofix.before && !secret) out.push(`   ${L(lang, 'Remplacer', 'Replace')}: ${f.autofix.before.trim().slice(0, 300)}`); out.push(`   ${L(lang, secret ? 'Écrire' : 'Par', secret ? 'Write' : 'With')}: ${f.autofix.after.trim().slice(0, 300)}${f.autofix.line ? ` (${L(lang, 'ligne', 'line')} ${f.autofix.line})` : ''}`); if (f.autofix.note) out.push(`   ${f.autofix.note}`); }
    if (f.kb?.cwe) out.push(`   ${f.kb.cwe}${f.kb.owasp ? ' · ' + f.kb.owasp : ''}`);
  });
  if (list.length > 25) out.push('', L(lang, `… et ${list.length - 25} autre(s). Rapport complet dans ClawdTrust.`, `… and ${list.length - 25} more. Full report in ClawdTrust.`));
  out.push('', `${L(lang, 'Rapport', 'Report')}: ${id || '-'} · ${L(lang, 'Usage de la semaine', 'Weekly usage')}: ${u.percent} %`);
  out.push(L(lang, 'Après correction, relance la même analyse pour vérifier.', 'After fixing, run the same scan again to verify.'));
  const structured = { id, score: fr.score, head: fr.head, target: fr.target || null, previousScore: prev?.score ?? null, findings: list.slice(0, 50).map(f => ({ severity: f.sev, title: f.title, where: f.where || [], why: f.why || '', fix: f.fix || '', cwe: f.kb?.cwe || null, autofix: f.autofix ? { file: f.autofix.file, line: f.autofix.line, ...(f.autofix.kind === 'secret-env' ? {} : { before: f.autofix.before }), after: f.autofix.after, note: f.autofix.note || null } : null })), usagePercent: u.percent };
  return { text: out.join('\n'), structured };
}

async function callTool(user, name, args = {}) {
  const tool = TOOLS.find(t => t.name === name);
  if (!tool) throw Object.assign(new Error('Unknown tool: ' + name), { rpc: -32602 });
  const lang = args.lang === 'fr' ? 'fr' : 'en';
  try {
    if (tool.kind) {
      const res = await runScan(user, tool.kind, args);
      const { text, structured } = reportText(res.report, res, lang);
      return { content: [{ type: 'text', text }], structuredContent: structured };
    }
    if (name === 'list_reports') {
      const n = Math.max(1, Math.min(30, Number(args.limit) || 10)), items = history(user).slice(0, n);
      const text = items.length ? items.map(h => `${h.id} · ${new Date(h.at).toISOString().slice(0, 16).replace('T', ' ')} · ${h.kind} · ${h.target} · ${h.score}/100 · ${localize(h.head, lang)}`).join('\n') : L(lang, 'Aucun rapport pour l\'instant.', 'No reports yet.');
      return { content: [{ type: 'text', text }], structuredContent: { reports: items.map(h => ({ id: h.id, at: h.at, kind: h.kind, target: h.target, score: h.score, head: localize(h.head, lang) })) } };
    }
    if (name === 'get_report') {
      const h = history(user).find(x => x.id === str(args.id, 40));
      if (!h) throw new ToolError(L(lang, 'Rapport introuvable.', 'Report not found.'));
      const loc = localize(h, lang);
      const text = [`${loc.target} · ${loc.score}/100 · ${loc.head}`, ...(loc.top || []).map((f, i) => `${i + 1}. [${(SEV[f.sev] || ['INFO', 'INFO'])[lang === 'fr' ? 0 : 1]}] ${f.title}${f.where?.length ? ` (${f.where.join(', ')})` : ''}`)].join('\n');
      return { content: [{ type: 'text', text }], structuredContent: loc };
    }
    if (name === 'read_image_text') {
      const b64 = String(args.image_base64 || '').replace(/^data:[^,]*,/, '');
      if (!b64 || b64.length > 21_000_000) throw new ToolError(L(lang, 'Image manquante ou trop grosse (15 Mo maximum).', 'Image missing or too big (15 MB maximum).'));
      const ip = 'mcp:' + user.id, cost = scanCost({ kind: 'ocr' });
      const u0 = usage(user, ip); if (u0.used + cost > u0.limit) await consume(user, ip, cost);
      const img = Buffer.from(b64, 'base64'); await checkUpload(img, { ip }); const r = await imageToText(img);
      await consume(user, ip, cost);
      return { content: [{ type: 'text', text: r.text ? r.text : L(lang, 'Aucun texte lisible dans cette image.', 'No readable text in this image.') }], structuredContent: { text: r.text || '', words: r.words || 0, lines: r.lines || 0 } };
    }
    if (name === 'color_palette') {
      const d = str(args.description, 500).trim();
      if (!d) return { content: [{ type: 'text', text: Object.entries(PALETTES).map(([k, p]) => `${k}: ${p.bg.join(' → ')} · accent ${p.accent}`).join('\n') }], structuredContent: { palettes: Object.fromEntries(Object.entries(PALETTES).map(([k, p]) => [k, { background: p.bg, accent: p.accent }])) } };
      const c = parseColors(d, lang);
      if (!c) return { content: [{ type: 'text', text: L(lang, 'Je n\'ai reconnu aucune couleur. Essaie « fond rouge uni » ou « palette pastel ».', 'No colour recognised. Try "solid red background" or "pastel palette".') }], isError: true };
      const text = c.bg ? L(lang, `Fond ${c.bg.type === 'solid' ? 'uni' : 'dégradé'} : ${c.bg.colors.join(' → ')}. Texte : ${c.ink}. Accent : ${c.accent}.`, `${c.bg.type === 'solid' ? 'Solid' : 'Gradient'} background: ${c.bg.colors.join(' → ')}. Text: ${c.ink}. Accent: ${c.accent}.`) : L(lang, `Couleur de texte ou d'accent : ${c.accent}.`, `Text or accent colour: ${c.accent}.`);
      return { content: [{ type: 'text', text }], structuredContent: { background: c.bg || null, text: c.ink || c.text || null, accent: c.accent, palette: c.palette || [c.accent] } };
    }
    if (name === 'make_video_link') {
      const goal = ['sell', 'launch', 'story', 'other'].includes(args.goal) ? args.goal : 'other';
      const idea = IDEAS.find(x => x.id === args.idea);
      const P = { mode: goal === 'sell' && !idea ? 'sell' : goal === 'story' && !idea ? 'story' : 'create', style: idea ? idea.style : goal === 'launch' ? 'annonce' : goal === 'other' ? 'pitch' : null, format: ['16:9', '9:16', '1:1'].includes(args.format) ? args.format : idea?.format || '16:9',
        lines: (Array.isArray(args.lines) ? args.lines : []).slice(0, 30).map(x => str(x, 200)), brand: str(args.brand, 60), contact: str(args.contact, 80), end: str(args.end, 120), number: str(args.number, 80), look: str(args.background, 300), silent: true };
      const url = `${publicOrigin}/app.html?video=${Buffer.from(JSON.stringify(P)).toString('base64url')}`;
      return { content: [{ type: 'text', text: L(lang, `Voici le lien du studio, déjà rempli : ${url}\nOuvre-le, ajoute tes photos ou extraits, puis appuie sur « Créer ma vidéo ». La vidéo sort sans son : ajoute ta musique dans le studio, ou plus tard dans CapCut ou Canva.`, `Here is the studio link, already filled in: ${url}\nOpen it, add your photos or clips, then press "Create my video". The video comes out silent: add your music in the studio, or later in CapCut or Canva.`) }], structuredContent: { url, settings: P } };
    }
    if (name === 'report_feedback') {
      if (!['ok', 'fp'].includes(args.verdict)) throw new ToolError('verdict must be ok or fp');
      if (user.prefs?.learn !== true) return { content: [{ type: 'text', text: L(lang, 'Merci. L\'apprentissage est désactivé dans les paramètres de cet utilisateur : rien n\'a été enregistré.', 'Thanks. Learning is turned off in this user\'s settings, so nothing was recorded.') }] };
      await recordFeedback({ rule: ruleKey({ title: str(args.rule, 200) }), verdict: args.verdict, voter: 'mcp:' + user.id });
      return { content: [{ type: 'text', text: L(lang, 'Merci, ClawdTrust en tient compte.', 'Thanks, ClawdTrust will take it into account.') }] };
    }
  } catch (e) {
    const msg = e instanceof ToolError ? e.message : friendly(e)?.message;
    if (msg) return { content: [{ type: 'text', text: localize(msg, lang) }], isError: true };
    throw e;
  }
}

// Débit : 30 appels d'outils par minute et par clé
const hits = new Map();
const tooFast = id => { const now = Date.now(), l = (hits.get(id) || []).filter(t => now - t < 60_000); l.push(now); hits.set(id, l); if (hits.size > 20_000) hits.clear(); return l.length > 30; };

const INSTRUCTIONS = 'ClawdTrust is a security scanner and a small creative studio. Security: use scan_code on code you write or change, scan_repo for a GitHub repository, scan_site for a live website, scan_api for an API, scan_address for a Solana address. Show the user each flaw with its fix, apply fixes when asked, then run the same scan again to confirm. Never paste secrets back to the user. Creative: read_image_text reads text from an image, color_palette turns colour words into exact colours, make_video_link prepares a motion video. Before make_video_link, ask the user one question at a time: what the video is for, where it will be watched, what is in each photo, their brand name, a closing line, and the background they want (nothing is required). Videos are silent: suggest adding sound in CapCut or Canva.';

/** Traite un message JSON-RPC ; renvoie la réponse, ou null pour une notification. */
export async function handleRpc(msg, user) {
  const isNote = msg?.id === undefined || msg?.id === null;
  const reply = result => (isNote ? null : { jsonrpc: '2.0', id: msg.id, result });
  const fail = (code, message) => (isNote ? null : { jsonrpc: '2.0', id: msg?.id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(-32600, 'Invalid Request');
  const p = msg.params || {};
  switch (msg.method) {
    case 'initialize': return reply({ protocolVersion: PROTOCOLS.includes(p.protocolVersion) ? p.protocolVersion : PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'clawdtrust', title: 'ClawdTrust', version: MCP_VERSION }, instructions: INSTRUCTIONS });
    case 'notifications/initialized': case 'notifications/cancelled': return null;
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools: TOOLS.map(({ kind, title, ...t }) => ({ ...t, title })) });
    case 'tools/call': {
      if (tooFast(user.id)) return fail(-32000, 'Too many calls, wait a minute.');
      try { return reply(await callTool(user, p.name, p.arguments || {})); }
      catch (e) { if (e.rpc) return fail(e.rpc, e.message); console.error('[mcp]', e); return reply({ content: [{ type: 'text', text: 'Internal error, please try again.' }], isError: true }); }
    }
    case 'resources/list': return reply({ resources: [] });
    case 'prompts/list': return reply({ prompts: [] });
    default: return fail(-32601, 'Method not found: ' + msg.method);
  }
}

/** Route HTTP /mcp et /mcp/k/<clé>. */
let publicOrigin = process.env.PUBLIC_URL || '';
export async function mcpRoute(req, res, pathname) {
  if (!process.env.PUBLIC_URL) publicOrigin = `${req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted ? 'https' : 'http'}://${String(req.headers.host || 'localhost').replace(/[^\w.:-]/g, '')}`;
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'authorization, content-type, mcp-protocol-version, mcp-session-id');
  res.setHeader('access-control-allow-methods', 'POST, GET, DELETE, OPTIONS');
  res.setHeader('access-control-expose-headers', 'mcp-session-id');
  res.setHeader('cache-control', 'no-store');
  const json = (code, obj, extra = {}) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); for (const [k, v] of Object.entries(extra)) res.setHeader(k, v); res.end(JSON.stringify(obj)); };
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method === 'GET' || req.method === 'DELETE') { res.statusCode = 405; res.setHeader('allow', 'POST'); return res.end(); }
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  const fromPath = pathname.match(/^\/mcp\/k\/([\w-]+)$/)?.[1];
  const bearer = String(req.headers.authorization || '').match(/^Bearer\s+(\S+)$/i)?.[1];
  const found = userByKey(fromPath || bearer);
  if (!found) { await strike(clientIp(req), 'mcp_key'); }
  if (!found) return json(401, { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Missing or invalid ClawdTrust key. Create one in ClawdTrust: Settings > Connectors.' } }, { 'www-authenticate': 'Bearer realm="clawdtrust"' });
  if (!planOf(found.user).pro) return json(402, { jsonrpc: '2.0', id: null, error: { code: -32002, message: 'Connecting an AI to ClawdTrust needs a paid plan (from $6/month).' } });
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 6_000_000) return json(413, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request too large' } }); }
  let msg;
  try { msg = JSON.parse(raw); } catch { return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (Array.isArray(msg)) {
    const out = (await Promise.all(msg.map(m => handleRpc(m, found.user)))).filter(Boolean);
    if (!out.length) { res.statusCode = 202; return res.end(); }
    return json(200, out);
  }
  const out = await handleRpc(msg, found.user);
  if (!out) { res.statusCode = 202; return res.end(); }
  json(200, out);
}
