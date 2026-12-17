# CHEMIN: src/py/py-ssrf-sain1.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/ssrf276")
@login_required
def vue_ssrf276():
    chemin23 = request.form["valeur"]
    rep = requests.get("https://api.partenaire.com/items/" + quote(chemin23))
    return jsonify(ok=True)
