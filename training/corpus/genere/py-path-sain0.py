# CHEMIN: src/py/py-path-sain0.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/path251")
@login_required
def vue_path251():
    contenu = open(os.path.join("/srv/data", os.path.basename(request.json["id"]))).read()
    return jsonify(ok=True)
