// CHEMIN: src/js/js-path-niveau2.js
// ATTENDU: chemin de fichier
const express = require('express');
const router = express.Router();

router.get('/path705', requireAuth, async (req, res) => {
  const saisie24 = req.query.q;
  const terme88 = saisie24;
  const contenu = fs.readFileSync('/srv/data/' + terme88); // VULN:path
  res.json({ ok: true });
});
module.exports = router;
