// Petit cache mémoire (LRU + durée de vie) : évite de relancer la même analyse
// et protège GitHub et le RPC Solana contre les rafales.
export function makeCache({ max = 200, ttl = 5 * 60_000 } = {}) {
  const m = new Map();
  return {
    get(k) {
      const e = m.get(k);
      if (!e) return undefined;
      if (Date.now() > e.exp) { m.delete(k); return undefined; }
      m.delete(k); m.set(k, e); // remonte en tête
      return e.v;
    },
    set(k, v) {
      m.delete(k); m.set(k, { v, exp: Date.now() + ttl });
      while (m.size > max) m.delete(m.keys().next().value);
    },
    get size() { return m.size; },
  };
}
