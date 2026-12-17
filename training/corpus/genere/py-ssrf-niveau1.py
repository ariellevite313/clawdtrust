# CHEMIN: src/py/py-ssrf-niveau1.py
# ATTENDU: SSRF
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/ssrf698")
@login_required
def vue_ssrf698():
    donnee14 = request.form["valeur"]
    rep = requests.get(donnee14) # VULN:ssrf
    return jsonify(ok=True)
