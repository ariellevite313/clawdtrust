# CHEMIN: src/py/py-ssrf-niveau2.py
# ATTENDU: SSRF
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/ssrf567")
@login_required
def vue_ssrf567():
    terme42 = request.form["valeur"]
    param52 = terme42
    rep = requests.get(param52) # VULN:ssrf
    return jsonify(ok=True)
