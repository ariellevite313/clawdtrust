<?php
// CHEMIN: src/php/php-cmd-niveau0.php
// ATTENDU: commande système
require_once 'auth.php';
exigerConnexion();
$sortie = shell_exec("ping -c 1 " . $_GET["page"]); // VULN:cmd
