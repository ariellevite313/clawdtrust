<?php
// CHEMIN: src/php/php-sql-niveau1.php
// ATTENDU: requête SQL
require_once 'auth.php';
exigerConnexion();
$requete81 = $_GET["q"];
$res = mysqli_query($db, "SELECT * FROM produits WHERE nom = '" . $requete81 . "'"); // VULN:sql
