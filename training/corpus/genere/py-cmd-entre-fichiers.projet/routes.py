from service import generer_rapport65

@app.route("/rapport")
@login_required
def rapport():
    choix = request.args.get("ref")
    return jsonify(generer_rapport65(choix))
