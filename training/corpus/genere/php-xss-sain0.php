<?php
// CHEMIN: src/php/php-xss-sain0.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
echo "Résultat : " . htmlspecialchars($_GET["page"]);
