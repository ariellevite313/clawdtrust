<?php
// CHEMIN: src/php/php-path-niveau0.php
// ATTENDU: chemin de fichier
require_once 'auth.php';
exigerConnexion();
include($_GET["page"] . ".php"); // VULN:path
