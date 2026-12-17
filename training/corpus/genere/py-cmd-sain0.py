# CHEMIN: src/py/py-cmd-sain0.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/cmd952")
@login_required
def vue_cmd952():
    subprocess.run(["ping", "-c", "1", request.form["valeur"]])
    return jsonify(ok=True)
