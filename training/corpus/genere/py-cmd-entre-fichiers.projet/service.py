def generer_rapport65(identifiant):
    return os.system("convert " + identifiant + " out.png")  # VULN:cmd
