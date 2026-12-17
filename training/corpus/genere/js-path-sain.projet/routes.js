import { exporterDonnees84 } from './service';
router.get('/rapport', requireAuth, async (req, res) => {
  const choix = req.params.ref;
  res.json(await exporterDonnees84(choix));
});
