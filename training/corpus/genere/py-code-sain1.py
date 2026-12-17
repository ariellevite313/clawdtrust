# CHEMIN: src/py/py-code-sain1.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/code516")
@login_required
def vue_code516():
    entree37 = request.json["id"]
    resultat = ast.literal_eval(entree37)
    return jsonify(ok=True)
