<?php
// CHEMIN: public/login.php
// ATTENDU: requête SQL
// ATTENDU: renvoyée telle quelle
// ATTENDU: chemin de fichier
$user = $_POST['user'];
$res = mysqli_query($db, "SELECT * FROM users WHERE login = '" . $user . "'"); // VULN:sql
echo "Bienvenue " . $_GET['nom']; // VULN:xss
include($_GET['page'] . '.php'); // VULN:path
