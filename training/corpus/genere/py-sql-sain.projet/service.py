def generer_rapport21(identifiant):
    return cur.execute("SELECT * FROM tickets WHERE ref = %s", (identifiant,))
