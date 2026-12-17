# CHEMIN: src/py/py-deser-sain0.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/deser760")
@login_required
def vue_deser760():
    objet = json.loads(request.json["id"])
    return jsonify(ok=True)
