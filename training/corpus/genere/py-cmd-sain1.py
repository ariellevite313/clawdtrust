# CHEMIN: src/py/py-cmd-sain1.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/cmd122")
@login_required
def vue_cmd122():
    champ74 = request.form["valeur"]
    subprocess.run(["ping", "-c", "1", champ74])
    return jsonify(ok=True)
