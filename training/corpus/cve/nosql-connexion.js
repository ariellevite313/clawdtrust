// CHEMIN: src/routes/auth.js
// ATTENDU: requête NoSQL
router.post('/login', async (req, res) => {
  const user = await User.findOne({ email: req.body.email, password: req.body.password }); // VULN:sql
  if (!user) return res.status(401).end();
  req.session.userId = user.id;
  res.json({ ok: true });
});
