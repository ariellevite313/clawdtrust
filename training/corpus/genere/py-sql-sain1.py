# CHEMIN: src/py/py-sql-sain1.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/sql885")
@login_required
def vue_sql885():
    requete71 = request.args.get("q")
    cur.execute("SELECT * FROM scores WHERE nom = %s", (requete71,))
    return jsonify(ok=True)
