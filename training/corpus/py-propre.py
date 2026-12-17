# CHEMIN: app/propre.py
# ATTENDU: rien
from flask import Flask, request, abort
from flask_login import login_required, current_user
import json
app = Flask(__name__)

@app.route('/user')
@login_required
def user():
    name = request.args.get('name', '')[:50]
    rows = db.execute("SELECT * FROM users WHERE name = ?", (name,)).fetchall()
    return json.dumps([dict(r) for r in rows])

@app.route('/restore', methods=['POST'])
@login_required
def restore():
    state = json.loads(request.data)
    if not isinstance(state, dict):
        abort(400)
    return 'ok'
