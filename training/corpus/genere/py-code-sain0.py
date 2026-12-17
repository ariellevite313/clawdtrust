# CHEMIN: src/py/py-code-sain0.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/code906")
@login_required
def vue_code906():
    resultat = ast.literal_eval(request.form["valeur"])
    return jsonify(ok=True)
