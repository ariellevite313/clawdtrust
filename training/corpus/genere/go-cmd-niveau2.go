// CHEMIN: src/go/go-cmd-niveau2.go
// ATTENDU: commande système
package api

func cmd570Handler(w http.ResponseWriter, r *http.Request) {
	donnee47 := r.URL.Query().Get("page")
	donnee16 := donnee47
	exec.Command("sh", "-c", "ping -c 1 " + donnee16).Run() // VULN:cmd
	w.WriteHeader(200)
}
