# CHEMIN: app/accueil.py
# ATTENDU: modèle de page (SSTI)
@app.route("/bienvenue")
def bienvenue():
    nom = request.args.get("nom", "")
    return render_template_string("<h1>Bienvenue " + nom + "</h1>")  # VULN:cmd
