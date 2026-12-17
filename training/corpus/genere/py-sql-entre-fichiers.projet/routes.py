from service import traiter_demande47

@app.route("/rapport")
@login_required
def rapport():
    choix = request.args.get("ref")
    return jsonify(traiter_demande47(choix))
