// CHEMIN: src/routes/webhook-sur.js
// ATTENDU: rien
router.post('/webhook', (req, res) => {
  const attendu = Buffer.from(process.env.WEBHOOK_SECRET);
  const recu = Buffer.from(String(req.headers['x-signature'] || ''));
  if (recu.length !== attendu.length || !crypto.timingSafeEqual(recu, attendu)) return res.status(403).end();
  traiter(req.body);
  res.end();
});
