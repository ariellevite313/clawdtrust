# CHEMIN: src/py/py-deser-sain1.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/deser596")
@login_required
def vue_deser596():
    requete19 = request.json["id"]
    objet = json.loads(requete19)
    return jsonify(ok=True)
