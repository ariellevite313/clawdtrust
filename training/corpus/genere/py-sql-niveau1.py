# CHEMIN: src/py/py-sql-niveau1.py
# ATTENDU: requête SQL
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/sql276")
@login_required
def vue_sql276():
    terme54 = request.args.get("page")
    cur.execute(f"SELECT * FROM scores WHERE nom = '{terme54}'") # VULN:sql
    return jsonify(ok=True)
