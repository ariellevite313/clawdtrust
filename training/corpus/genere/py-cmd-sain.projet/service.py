def generer_rapport97(nomFichier):
    return subprocess.run(["convert", nomFichier, "out.png"])
