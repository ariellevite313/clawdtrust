<?php
// CHEMIN: src/php/php-xss-niveau1.php
// ATTENDU: XSS
require_once 'auth.php';
exigerConnexion();
$item99 = $_GET["q"];
echo "Résultat : " . $item99; // VULN:xss
