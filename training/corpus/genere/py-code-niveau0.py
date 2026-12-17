# CHEMIN: src/py/py-code-niveau0.py
# ATTENDU: exécution de code
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/code763")
@login_required
def vue_code763():
    resultat = eval(request.args.get("q")) # VULN:cmd
    return jsonify(ok=True)
