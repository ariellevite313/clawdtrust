from service import generer_rapport80

@app.route("/rapport")
@login_required
def rapport():
    choix = request.form["ref"]
    return jsonify(generer_rapport80(choix))
