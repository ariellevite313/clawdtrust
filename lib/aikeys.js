// Clés des IA gratuites oubliées dans le code.
// Les développeurs prennent souvent une clé gratuite (Groq, OpenRouter, NVIDIA, Hugging Face…) et la collent
// dans leur code ou leur site. Quiconque la trouve l'utilise à leur place, vide leur quota ou les fait bannir.
//
// Deux façons de les repérer :
//  1. le format de la clé, quand le fournisseur lui donne un préfixe reconnaissable (gsk_, sk-or-v1-, nvapi-…) ;
//  2. le nom de la variable (GROQ_API_KEY = "…"), d'après la liste des fournisseurs d'IA gratuites.
//     Cette liste se met à jour toute seule sur le serveur (voir aikeys-sync.js) à partir de
//     « awesome-free-ai-apis » de @RitOnchain (données sous licence CC BY 4.0) :
//     https://github.com/RitOnchain/awesome-free-ai-apis
//
// ClawdTrust ne contacte aucune de ces IA : il lit seulement la liste de leurs noms et adresses.
// Ce fichier ne dépend de rien : il marche aussi dans le navigateur.

// Fournisseurs dont les clés ont un préfixe reconnaissable : [nom, motif]
export const AI_KEY_FORMATS = [
  ['Groq', /\bgsk_[A-Za-z0-9]{40,}\b/],
  ['OpenRouter', /\bsk-or-v1-[a-f0-9]{48,}\b/],
  ['NVIDIA NIM', /\bnvapi-[A-Za-z0-9_-]{40,}/],
  ['Hugging Face', /\bhf_[A-Za-z0-9]{30,}\b/],
  ['Replicate', /\br8_[A-Za-z0-9]{30,}\b/],
  ['Perplexity', /\bpplx-[A-Za-z0-9]{40,}\b/],
  ['xAI (Grok)', /\bxai-[A-Za-z0-9]{60,}\b/],
  ['Fireworks', /\bfw_[A-Za-z0-9]{20,}\b/],
  ['Cerebras', /\bcsk-[a-z0-9]{40,}\b/],
  ['Together AI', /\btgp_v1_[A-Za-z0-9_-]{30,}/],
  ['Jina AI', /\bjina_[A-Za-z0-9]{40,}\b/],
  ['Anthropic', /\bsk-ant-(?:api|admin)\d\d-[A-Za-z0-9_-]{40,}/],
];

// Fournisseurs connus même sans la liste en ligne : noms de variables les plus courants
const BUILTIN = ['groq', 'openrouter', 'nvidia', 'nvidia-nim', 'huggingface', 'hf', 'replicate', 'perplexity', 'pplx', 'xai', 'grok',
  'fireworks', 'cerebras', 'together', 'jina', 'voyage', 'cohere', 'mistral', 'deepseek', 'gemini', 'google-ai-studio', 'anthropic',
  'openai', 'sambanova', 'hyperbolic', 'novita', 'deepinfra', 'siliconflow', 'cloudflare-workers-ai', 'github-models', 'chutes',
  'zhipu', 'moonshot', 'kimi', 'dashscope', 'qwen', 'ai21', 'nlpcloud', 'elevenlabs', 'deepgram', 'assemblyai', 'stability', 'fal'];

const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const state = { names: new Map(), source: 'builtin', updated: null, count: 0 };

function addProvider(id, name) {
  const keys = new Set([norm(id), norm(name), norm(id).split('_')[0], norm(name).split('_')[0]]);
  for (const k of keys) if (k.length >= 2 && k.length <= 40 && !COMMON.has(k)) state.names.set(k, name || id);
}
// mots trop courants pour désigner une IA à eux seuls
const COMMON = new Set(['AI', 'API', 'THE', 'APP', 'OPEN', 'FREE', 'CLOUD', 'DEV', 'LLM', 'MODELS', 'MODEL', 'GATEWAY', 'HUB', 'LAB', 'LABS', 'PORTAL', 'NET', 'IO', 'ONE', 'PLUS', 'CHAT', 'GPT', 'TOKEN', 'SECRET', 'KEY', 'ACCESS', 'PRIVATE', 'PUBLIC', 'AUTH', 'USER', 'ADMIN', 'DB', 'DATABASE', 'AWS', 'STRIPE', 'GITHUB', 'GOOGLE', 'AMD', 'IBM', 'OVH']);
for (const id of BUILTIN) addProvider(id, id);

// Lit la liste « awesome-free-ai-apis » (data/providers.json). Accepte seulement des textes courts :
// rien de cette liste n'est exécuté, et ses noms ne servent qu'à comparer des noms de variables.
export function setProviders(list, { source = 'list', updated = new Date().toISOString() } = {}) {
  if (!Array.isArray(list)) throw new Error('liste de fournisseurs invalide');
  const fresh = list.filter(p => p && typeof p === 'object' && typeof (p.id ?? p.name) === 'string').slice(0, 500);
  if (fresh.length < 5) throw new Error('liste de fournisseurs trop courte');
  for (const id of BUILTIN) addProvider(id, id);
  for (const p of fresh) addProvider(String(p.id || '').slice(0, 60), String(p.name || p.id || '').slice(0, 60));
  Object.assign(state, { source, updated, count: fresh.length });
  return state.count;
}

// « GROQ_API_KEY » → « groq » ; null si ce n'est pas le nom d'une IA connue
export function aiProviderOf(varName) {
  const v = norm(varName).replace(/_(API_?KEY|KEY|TOKEN|API_TOKEN|SECRET|SECRET_KEY|ACCESS_TOKEN)$/, '')
    .replace(/^(NEXT_PUBLIC|NUXT_PUBLIC|EXPO_PUBLIC|REACT_APP|VUE_APP|VITE|PUBLIC)_/, ''); // clés mises côté navigateur : les pires
  if (!v) return null;
  if (state.names.has(v)) return state.names.get(v);
  const first = v.split('_')[0];
  return state.names.has(first) ? state.names.get(first) : null;
}

export const aiKeyStatus = () => ({ providers: state.count || BUILTIN.length, source: state.source, updated: state.updated });

// Règles au format de rules.js : [gravité, motif, titre, pourquoi, correction, vérification]
export function aiKeyRules(realSecret) {
  const why = n => `Une clé ${n} visible permet à n'importe qui d'utiliser l'IA au nom du projet : le quota gratuit est vidé, le compte peut être banni, et un compte payant est facturé.`;
  const fix = n => `Révoquer la clé dans le tableau de bord ${n}, en créer une nouvelle, et la garder côté serveur (variable d'environnement). Ne jamais la mettre dans le code d'un site ou d'une application : tout le monde peut la lire.`;
  return [
    ...AI_KEY_FORMATS.map(([n, re]) => ['high', re, `Clé ${n} exposée`, why(n), fix(n), m => realSecret(m[0])]),
    // le nom de la variable dit de quelle IA il s'agit (liste mise à jour automatiquement)
    ['high', /\b([A-Za-z][A-Za-z0-9_]{1,40}?)_(?:API_?KEY|KEY|TOKEN|API_TOKEN|SECRET_KEY|ACCESS_TOKEN)\b["']?\s*[:=]\s*["'`]?([A-Za-z0-9_\-.]{20,})/i,
      'Clé d\'une IA écrite en clair', why('d\'IA'), fix('du fournisseur d\'IA'), m => !!aiProviderOf(m[1]) && realSecret(m[2])],
  ];
}
