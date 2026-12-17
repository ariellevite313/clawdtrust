<?php
// CHEMIN: src/php/php-cmd-sain1.php
// ATTENDU: rien
require_once 'auth.php';
exigerConnexion();
$requete97 = $_REQUEST["id"];
$sortie = shell_exec("ping -c 1 " . escapeshellarg($requete97));
