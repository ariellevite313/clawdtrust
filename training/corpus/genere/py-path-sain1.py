# CHEMIN: src/py/py-path-sain1.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/path746")
@login_required
def vue_path746():
    entree19 = request.args.get("page")
    contenu = open(os.path.join("/srv/data", os.path.basename(entree19))).read()
    return jsonify(ok=True)
