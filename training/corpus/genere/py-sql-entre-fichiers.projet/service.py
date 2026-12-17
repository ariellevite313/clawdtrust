def traiter_demande47(reference):
    return cur.execute(f"SELECT * FROM joueurs WHERE ref = '{reference}'")  # VULN:sql
