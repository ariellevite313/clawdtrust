import { genererRapport70 } from './service';
router.get('/rapport', requireAuth, async (req, res) => {
  const choix = req.body.ref;
  res.json(await genererRapport70(choix));
});
