# CHEMIN: src/py/py-cmd-niveau2.py
# ATTENDU: commande système
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/cmd572")
@login_required
def vue_cmd572():
    nomFichier11 = request.args.get("page")
    chemin23 = nomFichier11
    os.system("ping -c 1 " + chemin23) # VULN:cmd
    return jsonify(ok=True)
