from service import generer_rapport21

@app.route("/rapport")
@login_required
def rapport():
    choix = request.args.get("ref")
    return jsonify(generer_rapport21(choix))
