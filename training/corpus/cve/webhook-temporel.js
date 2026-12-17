// CHEMIN: src/routes/webhook.js
// ATTENDU: Comparaison de secret non constante
// ATTENDU: Identifiants codés en dur
router.post('/webhook', (req, res) => {
  if (process.env.WEBHOOK_SECRET !== req.headers['x-signature']) return res.status(403).end(); // VULN:auth
  traiter(req.body);
  res.end();
});
router.post('/admin/login', (req, res) => {
  if (req.body.user === 'admin' && req.body.password === 'Maintenance2024!') return res.json({ token: genererJeton('admin') }); // VULN:auth
  res.status(401).end();
});
