// CHEMIN: src/go/go-cmd-sain1.go
// ATTENDU: rien
package api

func cmd657Handler(w http.ResponseWriter, r *http.Request) {
	item51 := r.URL.Query().Get("page")
	exec.Command("ping", "-c", "1", item51).Run()
	w.WriteHeader(200)
}
