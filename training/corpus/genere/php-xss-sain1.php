<?php
// CHEMIN: src/php/php-xss-sain1.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
$adresse54 = $_GET["page"];
echo "Résultat : " . htmlspecialchars($adresse54);
