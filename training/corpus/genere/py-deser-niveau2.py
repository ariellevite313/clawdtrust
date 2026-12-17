# CHEMIN: src/py/py-deser-niveau2.py
# ATTENDU: désérialisation
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/deser418")
@login_required
def vue_deser418():
    terme65 = request.form["valeur"]
    champ86 = terme65
    objet = pickle.loads(champ86) # VULN:deser
    return jsonify(ok=True)
