// Fil séparé du détourage précis : la page reste fluide pendant le calcul.
import { smartMask } from './smartcut.js';
self.onmessage = e => {
  const { width, height, data, hint, seeds } = e.data;
  let r = null;
  try { r = smartMask({ width, height, data }, hint, { seeds }); } catch { r = null; }
  self.postMessage(r, r ? [r.alpha.buffer, r.fg.buffer] : []);
};
