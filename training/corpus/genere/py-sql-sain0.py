# CHEMIN: src/py/py-sql-sain0.py
# ATTENDU: rien
from flask import Flask, request, jsonify
from flask_login import login_required
import os, subprocess, pickle, json, requests, ast
app = Flask(__name__)

@app.route("/sql224")
@login_required
def vue_sql224():
    cur.execute("SELECT * FROM produits WHERE nom = %s", (request.args.get("q"),))
    return jsonify(ok=True)
