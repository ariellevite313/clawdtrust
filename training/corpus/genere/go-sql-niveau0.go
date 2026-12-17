// CHEMIN: src/go/go-sql-niveau0.go
// ATTENDU: requête SQL
package api

func sql868Handler(w http.ResponseWriter, r *http.Request) {
	rows, _ := db.Query("SELECT * FROM tickets WHERE nom = '" + r.FormValue("valeur") + "'") // VULN:sql
	_ = rows
	w.WriteHeader(200)
}
