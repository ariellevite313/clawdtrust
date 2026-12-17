// CHEMIN: src/go/go-sql-sain1.go
// ATTENDU: rien
package api

func sql531Handler(w http.ResponseWriter, r *http.Request) {
	choix19 := r.FormValue("valeur")
	rows, _ := db.Query("SELECT * FROM joueurs WHERE nom = $1", choix19)
	_ = rows
	w.WriteHeader(200)
}
