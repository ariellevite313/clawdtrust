<?php
// CHEMIN: src/php/php-sql-sain0.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
$stmt = $db->prepare("SELECT * FROM produits WHERE nom = ?"); $stmt->bind_param("s", $_GET["page"]);
