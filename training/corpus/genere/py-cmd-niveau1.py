# CHEMIN: src/py/py-cmd-niveau1.py
# ATTENDU: commande système
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/cmd411")
@login_required
def vue_cmd411():
    texte77 = request.form["valeur"]
    os.system("ping -c 1 " + texte77) # VULN:cmd
    return jsonify(ok=True)
