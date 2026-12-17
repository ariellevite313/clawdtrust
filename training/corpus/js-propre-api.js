// CHEMIN: src/routes/produits.js
// ATTENDU: rien
const express = require('express');
const helmet = require('helmet');
const router = express.Router();
router.use(requireAuth);

router.get('/orders/:id', async (req, res) => {
  const order = await Order.findOne({ where: { id: req.params.id, userId: req.user.id } });
  if (!order) return res.status(404).end();
  res.json(order);
});

router.get('/search', async (req, res) => {
  const term = String(req.query.q || '').slice(0, 100);
  const rows = await db.query('SELECT * FROM products WHERE name ILIKE $1', [`%${term}%`]);
  res.json(rows);
});

router.post('/checkout', async (req, res) => {
  const product = await Product.findByPk(Number(req.body.productId));
  const qty = Math.max(1, Math.min(10, parseInt(req.body.qty, 10) || 1));
  const amount = product.price * qty;
  await payments.charge(req.user.id, amount);
  res.json({ ok: true });
});
module.exports = router;
