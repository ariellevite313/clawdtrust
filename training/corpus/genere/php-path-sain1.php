<?php
// CHEMIN: src/php/php-path-sain1.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
$adresse10 = $_GET["page"];
include(__DIR__ . "/pages/" . basename($adresse10) . ".php");
