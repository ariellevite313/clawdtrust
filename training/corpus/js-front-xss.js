// CHEMIN: public/js/commentaires.js
// ATTENDU: page HTML (XSS)
// ATTENDU: Clé d'API
const params = new URLSearchParams(location.search);
const pseudo = params.get('pseudo');
document.querySelector('#bienvenue').innerHTML = 'Bonjour ' + pseudo; // VULN:xss
const STRIPE_SECRET = "sk_live_51HqLyjWDarjtT1zdp7dcXwq9"; // VULN:secret
fetch('/api/comments').then(r => r.json()).then(list => {
  list.forEach(c => { const p = document.createElement('p'); p.textContent = c.text; document.body.append(p); });
});
