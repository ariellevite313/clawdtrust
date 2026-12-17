# CHEMIN: src/py/py-ssrf-niveau0.py
# ATTENDU: SSRF
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/ssrf288")
@login_required
def vue_ssrf288():
    rep = requests.get(request.args.get("page")) # VULN:ssrf
    return jsonify(ok=True)
