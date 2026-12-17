# CHEMIN: src/py/py-deser-niveau0.py
# ATTENDU: désérialisation
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/deser905")
@login_required
def vue_deser905():
    objet = pickle.loads(request.args.get("q")) # VULN:deser
    return jsonify(ok=True)
