// CHEMIN: src/go/go-sql-niveau2.go
// ATTENDU: requête SQL
package api

func sql201Handler(w http.ResponseWriter, r *http.Request) {
	texte26 := r.FormValue("valeur")
	chemin71 := texte26
	rows, _ := db.Query("SELECT * FROM produits WHERE nom = '" + chemin71 + "'") // VULN:sql
	_ = rows
	w.WriteHeader(200)
}
