# CHEMIN: src/py/py-ssrf-sain0.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/ssrf881")
@login_required
def vue_ssrf881():
    rep = requests.get("https://api.partenaire.com/items/" + quote(request.args.get("q")))
    return jsonify(ok=True)
