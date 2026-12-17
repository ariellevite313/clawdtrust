<?php
// CHEMIN: public/import.php
// ATTENDU: XXE
$doc = new DOMDocument();
$doc->loadXML(file_get_contents('php://input'), LIBXML_NOENT | LIBXML_DTDLOAD); // VULN:config
