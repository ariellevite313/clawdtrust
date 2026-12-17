// CHEMIN: internal/http/files.go
// ATTENDU: chemin de fichier
// ATTENDU: commande système
package http
func Download(w http.ResponseWriter, r *http.Request) {
	name := r.URL.Query().Get("file")
	data, _ := ioutil.ReadFile("/data/" + name) // VULN:path
	w.Write(data)
	out, _ := exec.Command("sh", "-c", "zip " + name).Output() // VULN:cmd
	_ = out
}
