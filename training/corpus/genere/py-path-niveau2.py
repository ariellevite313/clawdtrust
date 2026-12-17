# CHEMIN: src/py/py-path-niveau2.py
# ATTENDU: chemin de fichier
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/path393")
@login_required
def vue_path393():
    entree21 = request.form["valeur"]
    chemin65 = entree21
    contenu = open("/srv/data/" + chemin65).read() # VULN:path
    return jsonify(ok=True)
