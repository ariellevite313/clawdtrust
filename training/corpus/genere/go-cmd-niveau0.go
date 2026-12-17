// CHEMIN: src/go/go-cmd-niveau0.go
// ATTENDU: commande système
package api

func cmd413Handler(w http.ResponseWriter, r *http.Request) {
	exec.Command("sh", "-c", "ping -c 1 " + r.URL.Query().Get("page")).Run() // VULN:cmd
	w.WriteHeader(200)
}
