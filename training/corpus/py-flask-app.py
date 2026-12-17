# CHEMIN: app/views.py
# ATTENDU: requête SQL
# ATTENDU: désérialisation
# ATTENDU: chemin de fichier
# ATTENDU: Mode debug
from flask import Flask, request, send_file
import pickle, sqlite3
app = Flask(__name__)

@app.route('/user')
def user():
    name = request.args.get('name')
    cur = sqlite3.connect('db.sqlite').cursor()
    cur.execute(f"SELECT * FROM users WHERE name = '{name}'")  # VULN:sql
    return str(cur.fetchall())

@app.route('/restore', methods=['POST'])
def restore():
    state = pickle.loads(request.data)  # VULN:deser
    return 'ok'

@app.route('/download')
def download():
    fname = request.args.get('f')
    return send_file('/srv/files/' + fname)  # VULN:path

app.run(host='0.0.0.0', debug=True)  # VULN:config
