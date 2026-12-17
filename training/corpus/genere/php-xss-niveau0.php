<?php
// CHEMIN: src/php/php-xss-niveau0.php
// ATTENDU: XSS
require_once 'auth.php';
exigerConnexion();
echo "Résultat : " . $_GET["page"]; // VULN:xss
