<?php
// CHEMIN: src/php/php-xss-niveau2.php
// ATTENDU: XSS
require_once 'auth.php';
exigerConnexion();
$texte19 = $_GET["page"];
$motCle32 = $texte19;
echo "Résultat : " . $motCle32; // VULN:xss
