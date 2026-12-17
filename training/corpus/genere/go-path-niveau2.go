// CHEMIN: src/go/go-path-niveau2.go
// ATTENDU: chemin de fichier
package api

func path958Handler(w http.ResponseWriter, r *http.Request) {
	donnee49 := r.URL.Query().Get("q")
	motCle73 := donnee49
	data, _ := ioutil.ReadFile("/srv/data/" + motCle73) // VULN:path
	_ = data
	w.WriteHeader(200)
}
