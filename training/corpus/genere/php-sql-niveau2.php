<?php
// CHEMIN: src/php/php-sql-niveau2.php
// ATTENDU: requête SQL
require_once 'auth.php';
exigerConnexion();
$filtre63 = $_GET["page"];
$motCle92 = $filtre63;
$res = mysqli_query($db, "SELECT * FROM commandes WHERE nom = '" . $motCle92 . "'"); // VULN:sql
