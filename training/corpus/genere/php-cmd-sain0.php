<?php
// CHEMIN: src/php/php-cmd-sain0.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
$sortie = shell_exec("ping -c 1 " . escapeshellarg($_REQUEST["id"]));
