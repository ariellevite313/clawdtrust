def generer_rapport78(reference):
    return open(os.path.join("/srv/exports", os.path.basename(reference))).read()
