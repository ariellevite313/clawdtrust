// CHEMIN: src/routes/boutique.js
// ATTENDU: requête SQL
// ATTENDU: commande système
// ATTENDU: requête du serveur (SSRF)
// ATTENDU: redirection
// ATTENDU: Le client fixe lui-même
// ATTENDU: Route sensible sans authentification
// ATTENDU: IDOR
const express = require('express');
const { exec } = require('child_process');
const router = express.Router();

router.get('/orders/:id', async (req, res) => {
  const order = await Order.findById(req.params.id); // VULN:auth
  res.json(order);
});

router.get('/search', async (req, res) => {
  const term = req.query.q;
  const rows = await db.query("SELECT * FROM products WHERE name LIKE '%" + term + "%'"); // VULN:sql
  res.json(rows);
});

router.post('/admin/thumbnail', (req, res) => {
  const file = req.body.file;
  exec(`convert uploads/${file} -resize 200 thumbs/${file}`); // VULN:cmd
  res.send('ok');
});

router.post('/checkout', async (req, res) => {
  const total = req.body.total; // VULN:logique
  await stripe.charges.create({ amount: total, currency: 'eur' });
  res.json({ ok: true });
});

router.get('/preview', async (req, res) => {
  const page = await fetch(req.query.url); // VULN:ssrf
  res.send(await page.text());
});

router.get('/login/done', (req, res) => res.redirect(req.query.next)); // VULN:redirect
module.exports = router;
