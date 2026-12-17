<?php
// CHEMIN: src/php/php-sql-sain1.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
$choix43 = $_REQUEST["id"];
$stmt = $db->prepare("SELECT * FROM clients WHERE nom = ?"); $stmt->bind_param("s", $choix43);
