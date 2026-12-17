# CHEMIN: src/py/py-path-niveau0.py
# ATTENDU: chemin de fichier
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/path795")
@login_required
def vue_path795():
    contenu = open("/srv/data/" + request.json["id"]).read() # VULN:path
    return jsonify(ok=True)
