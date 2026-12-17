<?php
// CHEMIN: src/php/php-cmd-niveau1.php
// ATTENDU: commande système
require_once 'auth.php';
exigerConnexion();
$terme89 = $_REQUEST["id"];
$sortie = shell_exec("ping -c 1 " . $terme89); // VULN:cmd
