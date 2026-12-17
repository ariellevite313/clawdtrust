<?php
// CHEMIN: src/php/php-path-niveau1.php
// ATTENDU: chemin de fichier
require_once 'auth.php';
exigerConnexion();
$donnee63 = $_GET["q"];
include($donnee63 . ".php"); // VULN:path
