// CHEMIN: config/database.js
// ATTENDU: Mot de passe de base de données
// ATTENDU: Clé de signature JWT
module.exports = {
  url: "postgres://admin:Pr0d-Xk29fLq8Zp@db.interne:5432/shop", // VULN:secret
  jwtSecret: "maCleSuperSecrete2024!", // VULN:secret
};
