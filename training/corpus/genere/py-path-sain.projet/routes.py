from service import generer_rapport78

@app.route("/rapport")
@login_required
def rapport():
    choix = request.form["ref"]
    return jsonify(generer_rapport78(choix))
