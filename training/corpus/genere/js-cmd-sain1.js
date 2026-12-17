// CHEMIN: src/js/js-cmd-sain1.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/cmd778', requireAuth, async (req, res) => {
  const nomFichier69 = req.params.id;
  execFile('ping', ['-c', '1', String(nomFichier69)]);
  res.json({ ok: true });
});
module.exports = router;
