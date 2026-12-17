// CHEMIN: src/js/js-redirect-sain1.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/redirect352', requireAuth, async (req, res) => {
  const chemin87 = req.query.page;
  return res.redirect('/accueil');
  res.json({ ok: true });
});
module.exports = router;
