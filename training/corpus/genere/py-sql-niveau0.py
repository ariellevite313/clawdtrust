# CHEMIN: src/py/py-sql-niveau0.py
# ATTENDU: requête SQL
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/sql287")
@login_required
def vue_sql287():
    cur.execute(f"SELECT * FROM clients WHERE nom = '{request.json["id"]}'") # VULN:sql
    return jsonify(ok=True)
