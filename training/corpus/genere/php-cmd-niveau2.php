<?php
// CHEMIN: src/php/php-cmd-niveau2.php
// ATTENDU: commande système
require_once 'auth.php';
exigerConnexion();
$ident54 = $_REQUEST["id"];
$entree25 = $ident54;
$sortie = shell_exec("ping -c 1 " . $entree25); // VULN:cmd
