# CHEMIN: src/py/py-code-niveau2.py
# ATTENDU: exécution de code
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/code704")
@login_required
def vue_code704():
    saisie18 = request.args.get("q")
    ident37 = saisie18
    resultat = eval(ident37) # VULN:cmd
    return jsonify(ok=True)
