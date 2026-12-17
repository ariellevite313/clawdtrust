# CHEMIN: src/py/py-code-niveau1.py
# ATTENDU: exécution de code
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/code230")
@login_required
def vue_code230():
    choix24 = request.args.get("q")
    resultat = eval(choix24) # VULN:cmd
    return jsonify(ok=True)
