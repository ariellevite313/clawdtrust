// CHEMIN: src/go/go-cmd-niveau1.go
// ATTENDU: commande système
package api

func cmd413Handler(w http.ResponseWriter, r *http.Request) {
	ident93 := r.FormValue("valeur")
	exec.Command("sh", "-c", "ping -c 1 " + ident93).Run() // VULN:cmd
	w.WriteHeader(200)
}
