# Contrôle des vidéos animées

`e2e.py` ouvre l'appli dans un vrai navigateur (Playwright), remplit l'outil « Vidéo animée »,
crée le MP4 et le télécharge. Usage, serveur lancé sur le port 3999 :

    python3 tools/bench/video/e2e.py manifeste 16:9      # style, format
    python3 tools/bench/video/e2e.py manifeste 16:9 26   # 26 lignes de texte : vérifie la limite de 1 min et 30 Mo

Mettre quelques photos, un extrait vidéo `clip.mp4`, `logo.png` et une musique `beat120.m4a` dans `tools/bench/video/medias/`.
Vérifier ensuite le fichier avec `ffprobe` et `ffmpeg -v error -i fichier.mp4 -f null -`.
