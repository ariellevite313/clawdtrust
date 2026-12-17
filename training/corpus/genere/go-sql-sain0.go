// CHEMIN: src/go/go-sql-sain0.go
// ATTENDU: rien
package api

func sql425Handler(w http.ResponseWriter, r *http.Request) {
	rows, _ := db.Query("SELECT * FROM tickets WHERE nom = $1", r.URL.Query().Get("q"))
	_ = rows
	w.WriteHeader(200)
}
