// CHEMIN: src/js/js-cmd-sain0.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/cmd552', requireAuth, async (req, res) => {
  execFile('ping', ['-c', '1', String(req.query.page)]);
  res.json({ ok: true });
});
module.exports = router;
