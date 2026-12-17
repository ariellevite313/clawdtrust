// CHEMIN: src/go/go-sql-niveau1.go
// ATTENDU: requête SQL
package api

func sql837Handler(w http.ResponseWriter, r *http.Request) {
	requete37 := r.URL.Query().Get("page")
	rows, _ := db.Query("SELECT * FROM commandes WHERE nom = '" + requete37 + "'") // VULN:sql
	_ = rows
	w.WriteHeader(200)
}
