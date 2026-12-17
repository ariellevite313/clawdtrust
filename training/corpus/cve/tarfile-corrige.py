# CHEMIN: app/imports_sur.py
# ATTENDU: rien
import tarfile
def importer(chemin):
    with tarfile.open(chemin) as tar:
        tar.extractall("/srv/imports", filter="data")
