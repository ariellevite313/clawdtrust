// CHEMIN: src/js/js-ssrf-sain0.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/ssrf291', requireAuth, async (req, res) => {
  const rep = await fetch(`https://api.partenaire.com/items/${encodeURIComponent(req.query.page)}`);
  res.json({ ok: true });
});
module.exports = router;
