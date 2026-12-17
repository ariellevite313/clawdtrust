from service import generer_rapport97

@app.route("/rapport")
@login_required
def rapport():
    choix = request.form["ref"]
    return jsonify(generer_rapport97(choix))
