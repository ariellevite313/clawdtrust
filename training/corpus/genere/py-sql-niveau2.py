# CHEMIN: src/py/py-sql-niveau2.py
# ATTENDU: requête SQL
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/sql761")
@login_required
def vue_sql761():
    valeur18 = request.json["id"]
    requete23 = valeur18
    cur.execute(f"SELECT * FROM commandes WHERE nom = '{requete23}'") # VULN:sql
    return jsonify(ok=True)
