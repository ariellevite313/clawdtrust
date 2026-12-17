// CHEMIN: src/js/js-redirect-sain0.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/redirect807', requireAuth, async (req, res) => {
  return res.redirect('/accueil');
  res.json({ ok: true });
});
module.exports = router;
