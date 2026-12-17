// CHEMIN: src/js/js-path-niveau0.js
// ATTENDU: chemin de fichier
const express = require('express');
const router = express.Router();

router.get('/path112', requireAuth, async (req, res) => {
  const contenu = fs.readFileSync('/srv/data/' + req.body.valeur); // VULN:path
  res.json({ ok: true });
});
module.exports = router;
