// CHEMIN: src/go/go-path-niveau0.go
// ATTENDU: chemin de fichier
package api

func path762Handler(w http.ResponseWriter, r *http.Request) {
	data, _ := ioutil.ReadFile("/srv/data/" + r.URL.Query().Get("q")) // VULN:path
	_ = data
	w.WriteHeader(200)
}
