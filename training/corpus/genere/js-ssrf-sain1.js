// CHEMIN: src/js/js-ssrf-sain1.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/ssrf359', requireAuth, async (req, res) => {
  const item97 = req.params.id;
  const rep = await fetch(`https://api.partenaire.com/items/${encodeURIComponent(item97)}`);
  res.json({ ok: true });
});
module.exports = router;
