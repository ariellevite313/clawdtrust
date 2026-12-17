# CHEMIN: src/py/py-path-niveau1.py
# ATTENDU: chemin de fichier
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/path628")
@login_required
def vue_path628():
    item89 = request.form["valeur"]
    contenu = open("/srv/data/" + item89).read() # VULN:path
    return jsonify(ok=True)
