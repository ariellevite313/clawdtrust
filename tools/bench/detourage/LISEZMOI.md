# Banc d'essai du retrait de fond

Ouvrir depuis la racine du projet servie en HTTP (par exemple `npx serve .` ou `python3 -m http.server`) :

- `tools/bench/detourage/formes.html` : 5 images fabriquées (logo, disque, produit, sujet sombre, photo bruitée), résultat parfait connu.
- `tools/bench/detourage/fonds-difficiles.html` : le paquet STARTER posé sur 4 fonds difficiles (dégradé vert, texture, bokeh, ombre).

Les résultats s'affichent dans `window.OUT` (console du navigateur) : recouvrement (IoU), erreur sur les bords, halo.
