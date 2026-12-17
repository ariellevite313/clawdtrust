def generer_rapport80(code):
    return open("/srv/exports/" + code).read()  # VULN:path
