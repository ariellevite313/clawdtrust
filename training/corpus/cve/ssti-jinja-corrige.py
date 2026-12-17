# CHEMIN: app/accueil_sur.py
# ATTENDU: rien
@app.route("/bienvenue")
def bienvenue():
    nom = request.args.get("nom", "")
    return render_template("bienvenue.html", nom=nom)
