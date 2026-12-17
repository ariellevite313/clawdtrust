import yaml
from flask import request
def charger():
    return yaml.load(request.data)  # VULN:deser
