<?php
// CHEMIN: src/php/php-path-sain0.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
include(__DIR__ . "/pages/" . basename($_REQUEST["id"]) . ".php");
