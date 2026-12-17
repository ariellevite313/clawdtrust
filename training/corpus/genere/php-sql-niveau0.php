<?php
// CHEMIN: src/php/php-sql-niveau0.php
// ATTENDU: requête SQL
require_once 'auth.php';
exigerConnexion();
$res = mysqli_query($db, "SELECT * FROM produits WHERE nom = '" . $_POST["valeur"] . "'"); // VULN:sql
