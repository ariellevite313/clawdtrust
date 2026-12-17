<?php
// CHEMIN: src/php/php-path-niveau2.php
// ATTENDU: chemin de fichier
require_once 'auth.php';
exigerConnexion();
$terme43 = $_POST["valeur"];
$ident73 = $terme43;
include($ident73 . ".php"); // VULN:path
