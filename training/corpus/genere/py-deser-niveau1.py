# CHEMIN: src/py/py-deser-niveau1.py
# ATTENDU: désérialisation
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/deser970")
@login_required
def vue_deser970():
    requete79 = request.args.get("page")
    objet = pickle.loads(requete79) # VULN:deser
    return jsonify(ok=True)
