// CHEMIN: src/routes/auth-sur.js
// ATTENDU: rien
router.post('/login', async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email) });
  if (!user || !(await bcrypt.compare(String(req.body.password), user.passwordHash))) return res.status(401).end();
  req.session.userId = user.id;
  res.json({ ok: true });
});
