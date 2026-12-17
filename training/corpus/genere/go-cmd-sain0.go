// CHEMIN: src/go/go-cmd-sain0.go
// ATTENDU: rien
package api

func cmd410Handler(w http.ResponseWriter, r *http.Request) {
	exec.Command("ping", "-c", "1", r.FormValue("valeur")).Run()
	w.WriteHeader(200)
}
