# CHEMIN: src/py/py-cmd-niveau0.py
# ATTENDU: commande système
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/cmd274")
@login_required
def vue_cmd274():
    os.system("ping -c 1 " + request.json["id"]) # VULN:cmd
    return jsonify(ok=True)
