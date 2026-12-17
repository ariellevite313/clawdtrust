// Les résultats s'écrivent lettre par lettre, comme une réponse de Claude.
// La structure (cartes, listes, boutons) apparaît au fur et à mesure que le texte l'atteint.
// Toucher le texte affiche tout d'un coup. Respecte le réglage « réduire les animations ».
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let current = null;
export const finishTyping = () => current?.finish();

export function typeOut(root, { seconds = 3.2, minCps = 90, maxCps = 1400 } = {}) {
  current?.finish();
  if (!root || reduce()) return;
  // textes à écrire, dans l'ordre de lecture
  const texts = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() && !n.parentElement?.closest('svg,script,style,textarea') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  let total = 0;
  while (tw.nextNode()) { texts.push([tw.currentNode, tw.currentNode.nodeValue]); total += tw.currentNode.nodeValue.length; }
  if (total < 30) return;
  // chaque élément apparaît quand l'écriture atteint le premier texte qu'il contient (ou qui le suit)
  const els = [...root.querySelectorAll('*')].filter(e => !e.closest('svg') || e.tagName === 'svg');
  const order = []; let j = 0;
  for (const e of els) {
    while (j < texts.length && (e.compareDocumentPosition(texts[j][0]) & Node.DOCUMENT_POSITION_PRECEDING)) j++;
    if (j > 0) { e.classList.add('tw-h'); order.push([j, e]); }
  }
  for (const [n] of texts) n.nodeValue = '';
  const cps = Math.min(maxCps, Math.max(minCps, total / seconds));
  let ti = 0, ci = 0, oi = 0, last = performance.now(), budget = 0, done = false;
  const atBottom = () => innerHeight + scrollY >= document.documentElement.scrollHeight - 160;
  const showUpTo = i => { while (oi < order.length && order[oi][0] <= i) order[oi++][1].classList.remove('tw-h'); };
  const finish = () => {
    if (done) return; done = true;
    for (const [n, v] of texts) n.nodeValue = v;
    for (const [, e] of order) e.classList.remove('tw-h');
    root.classList.remove('tw-on'); root.removeEventListener('pointerdown', finish);
    if (current?.root === root) current = null;
  };
  root.classList.add('tw-on');
  root.addEventListener('pointerdown', finish);
  showUpTo(0);
  const step = now => {
    if (done) return;
    const follow = atBottom();
    budget += (now - last) / 1000 * cps; last = now;
    while (budget >= 1 && ti < texts.length) {
      showUpTo(ti);
      const [n, v] = texts[ti], take = Math.min(v.length - ci, Math.floor(budget));
      // on avance par mots entiers quand c'est possible : plus naturel à lire
      let end = ci + take; const sp = v.indexOf(' ', end); if (sp > 0 && sp - end < 6) end = sp + 1; end = Math.min(end, v.length);
      budget -= end - ci; ci = end; n.nodeValue = v.slice(0, ci);
      if (ci >= v.length) { ti++; ci = 0; }
    }
    if (follow) scrollTo({ top: document.documentElement.scrollHeight });
    if (ti >= texts.length) return finish();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  current = { root, finish };
}
